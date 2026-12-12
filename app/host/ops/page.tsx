import Link from "next/link";
import { redirect } from "next/navigation";
import { isHostAuthenticated } from "@/lib/host-auth";
import { buildOpsSummary, sealSummary } from "@/lib/ops-maintenance";
import {
  listOpsProperties,
  listOpsTasks,
  listVendors,
  loadStaySpans,
} from "@/lib/ops-maintenance-store";

export const dynamic = "force-dynamic";

/**
 * Ops board overview: open tasks, maintenance by trade, and a 14-day
 * stay/open strip from reservation dates already in this app.
 * Rendered only from the sealed summary, so vendor contacts never reach
 * this page.
 */
export default async function OpsBoardPage() {
  if (!(await isHostAuthenticated())) redirect("/host/login");
  const [properties, tasks, vendors, stays] = await Promise.all([
    listOpsProperties(),
    listOpsTasks(),
    listVendors(),
    loadStaySpans(),
  ]);
  const summary = sealSummary(
    buildOpsSummary({
      tasks,
      vendors,
      properties: properties.ok ? properties.properties : [],
      stays: stays.stays,
      scheduleLoaded: stays.loaded,
      now: new Date(),
    })
  );

  return (
    <main className="mx-auto max-w-5xl p-4 pb-12 sm:p-6" data-ops="board">
      <header>
        <p className="hop-kicker">Haven Ops</p>
        <h1 className="mt-1 text-3xl font-bold text-ocean-700">Ops board</h1>
        <p className="mt-2 text-ocean-900/70">
          Tasks, trades, and vacant windows. The turnover checklist stays on{" "}
          <Link href="/host/turnover" className="font-semibold text-ocean-500">
            Maintenance
          </Link>
          . Nothing on this page is a guest feed.
        </p>
      </header>

      {!summary ? (
        <section className="hop-card">
          <h2>Summary withheld</h2>
          <p className="mt-2 text-sm text-ocean-900/70">
            The contact check refused this summary. No vendor details are shown.
          </p>
        </section>
      ) : (
        <>
          <section className="mt-4 grid gap-3 sm:grid-cols-4">
            <Count label="To do" value={summary.counts.open} />
            <Count label="In progress" value={summary.counts.inProgress} />
            <Count label="Done" value={summary.counts.done} />
            <Count label="Turnover open" value={summary.counts.turnoverOpen} />
          </section>

          <section className="hop-card">
            <h2 className="text-lg">Maintenance by trade</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-3">
              {summary.maintenanceByTrade.map((row) => (
                <li key={row.trade} className="flex items-center justify-between gap-3 text-sm">
                  <span>{row.trade}</span>
                  <span className="hop-pill open">{row.open}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="hop-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg">Schedule</h2>
              <p className="text-xs text-ocean-900/50">S stay · O open · next 14 days</p>
            </div>
            {summary.schedule ? (
              <div className="mt-3 space-y-3">
                {summary.schedule.rows.map((row) => (
                  <div key={row.propertyId}>
                    <Link
                      href={`/host/properties/${row.propertyId}?pane=maintenance`}
                      className="font-semibold text-ocean-500"
                    >
                      {row.name}
                    </Link>
                    <div className="hop-strip mt-1" aria-label={`${row.name} next 14 days`}>
                      {row.marks.map((mark, index) => (
                        <span key={summary.schedule?.days[index] ?? index} className={mark}>
                          {mark === "stay" ? "S" : "O"}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                {summary.schedule.rows.length === 0 ? (
                  <p className="text-sm text-ocean-900/60">No properties yet.</p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm text-ocean-900/60">
                Booking dates are not loaded in this session. Windows use
                reservation rows already stored here — this view does not call
                Guesty and does not create holds.
              </p>
            )}
          </section>

          <section className="hop-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg">Tasks due today</h2>
              <Link href="/host/ops/tasks" className="text-sm font-semibold text-ocean-500">
                Task board
              </Link>
            </div>
            {summary.tasksDueToday.length === 0 ? (
              <p className="mt-2 text-sm text-ocean-900/60">Nothing due today.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {summary.tasksDueToday.map((task) => (
                  <li key={task.id}>
                    <Link href={`/host/ops/tasks/${task.id}`} className="font-semibold text-ocean-500">
                      {task.title}
                    </Link>
                    <span className="text-ocean-900/60"> · {task.category}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="hop-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg">Directory</h2>
              <Link href="/host/ops/directory" className="text-sm font-semibold text-ocean-500">
                Vendor directory
              </Link>
            </div>
            {summary.vendors.length === 0 ? (
              <p className="mt-2 text-sm text-ocean-900/60">No vendors yet.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {summary.vendors.map((vendor) => (
                  <li key={vendor.id}>
                    {vendor.name}
                    <span className="text-ocean-900/60"> · {vendor.trade}</span>
                    {vendor.location ? (
                      <span className="text-ocean-900/50"> · {vendor.location}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <section className="hop-card mt-0">
      <p className="hop-kicker">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </section>
  );
}
