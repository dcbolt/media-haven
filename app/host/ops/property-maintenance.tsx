import Link from "next/link";
import { publicVendor, sortTasks } from "@/lib/ops-maintenance";
import {
  listOpsTasks,
  listVendors,
  loadStaySpans,
} from "@/lib/ops-maintenance-store";
import { propertySchedule, taskScheduleLabel } from "./schedule-view";
import TaskCard from "./task-card";
import TaskComposer from "./task-composer";

/**
 * Property drill-down → Maintenance. Same tasks as the board, filtered to
 * this property, with the vacant-window note from reservation dates already
 * stored here.
 */
export default async function PropertyMaintenancePane({
  propertyId,
  propertyName,
}: {
  propertyId: string;
  propertyName: string;
}) {
  const [tasks, vendors, stays] = await Promise.all([
    listOpsTasks(propertyId),
    listVendors(),
    loadStaySpans(propertyId),
  ]);
  const mine = sortTasks(tasks.filter((task) => task.propertyId === propertyId));
  const schedule = propertySchedule(
    { id: propertyId, name: propertyName },
    stays.stays,
    stays.loaded,
    new Date()
  );
  const vendorName = new Map(vendors.map((vendor) => [vendor.id, publicVendor(vendor).name]));
  const open = mine.filter((task) => task.status !== "done").length;

  return (
    <section className="mt-4" data-ops="maintenance">
      <header>
        <p className="hop-kicker">Maintenance</p>
        <h2 className="mt-1 text-xl font-bold text-ocean-700">{propertyName}</h2>
        <p className="mt-1 text-sm text-ocean-900/70">
          {open} open {open === 1 ? "task" : "tasks"}. {schedule.note}{" "}
          <Link href={`/host/ops/tasks?property=${propertyId}`} className="font-semibold text-ocean-500">
            Full task board
          </Link>
          {" · "}
          <Link href="/host/turnover" className="font-semibold text-ocean-500">
            Turnover checklist
          </Link>
          {" · "}
          <Link href="/host/ops/directory" className="font-semibold text-ocean-500">
            Directory
          </Link>
        </p>
      </header>
      {mine.length === 0 ? (
        <p className="hop-card text-sm text-ocean-900/60">No tasks for this property yet.</p>
      ) : (
        <div className="grid gap-3">
          {mine.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              scheduleLabel={taskScheduleLabel(task, stays.stays, stays.loaded)}
              vendorName={task.vendorId ? vendorName.get(task.vendorId) ?? null : null}
            />
          ))}
        </div>
      )}
      <TaskComposer
        schedules={[schedule]}
        vendors={vendors.map(publicVendor)}
        defaultPropertyId={propertyId}
        lockProperty
      />
    </section>
  );
}
