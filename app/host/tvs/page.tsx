import Link from "next/link";
import { redirect } from "next/navigation";
import { isHostAuthenticated } from "@/lib/host-auth";
import { isHostNodeControlEnabled } from "@/lib/host-node-control-flag";
import { supabaseAdmin } from "@/lib/supabase";
import { listTvDevices } from "@/lib/tv";
import { pickActiveCampaign } from "@/lib/campaigns";
import { loadPairProfile } from "@/lib/pair-profile";
import {
  loadFleetNowPlayingContext,
  summarizeNowPlaying,
  type NowPlaying,
} from "@/lib/tv-now-playing";
import {
  isSonosQuietHours,
  sonosQuietHoursLabel,
} from "@/lib/sonos-policy";
import ApiForm from "../api-form";
import AudioBand from "./audio-band";
import ClimateBand from "./climate-band";
import FleetGrid from "./fleet-grid";
import { loadRokuActivitySummaryForHost, loadUsageSummaryForHost } from "@/lib/dunes-usage-events";
import { loadRokuStatusForHost } from "@/lib/dunes-roku-status";
import MetricsBand from "./metrics-band";
import RokuStatusBand from "./roku-status-band";
import { isOnline } from "./fleet-utils";

async function loadProperties(): Promise<{ id: string; name: string }[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  const { data } = await db.from("properties").select("id, name").order("name");
  return data ?? [];
}

