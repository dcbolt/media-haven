import DeviceControlButton from "./device-control-button";

const THERMOSTATS = [
  {
    id: "t1",
    name: "Downstairs",
    house: "Likely Turtle · T1",
    online: true,
    temp: "74°F",
    rh: "52%",
    set: "Cool to 74 · guest range 70–78",
    warn: "Pool Slider sensor dropped (not pool equipment)",
  },
  {
    id: "t2",
    name: "Upstairs",
    house: "Shell Haven · T2",
    online: true,
    temp: "75°F",
    rh: "55%",
    set: "Cool to 75 · guest range 70–78",
    warn: "Filter / inspection reminder overdue",
  },
  {
    id: "t3",
    name: "Main Floor",
    house: "House unconfirmed · T3",
    online: true,
    temp: "73°F",
    rh: "50%",
    set: "Cool to 73 · guest range 70–78",
    warn: "Frequent-reboot alert — HVAC tech",
  },
  {
    id: "t4",
    name: "Unnamed",
    house: "T4 · offline",
    online: false,
    temp: "—",
    rh: "",
    set: "Vacant setback 80° max · never Off",
    warn: "",
  },
];

export default function ClimateBand() {
  return (
    <section id="climate" className="scroll-mt-6">
      <header className="mb-3">
        <h2 className="text-lg font-bold text-ocean-700">Climate · ecobee</h2>
        <p className="text-sm text-ocean-900/55">
          <span className="font-semibold text-ocean-700">Sample data</span> —
          read-only until HomeKit pairs from the Dunes node. Set guest ranges and
          PIN on the thermostats first (on-device).
        </p>
      </header>
      <p className="mb-3 rounded-xl border border-ocean-200 bg-ocean-50/60 px-3 py-2 text-xs text-ocean-900/70">
        HomeKit control path comes later — this band is layout + live-read
        placeholder only. No mid-stay setpoint writes from the cloud.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {THERMOSTATS.map((t) => (
          <article
            key={t.id}
            className="rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-ocean-900">
                {t.name}{" "}
                <span className="text-[10px] font-semibold uppercase text-ocean-900/40">
                  · Sample data
                </span>
              </h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  t.online
                    ? "bg-seafoam-500/15 text-seafoam-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {t.online ? "Online" : "Offline"}
              </span>
            </div>
            <p className="mt-2 text-xs text-ocean-900/50">{t.house}</p>
            <p className="mt-2 text-3xl font-bold text-ocean-800">
              {t.temp}
              {t.rh ? (
                <span className="text-base font-semibold text-ocean-900/45">
                  {" "}
                  · {t.rh}
                </span>
              ) : null}
            </p>
            <p className="mt-2 text-sm text-ocean-900/60">{t.set}</p>
            <div className="mt-2 h-1.5 rounded-full bg-gradient-to-r from-sky-300 via-amber-200 to-red-300" />
            {t.warn ? (
              <p className="mt-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                Sample data · {t.warn}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <DeviceControlButton
                label="Set vacant"
                disabled
                title="HomeKit path not live"
              />
              <DeviceControlButton
                label="Resume schedule"
                disabled
                title="HomeKit path not live"
              />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}