// supabase/functions/submit-crowd-report/index.ts
//
// One-tap "how busy is it here?" reports. Rate-limited per IP so one
// person can't fake a packed building by tapping repeatedly, and so
// this can't be scripted to poison the occupancy numbers.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { z } from "npm:zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_REPORTS_PER_WINDOW = 8;
const WINDOW_MINUTES = 10;

const ReportSchema = z.object({
  college: z.enum(["SJCE", "SJIT", "CIT", "KPR"]),
  building_id: z.string().min(1).max(100),
  level: z.number().int().min(0).max(3),
});

async function hashIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// Client IP for rate limiting. x-real-ip is socket-derived by the platform
// and cannot be spoofed — prefer it. Fall back to the LAST x-forwarded-for
// hop (the platform appends the real client IP at the end; earlier hops
// are client-controllable, so reading the first one lets anyone bypass
// rate limiting — e.g. fake a "packed" building or spam the database).
function getClientIp(req: Request): string {
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return (xff && xff.length > 0 ? xff[xff.length - 1] : null) ?? "unknown";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const clientIp = getClientIp(req);
    const ipHash = await hashIp(clientIp);

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const windowStart = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
    const { count, error: countError } = await supabaseAdmin
      .from("rate_limit_events")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .eq("action", "crowd_report")
      .gte("created_at", windowStart);

    if (countError) throw countError;
    if ((count ?? 0) >= MAX_REPORTS_PER_WINDOW) {
      return new Response(JSON.stringify({ error: "Too many reports — slow down a little." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const parsed = ReportSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: "Invalid report", details: parsed.error.flatten() }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await supabaseAdmin.from("rate_limit_events").insert({ ip_hash: ipHash, action: "crowd_report" });

    const { error: insertError } = await supabaseAdmin.from("crowd_reports").insert(parsed.data);
    if (insertError) throw insertError;

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("submit-crowd-report error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
