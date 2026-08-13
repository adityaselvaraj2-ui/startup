export interface TimetableSlot {
  building_id: string;
  day_of_week: number; // 0 = Sunday
  start_time: string;  // "HH:MM:SS"
  end_time: string;
  expected_headcount: number;
}

export interface CrowdLevelRow {
  building_id: string;
  avg_level: number; // 0..3
  report_count: number;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// Sum of expected_headcount for every timetable slot active in this
// building at this day/hour combination — the real, schedule-based part.
export function getScheduledHeadcount(
  slots: TimetableSlot[],
  buildingId: string,
  dayOfWeek: number,
  minutesSinceMidnight: number
): number {
  return slots
    .filter(s =>
      s.building_id === buildingId &&
      s.day_of_week === dayOfWeek &&
      timeToMinutes(s.start_time) <= minutesSinceMidnight &&
      minutesSinceMidnight < timeToMinutes(s.end_time)
    )
    .reduce((sum, s) => sum + s.expected_headcount, 0);
}

// Maps a 0-3 crowd-report level to a rough fraction of capacity.
const LEVEL_TO_FRACTION = [0.08, 0.35, 0.65, 0.9];

/**
 * Blends the schedule-based estimate with live crowd reports (when any
 * exist and are recent) into a single headcount for a building.
 *
 * - No live reports yet → pure schedule estimate (accurate, not "live").
 * - Live reports present → 60% weight on what people just reported,
 *   40% on the schedule, since a report reflects what's happening right
 *   now better than a static timetable can.
 */
export function computeOccupancy(
  capacity: number,
  scheduledHeadcount: number,
  crowdLevel?: number | null
): number {
  const scheduledFraction = capacity > 0 ? Math.min(1, scheduledHeadcount / capacity) : 0;

  if (crowdLevel === undefined || crowdLevel === null) {
    return Math.round(scheduledFraction * capacity);
  }

  const idx = Math.min(3, Math.max(0, Math.round(crowdLevel)));
  const reportedFraction = LEVEL_TO_FRACTION[idx];
  const blendedFraction = 0.4 * scheduledFraction + 0.6 * reportedFraction;
  return Math.round(blendedFraction * capacity);
}

export function getDayAndMinutes(date: Date): { dayOfWeek: number; minutes: number } {
  return { dayOfWeek: date.getDay(), minutes: date.getHours() * 60 + date.getMinutes() };
}
