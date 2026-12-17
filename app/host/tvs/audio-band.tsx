"use client";

import { useState } from "react";
import { Pause, Users, VolumeX } from "lucide-react";
import {
  SONOS_DAY_MAX_VOLUME,
  SONOS_OUTDOOR_QUIET_MAX_VOLUME,
  SONOS_QUIET_MAX_VOLUME,
  isSonosQuietHours,
  sonosQuietHoursLabel,
  sonosVolumeCap,
} from "@/lib/sonos-policy";
import DeviceControlButton from "./device-control-button";
import { useHostDeviceAction } from "./use-host-device-action";

type SpeakerRow = {
  id: string;
  name: string;
  meta: string;
  volume: number;
  outdoor: boolean;
  offline?: boolean;
};

const FIXTURE_SPEAKERS: SpeakerRow[] = [
  {
    id: "sonos-1",
    name: "Turtle downstairs",
    meta: "Living · eARC group",
    volume: 32,
    outdoor: false,
  },
  {
    id: "sonos-2",
    name: "Turtle upstairs",
    meta: "Living · eARC group",
    volume: 18,
    outdoor: false,
  },
  {
    id: "sonos-3",
    name: "Shell living",
    meta: "Living · eARC group",
    volume: 0,
    outdoor: false,
  },
  {
    id: "sonos-4",
    name: "Outdoor (unconfirmed)",
    meta: "Label needed",
    volume: 0,
    outdoor: true,
  },
  {
    id: "sonos-5",
    name: "Unlabeled 5–7",
    meta: "Need room names",
    volume: 10,
    outdoor: false,
  },
  {
    id: "sonos-8",
    name: "Unlabeled 8",
    meta: "Offline at last inventory",
    volume: 0,
    outdoor: false,
    offline: true,
  },
];

/** First fixture row id — Sonos inventory sync will replace when live. */
const SONOS_FLEET_PROXY_ID = FIXTURE_SPEAKERS[0]!.id;

export default function AudioBand({
  nodeControlEnabled,
}: {
  nodeControlEnabled: boolean;
}) {
  const [confirmPause, setConfirmPause] = useState(false);
  const { run, pending } = useHostDeviceAction();
  const now = new Date();
  const quiet = isSonosQuietHours(now);

  async function sonosAction(action: string, params?: Record<string, unknown>) {
    const { status } = await run({
      deviceKind: "sonos",
      deviceId: SONOS_FLEET_PROXY_ID,
      action,
      params,
      confirmStreamingAcknowledged: confirmPause ? true : undefined,
    });
    if (status === 409) {
      setConfirmPause(true);
    }
    if (status === 202) {
      setConfirmPause(false);
    }
  }

  return (
    <section id="audio" className="scroll-mt-6">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-ocean-700">Audio · Sonos</h2>
          <p className="text-sm text-ocean-900/55">
            <span className="font-semibold text-ocean-700">Sample data</span> —
            caps enforced on the node and in the API once the Sonos agent syncs.
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${
            quiet
              ? "bg-ocean-500/15 text-ocean-800"
              : "bg-sand-200 text-ocean-900/60"
          }`}
        >
          Quiet hours: {sonosQuietHoursLabel()}
          {quiet ? " · active" : " · off"}
        </span>
      </header>
      <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
          <h3 className="text-sm font-bold text-ocean-800">Rooms</h3>
          {FIXTURE_SPEAKERS.map((sp) => {
            const cap = sonosVolumeCap(sp.outdoor ? "outdoor" : "indoor", now);
            const pct = sp.offline ? 0 : Math.min(100, sp.volume);
            return (
              <div
                key={sp.id}
                className="grid items-center gap-2 border-b border-sand-100 py-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_1fr_auto]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ocean-900">{sp.name}</p>
                  <p className="text-xs text-ocean-900/50">{sp.meta}</p>
                </div>
                <div className="relative h-2 rounded-full bg-sand-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-ocean-500 to-amber-400"
                    style={{ width: `${pct}%` }}
                  />
                  <div
                    className="absolute top-[-3px] h-3.5 w-0.5 bg-red-700"
                    style={{ left: `${cap}%` }}
                    title={`Cap ${cap}`}
                  />
                </div>
                <p className="text-right text-xs text-ocean-900/55">
                  {sp.offline ? "Offline" : `${sp.volume} · cap ${cap}`}
                </p>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2 pt-2">
            <DeviceControlButton
              label="Pause all"
              disabled={!nodeControlEnabled}
              icon={Pause}
              busy={pending}
              onClick={() => {
                if (!confirmPause) {
                  setConfirmPause(true);
                  return;
                }
                void sonosAction("pause_all");
              }}
            />
            <DeviceControlButton
              label="Group living rooms"
              disabled={!nodeControlEnabled}
              icon={Users}
              busy={pending}
              onClick={() => void sonosAction("group")}
            />
            <DeviceControlButton
              label="Mute outdoor"
              disabled={!nodeControlEnabled}
              variant="danger"
              icon={VolumeX}
              busy={pending}
              onClick={() =>
                void sonosAction("mute", { zone: "outdoor" })
              }
            />
          </div>
          {confirmPause && (
            <p className="rounded-lg border border-dashed border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
              If a house is occupied and Sonos is playing, confirm before pause
              or regroup (shows what&apos;s playing when live state is wired).
              Tap Pause all again to dispatch.
            </p>
          )}
        </div>
        <div className="rounded-2xl bg-sand-100/80 p-4 text-sm text-ocean-900/70 shadow-sm ring-1 ring-sand-200">
          <h3 className="font-bold text-ocean-800">Host policy</h3>
          <dl className="mt-2 space-y-2">
            <div>
              <dt className="font-semibold text-ocean-900">Quiet hours</dt>
              <dd>
                {sonosQuietHoursLabel()}, night cap {SONOS_QUIET_MAX_VOLUME}{" "}
                (outdoor {SONOS_OUTDOOR_QUIET_MAX_VOLUME}).
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ocean-900">Day cap</dt>
              <dd>
                {SONOS_DAY_MAX_VOLUME} — node re-applies if guests raise volume.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ocean-900">Guest in-house</dt>
              <dd>Pause / regroup needs confirm when audio is playing.</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}