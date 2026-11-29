"use client";

import { useState } from "react";
import type { NowPlaying } from "@/lib/tv-now-playing";
import type { TvDeviceRow } from "@/lib/tv";
import DeviceControlButton from "./device-control-button";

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
  const occupied = tv.occupied === true;
  const streaming = isStreamingNow(now);
  const needsConfirm = occupied && streaming;
  const disabled = !nodeControlEnabled;

  const destructive = [
    { label: "Power off", action: "power_off" },
    { label: "Input", action: "input_change" },
    { label: "Launch signage", action: "launch_signage" },
  ];

  return (
    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-sand-100 pt-2">
      {destructive.map((d) => (
        <DeviceControlButton
          key={d.action}
          label={d.label}
          disabled={disabled || !tv.property_id}
          variant={d.action === "power_off" ? "danger" : "default"}
          onClick={() => {
            if (needsConfirm) setConfirmOpen(true);
          }}
        />
      ))}
      <DeviceControlButton
        label="Power on"
        disabled={disabled || !tv.property_id}
        variant="primary"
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