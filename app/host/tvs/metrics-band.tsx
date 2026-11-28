const QR_ROWS = [
  { code: "book", property: "Turtle", placement: "Living TV", scans: 4 },
  { code: "story", property: "Shell", placement: "Living TV", scans: 3 },
  { code: "portal", property: "Turtle", placement: "Rec room", scans: 2 },
  { code: "extend", property: "Shell", placement: "Bedroom 1", scans: 1 },
  { code: "Wi-Fi QR", property: "—", placement: "—", scans: "untracked" },
];

const APP_ROWS = [
  { tv: "Turtle living", signage: "11.2 h", streaming: "4.1 h", hdmi: "0.0 h" },
  { tv: "Turtle rec", signage: "9.8 h", streaming: "1.2 h", hdmi: "0.0 h" },
  { tv: "Shell living", signage: "6.4 h", streaming: "3.0 h", hdmi: "0.4 h" },
  { tv: "Bedrooms (7)", signage: "0.6 h", streaming: "5.5 h", hdmi: "0.0 h" },
];

const HEALTH_ROWS = [
  { signal: "Screens stale now", value: "from fleet KPIs" },
  {
    signal: "QR by TV / property / day",
    value: "Rebase onto PR #185 after migrations 0025/0026",
  },
  {
    signal: "Signage slide impressions",
    value: "Needs #185 (not merged in this PR)",
  },
  { signal: "Sonos cap re-applied", value: "node agent" },
  { signal: "Climate time-in-range", value: "HomeKit agent" },
];

export default function MetricsBand() {
  return (
    <section id="metrics" className="scroll-mt-6">
      <header className="mb-3">
        <h2 className="text-lg font-bold text-ocean-700">Metrics</h2>
        <p className="text-sm text-ocean-900/55">
          Sample week for layout. Per-TV QR and signage impressions land after{" "}
          <a
            href="https://github.com/dcbolt/media-haven/pull/185"
            className="font-semibold text-ocean-600 underline"
          >
            PR #185
          </a>{" "}
          merges (apply migrations 0025 → 0026 first, then rebase this branch).
        </p>
      </header>
      <div className="grid gap-3 lg:grid-cols-3">
        <article className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
          <h3 className="text-sm font-bold text-ocean-800">
            QR scans · last 7 days (sample)
          </h3>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-ocean-900/45">
                <th className="py-1">Code</th>
                <th className="py-1">Property</th>
                <th className="py-1">Placement</th>
                <th className="py-1">Scans</th>
              </tr>
            </thead>
            <tbody>
              {QR_ROWS.map((row) => (
                <tr key={row.code} className="border-t border-sand-100">
                  <td className="py-1.5">{row.code}</td>
                  <td className="py-1.5">{row.property}</td>
                  <td className="py-1.5">{row.placement}</td>
                  <td className="py-1.5">{row.scans}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
        <article className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
          <h3 className="text-sm font-bold text-ocean-800">
            App &amp; input minutes (sample)
          </h3>
          <p className="mt-1 text-xs text-ocean-900/45">
            Needs TV logger r1.1 timers on the node.
          </p>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-ocean-900/45">
                <th className="py-1">TV</th>
                <th className="py-1">Signage</th>
                <th className="py-1">Streaming</th>
                <th className="py-1">HDMI</th>
              </tr>
            </thead>
            <tbody>
              {APP_ROWS.map((row) => (
                <tr key={row.tv} className="border-t border-sand-100">
                  <td className="py-1.5">{row.tv}</td>
                  <td className="py-1.5">{row.signage}</td>
                  <td className="py-1.5">{row.streaming}</td>
                  <td className="py-1.5">{row.hdmi}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
        <article className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
          <h3 className="text-sm font-bold text-ocean-800">Health &amp; clamps</h3>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {HEALTH_ROWS.map((row) => (
                <tr key={row.signal} className="border-t border-sand-100">
                  <td className="py-1.5 text-ocean-900/70">{row.signal}</td>
                  <td className="py-1.5 font-medium text-ocean-800">
                    {row.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </div>
    </section>
  );
}