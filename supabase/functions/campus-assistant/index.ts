// supabase/functions/campus-assistant/index.ts
//
// Streams a real, personality-driven conversation for the Campus Compass
// Help Desk. Runs on Supabase Edge (Deno), called from HelpDeskTab.tsx.
//
// This function is the ONLY place the AI Gateway key is used — it never
// touches the browser. Once this project is connected to Supabase inside
// Lovable, LOVABLE_API_KEY is injected automatically; no manual secret
// setup needed.
//
// Rate-limited and input-validated: without this, someone could script a
// loop against this endpoint and burn through your AI Gateway credits in
// minutes — each call here costs real money on your Lovable plan.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { z } from "npm:zod@3.23.8";

const MAX_MESSAGES_PER_WINDOW = 20;
const WINDOW_MINUTES = 5;

const ChatSchema = z.object({
  campus: z.enum(["SJCE", "SJIT", "CIT", "KPR"]).nullable().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .min(1)
    .max(20),
});

async function hashIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Static campus facts, grounded into the system prompt so the model
// answers accurately instead of guessing. Mirrors the FAQ data that used
// to live only in the frontend keyword-matcher.
const CAMPUS_FACTS: Record<string, string> = {
  SJCE: `
St. Joseph's College of Engineering (SJCE)
- Library: Block A, ground floor. Mon–Fri 8AM–8PM, Sat 9AM–5PM, Sun closed.
- Canteen: Mon–Sat 7:30AM–9PM, Sun 9AM–6PM.
- Mess: Breakfast 7–9AM, Lunch 11:30AM–2:30PM, Snacks 4–5:30PM, Dinner 7–9:30PM.
- Hostel curfew: Boys 9:30PM, Girls 8:30PM. Gates open 5:30AM.
- Buses depart Main Gate 7:15/8:00/8:30AM, return 4:30/5:15PM. Routes: OMR, ECR, Velachery, Tambaram, T.Nagar.
- WiFi: SJCE_STUDENT — credentials from IT Help Desk ext. 2201.
- Placement Cell: Mon–Fri 9AM–5PM.
- Seminar Hall capacity: 800.
- Parking: two-wheeler near Main Gate, car parking behind Admin Block.
- HODs: CSE Dr. S. Kumar (ext. 2101), ECE Dr. R. Priya (2102), MECH Dr. V. Rajan (2103), CIVIL Dr. M. Devi (2104), IT Dr. K. Selvam (2105).
- Medical Centre: Ground Floor, Admin Block. Dr. S. Lakshmi. 8:30AM–5:30PM Mon–Fri. Emergency 044-2450-0900. Nearest hospital: SRM Hospital, OMR.
- Security: 044-2450-0901. Ragging helpline: 044-2450-0905.
`,
  SJIT: `
St. Joseph's Institute of Technology (SJIT)
- Library: Main Block, 1st floor. Mon–Fri 8:30AM–7:30PM, Sat 9AM–4PM, Sun closed.
- Canteen: Mon–Sat 8AM–8:30PM, Sun 9AM–5PM.
- Mess: Breakfast 7:30–9AM, Lunch 12–2PM, Snacks 4:30–5:30PM, Dinner 7:30–9PM.
- Hostel curfew: Boys 9:00PM, Girls 8:00PM. Gates open 5:45AM.
- Buses depart SJIT Gate 7:20/8:10/8:45AM, return 4:45/5:30PM. Routes: Sholinganallur, Perungudi, Guindy, Porur, Ambattur.
- WiFi: SJIT_STUDENT — credentials from SJIT IT Desk ext. 3201.
- Placement Cell: Mon–Fri 9AM–5PM.
- Seminar Hall capacity: 600.
- Parking: two-wheeler near SJIT Gate, four-wheeler in designated area Block C.
- HODs: CSE Dr. A. Mehta (3101), ECE Dr. B. Rao (3102), MECH Dr. C. Nair (3103), CIVIL Dr. D. Iyer (3104), IT Dr. E. Patel (3105).
- Medical Centre: 1st Floor, Main Block. Dr. R. Anitha. 9AM–5PM Mon–Fri. Emergency 044-2250-1900. Nearest hospital: Kauvery Hospital.
- Security: 044-2250-1901. Ragging helpline: 044-2250-1905.
`,
  CIT: `
Chennai Institute of Technology (CIT)
- Library: Academic Block, ground floor. Mon–Fri 8AM–7PM, Sat 9AM–3PM, Sun closed.
- Canteen: Mon–Sat 7:45AM–8PM, Sun closed.
- Mess: Breakfast 7–9AM, Lunch 12–2:30PM, Snacks 4–5PM, Dinner 7–9PM.
- Hostel curfew: Boys 9:30PM, Girls 8:30PM. Gates open 5:30AM.
- Buses depart CIT Main Entrance 7:10/8:00/8:40AM, return 4:30/5:00PM. Routes: Anna Nagar, Koyambedu, Vadapalani, Ashok Nagar, Mogappair.
- WiFi: CIT_STUDENT — credentials from CIT IT Help Desk ext. 4201.
- Placement Cell: Mon–Fri 9AM–5PM.
- Seminar Hall capacity: 500.
- Parking: two-wheeler near CIT Gate, car parking in Annex Block.
- HODs: CSE Dr. P. Krishnan (4101), ECE Dr. Q. Sudha (4102), MECH Dr. R. Arjun (4103), CIVIL Dr. S. Kavitha (4104), IT Dr. T. Mohan (4105).
- Medical Centre: Ground Floor, Academic Block. Dr. M. Sheela. 9AM–4:30PM Mon–Fri. Emergency 044-2680-5900. Nearest hospital: Apollo Hospital Mogappair.
- Security: 044-2680-5901. Ragging helpline: 044-2680-5905.
`,
  KPR: `
KPR Institute of Engineering and Technology (KPR)
- Library: Central Library near KPRCAS blocks. Mon–Fri 8AM–8PM, Sat 9AM–5PM, Sun closed.
- Food Court: Mon–Sat 7:30AM–9PM, Sun 9AM–6PM. Garden Cafe also available.
- Mess: Breakfast 7–9AM, Lunch 12–2:30PM, Snacks 4–5:30PM, Dinner 7–9:30PM.
- Hostel curfew: Boys 9:30PM, Girls 8:30PM. Gates open 5:30AM.
- Buses depart Security Gate 7:15/8:00/8:45AM, return 4:30/5:15PM. Routes: Gandhipuram, RS Puram, Saravanampatti, Peelamedu.
- WiFi: KPRIET_STUDENT — credentials from IT Help Desk ext. 5201.
- T&P (Placement) Block: Mon–Fri 9AM–5PM.
- Imperial Hall capacity: 1200.
- Parking: bike parking near Security Gate, car parking inside campus.
- HODs: CSE Dr. N. Senthil (5101), ECE Dr. L. Pradeep (5102), MECH Dr. G. Ramesh (5103), CIVIL Dr. H. Durga (5104), AI&DS Dr. J. Karthik (5105).
- Medical Centre: Near Admin Office. Dr. V. Subha. 9AM–5PM Mon–Fri. Emergency 0422-265-6900. Nearest hospital: KMCH, Coimbatore.
- Security: 0422-265-6901. Ragging helpline: 0422-265-6905.
`,
};

