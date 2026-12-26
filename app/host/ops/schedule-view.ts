import {
  VACANT_WINDOW_DAYS,
  eachDay,
  schedulingLabel,
  vacantWindows,
  ymd,
  type OpsTask,
  type StaySpan,
} from "@/lib/ops-maintenance";
import type { ComposerSchedule } from "./task-composer";

export function scheduleSentence(
  loaded: boolean,
  stays: StaySpan[],
  propertyId: string,
  due: string | null
): string {
  const kind = schedulingLabel(loaded, stays, propertyId, due);
  if (kind === "unloaded") return "Booking dates are not loaded";
  if (kind === "undated") return "No due date";
  if (kind === "overlap") return "Overlaps a stay";
  return "In a vacant window";
}

export function propertySchedule(
  property: { id: string; name: string },
  stays: StaySpan[],
  loaded: boolean,
  now: Date
): ComposerSchedule {
  if (!loaded) {
    return {
      id: property.id,
      name: property.name,
      vacantDates: [],
      note: "Booking dates are not loaded in this session. Saving a task needs the database.",
    };
  }
  const from = ymd(now);
  const windows = vacantWindows(stays, property.id, from, VACANT_WINDOW_DAYS);
  const vacantDates = eachDay(from, VACANT_WINDOW_DAYS).filter(
    (day) => !stays.some((stay) => stay.propertyId === property.id && stay.checkIn <= day && day < stay.checkOut)
  );
  const note = windows[0]
    ? `Next open stretch: ${windows[0].start} – ${windows[0].end}. Occupied nights include stays already stored here.`
    : "No open night in the next 21 days.";
  return { id: property.id, name: property.name, vacantDates, note };
}

export function taskScheduleLabel(task: OpsTask, stays: StaySpan[], loaded: boolean): string {
  return scheduleSentence(loaded, stays, task.propertyId, task.dueDate);
}
