import { useState, useEffect } from 'react';
import { Campus } from '@/data/campusData';
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/integrations/supabase/client';
import { TimetableSlot, CrowdLevelRow } from '@/lib/occupancy';

export function useOccupancyData(campus: Campus) {
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [crowdLevels, setCrowdLevels] = useState<Record<string, CrowdLevelRow>>({});
  const [hasTimetable, setHasTimetable] = useState<boolean | null>(null); // null = still checking

  useEffect(() => {
    let active = true;

    supabase
      .from('timetable_slots')
      .select('building_id, day_of_week, start_time, end_time, expected_headcount')
      .eq('college', campus.shortName)
      .then(({ data, error }) => {
        if (!active) return;
        setSlots(!error && data ? data : []);
        setHasTimetable(!error && !!data && data.length > 0);
      });

    const fetchCrowd = () => {
      supabase
        .from('crowd_reports_recent')
        .select('building_id, avg_level, report_count')
        .eq('college', campus.shortName)
        .then(({ data, error }) => {
          if (!active || error || !data) return;
          const map: Record<string, CrowdLevelRow> = {};
          for (const row of data) {
            if (row.building_id) map[row.building_id] = row as CrowdLevelRow;
          }
          setCrowdLevels(map);
        });
    };
    fetchCrowd();

    // Refetch the aggregate whenever a new crowd report lands anywhere,
    // plus a 30s poll as a safety net (reports also expire out of the
    // 30-min window on their own, which a pure event subscription won't
    // notice on its own).
    const channel = supabase
      .channel('crowd-reports-changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crowd_reports' }, fetchCrowd)
      .subscribe();
    const poll = setInterval(fetchCrowd, 30000);

    return () => {
      active = false;
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [campus.shortName]);

  return { slots, crowdLevels, hasTimetable };
}

export async function submitCrowdReport(college: string, buildingId: string, level: number) {
  const functionsUrl = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/submit-crowd-report`;
  const res = await fetch(functionsUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    },
    body: JSON.stringify({ college, building_id: buildingId, level }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || 'Could not submit report');
}
