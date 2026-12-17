"use client";

import { useState } from "react";
import {
  MonitorPlay,
  Power,
  PowerOff,
  Tv,
} from "lucide-react";
import type { NowPlaying } from "@/lib/tv-now-playing";
import type { TvDeviceRow } from "@/lib/tv";
import DeviceControlButton from "./device-control-button";
import { useHostDeviceAction } from "./use-host-device-action";

function isStreamingNow(now: NowPlaying | undefined): boolean {
  if (!now) return false;
  if (now.mode !== "guest") return false;
  const h = now.headline.toLowerCase();
  return (
    h.includes("netflix") ||
    h.includes("disney") ||
    h.includes("hulu") ||
    h.includes("streaming") ||
    h.includes("hdmi")
  );
}

const DESTRUCTIVE = [
  { label: "Power off", action: "power_off", icon: PowerOff },
  { label: "Input", action: "input_change", icon: Tv },
  { label: "Launch signage", action: "launch_signage", icon: MonitorPlay },
] as const;

export default function TvStreamingControls({
  tv,
  now,
  nodeControlEnabled,
}: {
  tv: TvDeviceRow;
  now: NowPlaying | undefined;
  nodeControlEnabled: boolean;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { run, pending } = useHostDeviceAction();
  const occupied = tv.occupied === true;
  const streaming = isStreamingNow(now);
  const needsConfirm = occupied && streaming;
  const disabled = !nodeControlEnabled || !tv.property_id;

  async function dispatch(action: string, confirmStreamingAcknowledged?: boolean) {
    const { status } = await run({
      deviceKind: "tv",
      deviceId: tv.id,
      action,
      confirmStreamingAcknowledged,
    });
    if (status === 409) {
      setConfirmOpen(true);
    }
    if (status === 202) {
      setConfirmOpen(false);
    }
  }

  function onDestructive(action: string) {
    if (needsConfirm && !confirmOpen) {
      setConfirmOpen(true);
      return;
    }
    const acknowledged = needsConfirm ? true : undefined;
    void dispatch(action, acknowledged);
  }

  return (
    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-sand-100 pt-2">
      {DESTRUCTIVE.map((d) => (
        <DeviceControlButton
          key={d.action}
          label={d.label}
          disabled={disabled}
          variant={d.action === "power_off" ? "danger" : "default"}
          icon={d.icon}
          busy={pending}
          onClick={() => onDestructive(d.action)}
        />
      ))}
      <DeviceControlButton
        label="Power on"
        disabled={disabled}
        variant="primary"
        icon={Power}
        busy={pending}
        onClick={() => void dispatch("power_on")}
      />
      {needsConfirm && confirmOpen && (
        <p className="w-full rounded-lg border border-dashed border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">
          Guest may be watching:{" "}
          <span className="font-semibold">{now?.headline ?? "Streaming"}</span>.
          Confirm before power off, input change, or launching signage.
        </p>
      )}
    </div>
  );
}