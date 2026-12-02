import type { CalendarActivity } from './model';

export const HOUR_HEIGHT = 72;
export const DAY_HEIGHT = HOUR_HEIGHT * 24;
export const MIN_CARD_HEIGHT = 34;
export const TIMELINE_HEIGHT = DAY_HEIGHT + MIN_CARD_HEIGHT;

export interface DayTimelineBlock {
  activity: CalendarActivity;
  top: number;
  height: number;
  lane: number;
  columns: number;
}

export interface DayTimelineLayout {
  blocks: DayTimelineBlock[];
  maxColumns: number;
}

interface Candidate {
  activity: CalendarActivity;
  top: number;
  bottom: number;
}

function clockMinutes(timestamp: number): number {
  const date = new Date(timestamp);
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

/** Clip timed events to the visible local day and assign a lane within each overlap group. */
export function layoutTimedActivities(date: Date, activities: CalendarActivity[]): DayTimelineLayout {
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
  const pixelsPerMinute = HOUR_HEIGHT / 60;

  const candidates: Candidate[] = [];
  for (const activity of activities) {
    if (activity.allDay) continue;
    const start = Math.max(new Date(activity.startsAt).getTime(), dayStart);
    const end = Math.min(new Date(activity.endsAt).getTime(), dayEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

    const startMinute = start === dayStart ? 0 : clockMinutes(start);
    let endMinute = end === dayEnd ? 1440 : clockMinutes(end);
    if (endMinute <= startMinute) {
      endMinute = Math.min(1440, startMinute + (end - start) / 60_000);
    }

    const top = startMinute * pixelsPerMinute;
    const bottom = Math.max(endMinute * pixelsPerMinute, top + MIN_CARD_HEIGHT);
    candidates.push({ activity, top, bottom });
  }

  candidates.sort((left, right) => left.top - right.top
    || right.bottom - left.bottom
    || left.activity.id.localeCompare(right.activity.id));

  const blocks: DayTimelineBlock[] = [];
  let maxColumns = 0;
  let group: Candidate[] = [];
  let groupBottom = 0;

  function flushGroup() {
    if (group.length === 0) return;
    const laneBottoms: number[] = [];
    const placed = group.map(candidate => {
      let lane = laneBottoms.findIndex(bottom => bottom <= candidate.top);
      if (lane < 0) {
        lane = laneBottoms.length;
        laneBottoms.push(candidate.bottom);
      } else {
        laneBottoms[lane] = candidate.bottom;
      }
      return { activity: candidate.activity, top: candidate.top,
        height: candidate.bottom - candidate.top, lane };
    });
    const columns = laneBottoms.length;
    maxColumns = Math.max(maxColumns, columns);
    blocks.push(...placed.map(item => ({ ...item, columns })));
    group = [];
    groupBottom = 0;
  }

  for (const candidate of candidates) {
    if (group.length > 0 && candidate.top >= groupBottom) flushGroup();
    group.push(candidate);
    groupBottom = Math.max(groupBottom, candidate.bottom);
  }
  flushGroup();

  return { blocks, maxColumns };
}