export default async function TvManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  if (!(await isHostAuthenticated())) redirect("/host/login");

  const { ok, err } = await searchParams;
  const db = supabaseAdmin();
  const [devices, properties, pairProfile, nodeControlEnabled, rokuRows, usage, rokuActivity] =
    await Promise.all([
      listTvDevices(),
      loadProperties(),
      loadPairProfile(),
      isHostNodeControlEnabled(),
      db ? loadRokuStatusForHost(db) : Promise.resolve(null),
      db ? loadUsageSummaryForHost(db) : Promise.resolve(null),
      db ? loadRokuActivitySummaryForHost(db) : Promise.resolve(null),
    ]);
  const live = Boolean(supabaseAdmin());
  const quietNow = isSonosQuietHours(new Date());

  const contentPropertyIds = [
    ...new Set(
      devices
        .map((d) => d.joined_property_id || d.property_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const { byProperty, takeover, campaigns } = await loadFleetNowPlayingContext(
    contentPropertyIds
  );
  const nowPlayingByDevice = new Map<string, NowPlaying>();
  for (const tv of devices) {
    if (!tv.property_id) {
      nowPlayingByDevice.set(
        tv.id,
        summarizeNowPlaying({
          occupied: null,
          settings: null,
          takeover: null,
        })
      );
      continue;
    }
    const contentPid = tv.joined_property_id || tv.property_id;
    const pack = byProperty.get(contentPid);
    nowPlayingByDevice.set(
      tv.id,
      summarizeNowPlaying({
        occupied: tv.occupied,
        settings: pack?.settings ?? null,
        takeover,
        campaign: pickActiveCampaign(campaigns, contentPid),
      })
    );
  }

  const online = devices.filter((d) => isOnline(d.last_seen)).length;
  const linked = devices.filter((d) => d.property_id).length;
  const occupied = devices.filter((d) => d.occupied === true).length;
  const vacant = devices.filter((d) => d.occupied === false).length;
  const stale = devices.filter(
    (d) => d.property_id && !isOnline(d.last_seen)
  ).length;

  return (
    <main className="mx-auto max-w-7xl p-4 pb-12 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ocean-700">
            Screens &amp; devices
          </h1>
          <p className="mt-2 max-w-3xl text-ocean-900/70">
            Link TVs from the fleet below; unlinking sends a screen back to its
            pairing code until you claim it again. Fixture metrics, Sonos caps,
            and read-only climate are labeled{" "}
            <span className="font-semibold">Sample data</span> until node agents
            sync.
          </p>
        </div>
        <nav className="flex flex-wrap gap-1 rounded-full border border-sand-200 bg-white p-1 shadow-sm">
          {[
            { href: "#screens", label: "Screens" },
            { href: "#audio", label: "Audio" },
            { href: "#climate", label: "Climate" },
            { href: "#roku", label: "Roku" },
            { href: "#metrics", label: "Metrics" },
          ].map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-ocean-900/55 hover:bg-ocean-50 hover:text-ocean-800"
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </header>

      {live && devices.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ocean-900/45">
            KPI row · <span className="text-ocean-700">Sample data</span> for
            Sonos / climate until live sync
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
{[
            { label: "Online", value: `${online}/${devices.length}`, hint: "screens" },
            { label: "Linked", value: String(linked), hint: "paired" },
            { label: "Occupied", value: String(occupied), hint: "houses" },
            { label: "Vacant", value: String(vacant), hint: "linked" },
            { label: "Stale", value: String(stale), hint: "> 90s" },
            { label: "Sonos", value: "7/8", hint: "fixture" },
            { label: "Climate", value: "3/4", hint: "ecobee" },
            {
              label: "Quiet hours",
              value: sonosQuietHoursLabel(),
              hint: quietNow ? "active" : "off",
            },
          ].map((c) => (
            <div
              key={c.label}
              className="rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-black/5"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-ocean-900/45">
                {c.label}
              </p>
              <p
                className={`font-bold text-ocean-700 ${
                  c.label === "Quiet hours" ? "text-base" : "text-xl"
                }`}
              >
                {c.value}
              </p>
              <p className="text-[10px] text-ocean-900/40">{c.hint}</p>
            </div>
          ))}
          </div>
        </div>
      )}

      {!nodeControlEnabled && live && (
        <p className="mt-4 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-sm text-ocean-900/65">
          Host device commands are off until{" "}
          <span className="font-mono text-xs">host_node_control_enabled</span>{" "}
          and the node path are live. Buttons show &quot;Waiting on node control
          path&quot;.
        </p>
      )}
      {ok && (
        <p className="mt-4 rounded-xl bg-white p-3 font-semibold text-seafoam-500 shadow-sm">
          {
            {
              linked: "TV linked — signage updates in ~10 seconds.",
              unlinked: "TV unlinked — it now shows its pairing code.",
              renamed: "TV renamed.",
              reloaded:
                "Reload queued — the TV kiosk should refresh within ~10 seconds if online.",
              "pair-profile": "Pair profile saved — applies on next claim/link.",
              forgotten:
                "TV forgotten. If it's still powered on, it will reappear with a fresh pairing code.",
            }[ok]
          }
        </p>
      )}
      {err && (
        <p className="mt-4 rounded-xl bg-white p-3 font-semibold text-red-600 shadow-sm">
          That didn&apos;t work ({err}). If renaming fails, migration 0007 may
          not have run yet.
        </p>
      )}

      {!live && (
        <p className="mt-6 text-ocean-900/60">
          Supabase isn&apos;t configured — TV management needs the database.
        </p>
      )}
      {live && devices.length === 0 && (
        <p className="mt-6 text-ocean-900/60">
          No TVs yet. Open <span className="font-mono">/tv</span> on a TV&apos;s
          browser and it will appear here with a pairing code.
        </p>
      )}

      {live && devices.length > 0 && (
        <section id="screens" className="scroll-mt-6">
          <FleetGrid
            devices={devices}
            properties={properties}
            nowPlayingByDevice={nowPlayingByDevice}
            nodeControlEnabled={nodeControlEnabled}
          />
        </section>
      )}

      {live && (
        <>
          <div className="mt-10">
            <AudioBand nodeControlEnabled={nodeControlEnabled} />
          </div>
          <div className="mt-10">
            <ClimateBand />
          </div>
          <RokuStatusBand rows={rokuRows} />
          <div className="mt-10">
            <MetricsBand usage={usage} rokuActivity={rokuActivity} />
          </div>
        </>
      )}

      {live && (
        <section className="mt-8 rounded-2xl bg-white p-5 shadow-md">
          <h2 className="text-lg font-bold text-ocean-700">Pair profile</h2>
          <p className="mt-1 text-sm text-ocean-900/55">
            Defaults applied when you link a TV to a property (S5.1). Settings
            only — no migration. Device class is stored on the org until
            column 0022 lands.
          </p>
          <ApiForm
            op="pair-profile"
            endpoint="/api/host/tvs"
            className="mt-4 space-y-3"
            successText="Pair profile saved"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-ocean-900/50">
                Device class default
                <select
                  name="deviceClass"
                  defaultValue={pairProfile.deviceClass}
                  className="rounded-xl border border-sand-300 bg-sand-50 px-3 py-2 text-sm font-normal text-ocean-900"
                >
                  <option value="streamer">Streamer (entertainment SoC)</option>
                  <option value="signage">Signage (ambient only)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-ocean-900/50">
                Label prefix
                <input
                  name="labelPrefix"
                  defaultValue={pairProfile.labelPrefix}
                  placeholder="Living"
                  maxLength={24}
                  className="rounded-xl border border-sand-300 bg-sand-50 px-3 py-2 text-sm font-normal text-ocean-900"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-ocean-800">
              <input
                type="checkbox"
                name="autoLabel"
                value="on"
                defaultChecked={pairProfile.autoLabel}
                className="h-4 w-4 rounded border-sand-300"
              />
              Auto-label blank TVs as &quot;Prefix · Property&quot; on claim
            </label>
            <label className="flex items-center gap-2 text-sm text-ocean-800">
              <input
                type="checkbox"
                name="seedPlaylistIfEmpty"
                value="on"
                defaultChecked={pairProfile.seedPlaylistIfEmpty}
                className="h-4 w-4 rounded border-sand-300"
              />
              If property has no guest playlist, seed Beach day pack on claim
            </label>
            <button
              type="submit"
              className="rounded-full bg-ocean-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-ocean-700"
            >
              Save pair profile
            </button>
          </ApiForm>
        </section>
      )}

      {live && devices.length > 0 && (
        <p className="mt-6 text-sm text-ocean-900/45">
          Online = polled within 90s. Occupied = active in-house reservation.
          Now = expected mode + timeline from property settings (S0.3 proxy —
          never a bedroom screenshot). Deploy SHA on device rows deferred.
        </p>
      )}
    </main>
  );
}