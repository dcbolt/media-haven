import type { RokuStatusRow } from "@/lib/dunes-roku-status";

function fmt(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function houseLabel(house: string): string {
  return house === "turtle" ? "Turtle" : house === "shell" ? "Shell" : house;
}

export default function RokuStatusBand({ rows }: { rows: RokuStatusRow[] | null }) {
  const live = rows !== null;
  const byHouse = { turtle: [] as RokuStatusRow[], shell: [] as RokuStatusRow[] };
  for (const row of rows ?? []) {
    if (row.house === "turtle") byHouse.turtle.push(row);
    else if (row.house === "shell") byHouse.shell.push(row);
  }

  return (
    <section id="roku" className="mt-10 scroll-mt-6">
      <header className="mb-3">
        <h2 className="text-lg font-bold text-ocean-700">Roku (Dunes)</h2>
        <p className="text-sm text-ocean-900/55">
          {live ? (
            <>
              Live state from the Dunes node. Living-room rows show the{" "}
              <span className="font-semibold text-ocean-800">Roku Ultra</span>{" "}
              only — not Samsung TV power or HDMI input.
            </>
          ) : (
            <>
              <span className="font-semibold text-ocean-700">Pending migration</span>{" "}
              — tables not ready yet; ingest continues to accept Bearer POSTs once
              SQL lands.
            </>
          )}
        </p>
      </header>
      {!live && (
        <p className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-sm text-ocean-900/65">
          No Roku telemetry in storage yet.
        </p>
      )}
      {live && rows.length === 0 && (
        <p className="text-sm text-ocean-900/55">No devices reported yet.</p>
      )}
      {live && rows.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {(["turtle", "shell"] as const).map((house) => (
            <article
              key={house}
              className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5"
            >
              <h3 className="text-sm font-bold text-ocean-800">
                {houseLabel(house)} Haven
              </h3>
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-ocean-900/45">
                    <th className="py-1">Room</th>
                    <th className="py-1">Power</th>
                    <th className="py-1">App</th>
                    <th className="py-1">Player</th>
                    <th className="py-1">Last play</th>
                    <th className="py-1">Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {(byHouse[house].length > 0 ? byHouse[house] : []).map((row) => (
                    <tr
                      key={`${row.house}-${row.device_key}`}
                      className="border-t border-sand-100"
                    >
                      <td className="py-1.5">
                        {row.room}
                        {/living/i.test(row.room) && (
                          <span className="mt-0.5 block text-[10px] text-ocean-900/45">
                            Roku Ultra only
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 font-medium">{row.power_state ?? "—"}</td>
                      <td className="py-1.5">{row.active_app ?? "—"}</td>
                      <td className="py-1.5">{row.player_state ?? "—"}</td>
                      <td className="py-1.5 text-xs">{fmt(row.last_play_at)}</td>
                      <td className="py-1.5 text-xs">{fmt(row.last_activity_at)}</td>
                    </tr>
                  ))}
                  {byHouse[house].length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-3 text-ocean-900/45">
                        No rooms reported.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}