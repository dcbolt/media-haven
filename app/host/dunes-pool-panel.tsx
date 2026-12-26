import type { PoolTelemetryPublic } from "@/lib/dunes-pool-telemetry";

function temp(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v.toFixed(1)}°F`;
}

function houseTitle(house: "turtle" | "shell"): string {
  return house === "turtle" ? "Turtle Haven" : "Shell Haven";
}

function HouseCard({
  house,
  snap,
}: {
  house: "turtle" | "shell";
  snap: PoolTelemetryPublic | null;
}) {
  if (!snap) {
    return (
      <article className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ocean-100">
        <h3 className="text-sm font-bold text-ocean-800">{houseTitle(house)}</h3>
        <p className="mt-2 text-sm text-ocean-900/50">No telemetry yet.</p>
      </article>
    );
  }
  return (
    <article className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ocean-100">
      <h3 className="text-sm font-bold text-ocean-800">{houseTitle(house)}</h3>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-ocean-900/55">Pool</dt>
        <dd className="font-semibold text-ocean-800">{temp(snap.pool_temp_f)}</dd>
        <dt className="text-ocean-900/55">Spa</dt>
        <dd className="font-semibold text-ocean-800">{temp(snap.spa_temp_f)}</dd>
        <dt className="text-ocean-900/55">Air</dt>
        <dd>{temp(snap.air_temp_f)}</dd>
        <dt className="text-ocean-900/55">Pool heat</dt>
        <dd>{snap.pool_heater_on ? "On" : "Off"}</dd>
        <dt className="text-ocean-900/55">Spa heat</dt>
        <dd>{snap.spa_heater_on ? "On" : "Off"}</dd>
        <dt className="text-ocean-900/55">Pump</dt>
        <dd>{snap.pump_on ? "On" : "Off"}</dd>
      </dl>
      <p className="mt-2 text-[11px] text-ocean-900/45">
        Read-only snapshot · reported{" "}
        {new Date(snap.reported_at).toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })}
      </p>
    </article>
  );
}

export default function DunesPoolPanel({
  poolByHouse,
}: {
  poolByHouse: Record<"turtle" | "shell", PoolTelemetryPublic | null> | null;
}) {
  const live = poolByHouse !== null;
  return (
    <section className="mt-6" aria-labelledby="dunes-pool-heading">
      <h2 id="dunes-pool-heading" className="text-lg font-bold text-ocean-700">
        Dunes pool &amp; spa
      </h2>
      <p className="mt-1 text-sm text-ocean-900/55">
        {live
          ? "Read-only OmniLogic telemetry — no controls from Stay OS."
          : "Pending migration — pool ingest accepts Bearer POSTs once SQL lands."}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <HouseCard house="turtle" snap={poolByHouse?.turtle ?? null} />
        <HouseCard house="shell" snap={poolByHouse?.shell ?? null} />
      </div>
    </section>
  );
}