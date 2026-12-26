import type { RokuActivitySummary, UsageSummary } from "@/lib/dunes-usage-events";

const QR_ROWS_SAMPLE = [
  { code: "book", property: "Turtle", placement: "Living TV", scans: 4 },
  { code: "story", property: "Shell", placement: "Living TV", scans: 3 },
];

type MetricsBandProps = {
  usage: UsageSummary | null;
  rokuActivity: RokuActivitySummary[] | null;
};

export default function MetricsBand({ usage, rokuActivity }: MetricsBandProps) {
  const liveUsage = usage !== null;
  const liveRoku = rokuActivity !== null;

  return (
    <section id="metrics" className="scroll-mt-6">
      <header className="mb-3">
        <h2 className="text-lg font-bold text-ocean-700">Metrics</h2>
        <p className="text-sm text-ocean-900/55">
          {liveUsage || liveRoku ? (
            <>
              Live <span className="font-semibold">/go</span> scans,{" "}
              <span className="font-semibold">/welcome</span> opens, and Roku
              state-change history (zero guest PII).
            </>
          ) : (
            <>
              <span className="font-semibold text-ocean-700">Pending migration</span>{" "}
              — sample layout below until usage tables land.
            </>
          )}
        </p>
      </header>
      <div className="grid gap-3 lg:grid-cols-3">
        <article className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
          <h3 className="text-sm font-bold text-ocean-800">
            /go scans · last 7 days
          </h3>
          {liveUsage ? (
            <>
              <p className="mt-1 text-xs text-ocean-900/45">
                Total {usage.goScanTotal7d} redirects counted (slug only).
              </p>
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-ocean-900/45">
                    <th className="py-1">Slug</th>
                    <th className="py-1">Scans</th>
                  </tr>
                </thead>
                <tbody>
                  {usage.goScanBySlug.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="py-2 text-ocean-900/45">
                        No scans yet.
                      </td>
                    </tr>
                  ) : (
                    usage.goScanBySlug.map((row) => (
                      <tr key={row.slug} className="border-t border-sand-100">
                        <td className="py-1.5 font-mono text-xs">{row.slug}</td>
                        <td className="py-1.5">{row.count}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </>
          ) : (
            <table className="mt-2 w-full text-sm">
              <tbody>
                {QR_ROWS_SAMPLE.map((row) => (
                  <tr key={row.code} className="border-t border-sand-100">
                    <td className="py-1.5">{row.code}</td>
                    <td className="py-1.5">{row.scans}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
        <article className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
          <h3 className="text-sm font-bold text-ocean-800">
            /welcome opens · Roku activity
          </h3>
          {liveUsage ? (
            <dl className="mt-2 space-y-2 text-sm">
              <div className="flex justify-between border-b border-sand-100 pb-2">
                <dt className="text-ocean-900/65">Welcome opens (7d)</dt>
                <dd className="font-semibold text-ocean-800">
                  {usage.welcomeOpen7d}
                </dd>
              </div>
              <div className="flex justify-between border-b border-sand-100 pb-2">
                <dt className="text-ocean-900/65">Welcome opens (30d)</dt>
                <dd className="font-semibold text-ocean-800">
                  {usage.welcomeOpen30d}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-ocean-900/45">Sample — pending SQL.</p>
          )}
          {liveRoku && (
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-ocean-900/45">
                  <th className="py-1">Device</th>
                  <th className="py-1">Changes (7d)</th>
                </tr>
              </thead>
              <tbody>
                {rokuActivity.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-2 text-ocean-900/45">
                      No history yet.
                    </td>
                  </tr>
                ) : (
                  rokuActivity.slice(0, 8).map((row) => (
                    <tr
                      key={`${row.house}-${row.device_key}`}
                      className="border-t border-sand-100"
                    >
                      <td className="py-1.5">
                        {row.house} · {row.room}
                      </td>
                      <td className="py-1.5">{row.snapshot_count_7d}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </article>
        <article className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
          <h3 className="text-sm font-bold text-ocean-800">Health &amp; clamps</h3>
          <table className="mt-2 w-full text-sm">
            <tbody>
              <tr className="border-t border-sand-100">
                <td className="py-1.5 text-ocean-900/70">Usage events table</td>
                <td className="py-1.5 font-medium text-ocean-800">
                  {liveUsage ? "live" : "pending"}
                </td>
              </tr>
              <tr className="border-t border-sand-100">
                <td className="py-1.5 text-ocean-900/70">Roku history</td>
                <td className="py-1.5 font-medium text-ocean-800">
                  {liveRoku ? "live" : "pending"}
                </td>
              </tr>
              <tr className="border-t border-sand-100">
                <td className="py-1.5 text-ocean-900/70">Sonos cap re-applied</td>
                <td className="py-1.5 font-medium text-ocean-800">node agent</td>
              </tr>
            </tbody>
          </table>
        </article>
      </div>
    </section>
  );
}