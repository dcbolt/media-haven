import Link from "next/link";
import { redirect } from "next/navigation";
import { isHostAuthenticated } from "@/lib/host-auth";
import {
  TASK_STATUSES,
  TASK_STATUS_LABEL,
  TRADES,
  filterTasks,
  publicVendor,
  sortTasks,
  type TaskStatus,
} from "@/lib/ops-maintenance";
import {
  listOpsProperties,
  listOpsTasks,
  listVendors,
  loadStaySpans,
} from "@/lib/ops-maintenance-store";
import TaskCard from "../task-card";
import TaskComposer from "../task-composer";
import { propertySchedule, taskScheduleLabel } from "../schedule-view";

export const dynamic = "force-dynamic";

export default async function TaskBoardPage({
  searchParams,
}: {
  searchParams: Promise<{
    property?: string;
    status?: string;
    trade?: string;
    assignee?: string;
    recurring?: string;
    view?: string;
  }>;
}) {
  if (!(await isHostAuthenticated())) redirect("/host/login");
  const query = await searchParams;
  const [propertyList, tasks, vendors, stays] = await Promise.all([
    listOpsProperties(),
    listOpsTasks(),
    listVendors(),
    loadStaySpans(),
  ]);
  const properties = propertyList.ok ? propertyList.properties : [];
  const status = (TASK_STATUSES as readonly string[]).includes(query.status ?? "")
    ? (query.status as TaskStatus)
    : "all";
  const filtered = sortTasks(
    filterTasks(tasks, {
      propertyId: query.property,
      status,
      trade: query.trade,
      assignee: query.assignee,
      recurringOnly: query.recurring === "1",
    })
  );
  const view = query.view === "board" ? "board" : "list";
  const now = new Date();
  const schedules = properties.map((property) =>
    propertySchedule(property, stays.stays, stays.loaded, now)
  );
  const vendorOptions = vendors.map(publicVendor);
  const vendorName = new Map(vendorOptions.map((vendor) => [vendor.id, vendor.name]));
  const assignees = [
    ...new Set(tasks.map((task) => task.assigneeName).filter((name): name is string => Boolean(name))),
  ].sort();

  const href = (patch: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = {
      property: query.property,
      status: query.status,
      trade: query.trade,
      assignee: query.assignee,
      recurring: query.recurring,
      view,
      ...patch,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (value) params.set(key, value);
    }
    const text = params.toString();
    return text ? `/host/ops/tasks?${text}` : "/host/ops/tasks";
  };

  return (
    <main className="mx-auto max-w-5xl p-4 pb-12 sm:p-6" data-ops="tasks">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="hop-kicker">Maintenance</p>
          <h1 className="mt-1 text-3xl font-bold text-ocean-700">Tasks</h1>
          <p className="mt-1 text-sm text-ocean-900/60">
            {filtered.length} shown ·{" "}
            <Link href="/host/turnover" className="font-semibold text-ocean-500">
              Turnover checklist
            </Link>
          </p>
        </div>
        <div className="flex gap-2 text-sm font-semibold">
          <Link href={href({ view: "list" })} className={view === "list" ? "text-ocean-500" : "text-ocean-900/50"}>
            List
          </Link>
          <Link href={href({ view: "board" })} className={view === "board" ? "text-ocean-500" : "text-ocean-900/50"}>
            Board
          </Link>
        </div>
      </header>

      <form method="get" action="/host/ops/tasks" className="hop-filters hop-card">
        <input type="hidden" name="view" value={view} />
        <label>
          Property
          <select name="property" defaultValue={query.property ?? "all"}>
            <option value="all">All properties</option>
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Assignee
          <select name="assignee" defaultValue={query.assignee ?? "all"}>
            <option value="all">Anyone</option>
            {assignees.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={status}>
            <option value="all">Any status</option>
            {TASK_STATUSES.map((item) => (
              <option key={item} value={item}>
                {TASK_STATUS_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Trade
          <select name="trade" defaultValue={query.trade ?? "all"}>
            <option value="all">Any trade</option>
            {TRADES.map((trade) => (
              <option key={trade} value={trade}>
                {trade}
              </option>
            ))}
          </select>
        </label>
        <label className="hop-check">
          <input type="checkbox" name="recurring" value="1" defaultChecked={query.recurring === "1"} />
          Recurring only
        </label>
        <button type="submit" className="rounded-full bg-ocean-500 px-4 py-2 text-sm font-semibold text-white">
          Filter
        </button>
      </form>

      {filtered.length === 0 ? (
        <p className="hop-card text-sm text-ocean-900/60">No tasks match these filters.</p>
      ) : view === "list" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              scheduleLabel={taskScheduleLabel(task, stays.stays, stays.loaded)}
              vendorName={task.vendorId ? vendorName.get(task.vendorId) ?? null : null}
            />
          ))}
        </div>
      ) : (
        <div className="hop-board">
          {TASK_STATUSES.map((column) => {
            const items = filtered.filter((task) => task.status === column);
            return (
              <section key={column} className="hop-col">
                <h2 className="text-sm font-semibold">
                  {TASK_STATUS_LABEL[column]} · {items.length}
                </h2>
                <div className="mt-2 space-y-3">
                  {items.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      scheduleLabel={taskScheduleLabel(task, stays.stays, stays.loaded)}
                      vendorName={task.vendorId ? vendorName.get(task.vendorId) ?? null : null}
                    />
                  ))}
                  {items.length === 0 ? (
                    <p className="text-xs text-ocean-900/50">Nothing here</p>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <TaskComposer schedules={schedules} vendors={vendorOptions} />
    </main>
  );
}