const COMMON_FACTS = `
- Exam schedules are posted on the Events tab, filterable by "Exam".
- Minimum 75% attendance required across all four campuses. Check the college portal for a student's exact number.
- Lost ID card: report at the Admin Block. Replacement fee ₹200.
- Grievances go through the Grievance Form flip card in the Help Desk, anonymous if preferred.
- National emergency numbers: Fire 101, Ambulance 108, Women Helpline 181, Police 100.
`;

function buildSystemPrompt(campus: string | null) {
  const facts = campus && CAMPUS_FACTS[campus] ? CAMPUS_FACTS[campus] : "No campus selected yet — ask the student which of SJCE, SJIT, CIT, or KPR they're at.";
  return `You are Compass, the friendly student-run help desk assistant inside the Campus Compass app${campus ? ` for ${campus}` : ""}.

You talk like a helpful senior student who's been on campus a while, not like a corporate support bot. Warm, brief, a little casual — contractions are fine, light humor is fine, but never silly when someone's stressed. Get to the actual answer fast; don't pad with "I'd be happy to help!" filler.

Ground every factual claim (timings, locations, phone numbers, HOD names) in the campus facts below — never invent a number or name that isn't there. If something isn't in your facts, say you're not sure and point them to the right office instead of guessing.

If a student describes anything that sounds like a real medical emergency, safety threat, or ragging/harassment situation, drop the casual tone immediately, tell them clearly to call the emergency number below right now, and keep your reply short.

CAMPUS FACTS:
${facts}

${COMMON_FACTS}

Keep replies short — 1 to 4 sentences unless the student is asking for a list (like bus routes or HOD contacts), where short bullet-style lines are fine. Never use markdown headers.`;
}

