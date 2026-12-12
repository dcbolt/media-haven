import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ApiForm from "../../../api-form";
import { isHostAuthenticated } from "@/lib/host-auth";
import { TASK_ID_RE, publicVendor } from "@/lib/ops-maintenance";
import { listOpsTasks, listVendors, loadStaySpans } from "@/lib/ops-maintenance-store";
import PhotoHook from "../../photo-hook";
import TaskCard from "../../task-card";
import { taskScheduleLabel } from "../../schedule-view";

export const dynamic = "force-dynamic";

export default async function TaskDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ warn?: string }>;
}) {
  if (!(await isHostAuthenticated())) redirect("/host/login");
  const { id } = await params;
  if (!TASK_ID_RE.test(id)) notFound();
  const { warn } = await searchParams;
  const [tasks, vendors, stays] = await Promise.all([
    listOpsTasks(),
    listVendors(),
    loadStaySpans(),
  ]);
  const task = tasks.find((row) => row.id === id);
  if (!task) {
    return (
      <main className="mx-auto max-w-3xl p-4 pb-12 sm:p-6">
        <h1 className="text-2xl font-bold text-ocean-700">Task not found</h1>
        <p className="mt-2">
          <Link href="/host/ops/tasks" className="font-semibold text-ocean-500">
            Back to tasks
          </Link>
        </p>
      </main>
    );
  }
  const vendor = vendors.find((row) => row.id === task.vendorId);
  const vendorName = vendor ? publicVendor(vendor).name : null;

  return (
    <main className="mx-auto max-w-3xl p-4 pb-12 sm:p-6" data-ops="task">
      <p className="text-sm text-ocean-900/50">
        <Link href="/host/ops/tasks" className="font-semibold text-ocean-500">
          Tasks
        </Link>
        {" · "}
        <Link
          href={`/host/properties/${task.propertyId}?pane=maintenance`}
          className="font-semibold text-ocean-500"
        >
          Property maintenance
        </Link>
      </p>
      {warn === "overlap" ? (
        <p className="hop-card text-sm font-semibold text-amber-700">
          That due date overlaps a stay already on the calendar.
        </p>
      ) : null}
      <TaskCard
        task={task}
        scheduleLabel={taskScheduleLabel(task, stays.stays, stays.loaded)}
        vendorName={vendorName}
      />
      {task.notes ? (
        <section className="hop-card">
          <h2 className="text-lg">Notes</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-ocean-900/80">{task.notes}</p>
        </section>
      ) : null}
      <section className="hop-card">
        <h2 className="text-lg">Photos</h2>
        <p className="mt-1 text-sm text-ocean-900/60">
          Hooks record that a phone photo was taken. The file itself is not
          stored.
        </p>
        {task.photos.length === 0 ? (
          <p className="mt-2 text-sm text-ocean-900/60">No photo hook yet.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {task.photos.map((photo) => (
              <li key={photo.id}>
                {photo.label === "before" ? "Before" : "After"} · {photo.fileName} ·{" "}
                {Math.max(1, Math.round(photo.byteLength / 1024))} KB · not stored
              </li>
            ))}
          </ul>
        )}
        <ApiForm
          op="attach-photo"
          endpoint="/api/host/ops/tasks"
          successText="Photo hook saved"
          className="mt-4 space-y-3"
        >
          <input type="hidden" name="taskId" value={task.id} />
          <input type="hidden" name="propertyId" value={task.propertyId} />
          <PhotoHook defaultLabel="after" />
          <button type="submit" className="rounded-full bg-ocean-500 px-5 py-2 font-semibold text-white">
            Record photo
          </button>
        </ApiForm>
      </section>
    </main>
  );
}
