import Link from "next/link";
import ApiForm from "../api-form";
import {
  TASK_STATUSES,
  TASK_STATUS_LABEL,
  type OpsTask,
} from "@/lib/ops-maintenance";

export default function TaskCard({
  task,
  scheduleLabel,
  vendorName,
}: {
  task: OpsTask;
  scheduleLabel: string;
  vendorName: string | null;
}) {
  return (
    <article className="hop-card" data-task={task.id}>
      <p className="hop-kicker">{task.category}</p>
      <h3 className="mt-1 text-base">
        <Link href={`/host/ops/tasks/${task.id}`} className="font-semibold text-ocean-500">
          {task.title}
        </Link>
      </h3>
      <p className="mt-1 text-sm text-ocean-900/70">
        {task.dueDate ? `Due ${task.dueDate}` : "No due date"}
        {" · "}
        {scheduleLabel}
        {task.assigneeName ? ` · ${task.assigneeName}` : ""}
        {vendorName ? ` · ${vendorName}` : ""}
      </p>
      <p className="mt-1 text-xs text-ocean-900/50">
        {task.cadence === "once" ? "One time" : task.cadence}
        {task.photos.length > 0 ? ` · ${task.photos.length} photo hook${task.photos.length === 1 ? "" : "s"}` : ""}
        {" · "}
        {task.priority} priority
      </p>
      <div className="hop-actions">
        {TASK_STATUSES.map((status) => (
          <ApiForm
            key={status}
            op="set-status"
            endpoint="/api/host/ops/tasks"
            successText="Status saved"
          >
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="propertyId" value={task.propertyId} />
            <input type="hidden" name="status" value={status} />
            <button
              type="submit"
              disabled={task.status === status}
              className="rounded-full border border-sand-300 px-3 py-1 text-sm font-semibold"
            >
              {TASK_STATUS_LABEL[status]}
            </button>
          </ApiForm>
        ))}
      </div>
    </article>
  );
}