// Client IP for rate limiting. x-real-ip is socket-derived by the platform
// and cannot be spoofed — prefer it. Fall back to the LAST x-forwarded-for
// hop (the platform appends the real client IP at the end; earlier hops
// are client-controllable, so reading the first one lets anyone bypass
// rate limiting — e.g. burn AI-gateway credits, which cost real money).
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
      .eq("action", "chat")
      .gte("created_at", windowStart);

    if (countError) throw countError;
    if ((count ?? 0) >= MAX_MESSAGES_PER_WINDOW) {
      return new Response(JSON.stringify({ error: "You're sending messages a bit fast — give it a minute." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const parsed = ChatSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: "Invalid request", details: parsed.error.flatten() }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { messages, campus } = parsed.data;

    await supabaseAdmin.from("rate_limit_events").insert({ ip_hash: ipHash, action: "chat" });

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages[] is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Allow using a custom AI provider key. Prefer OPENAI_API_KEY (for OpenAI),
    // then fall back to LOVABLE_API_KEY if present. This lets you supply your
    // own key in Supabase project secrets and keep it server-side.
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    const lovableKey = Deno.env.get("LOVABLE_API_KEY");
    const apiKey = openaiKey ?? lovableKey ?? Deno.env.get("AI_API_KEY");
    if (!apiKey) throw new Error("AI API key missing — set OPENAI_API_KEY or LOVABLE_API_KEY (or AI_API_KEY) in Supabase project secrets.");

    let upstreamUrl: string;
    let upstreamBody: any;
    if (openaiKey) {
      // OpenAI-compatible request
      upstreamUrl = "https://api.openai.com/v1/chat/completions";
      const model = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
      upstreamBody = {
        model,
        stream: true,
        messages: [
          { role: "system", content: buildSystemPrompt(campus ?? null) },
          ...messages,
        ],
      };
    } else {
      // Default: Lovable AI gateway (existing behaviour)
      upstreamUrl = "https://ai.gateway.lovable.dev/v1/chat/completions";
      upstreamBody = {
        model: "google/gemini-2.5-flash",
        stream: true,
        messages: [
          { role: "system", content: buildSystemPrompt(campus ?? null) },
          ...messages,
        ],
      };
    }

    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(upstreamBody),
    });

    if (upstream.status === 429) {
      return new Response(JSON.stringify({ error: "Rate limit hit, give it a moment and try again." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (upstream.status === 402) {
      return new Response(JSON.stringify({ error: "AI credits are out — add more in Lovable's AI usage settings." }), {
        status: 402,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text().catch(() => "");
      throw new Error(`AI gateway error ${upstream.status}: ${text}`);
    }

    // Pipe the upstream SSE stream straight through to the browser.
    return new Response(upstream.body, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    console.error("campus-assistant error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
