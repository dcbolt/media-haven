"use client";

import type { LucideIcon } from "lucide-react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  disabled: boolean;
  variant?: "default" | "primary" | "danger";
  title?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  busy?: boolean;
  icon?: LucideIcon;
};

const WAITING_TOOLTIP = "Waiting on node control path";

export default function DeviceControlButton({
  label,
  disabled,
  variant = "default",
  title,
  onClick,
  type = "button",
  busy = false,
  icon: Icon,
}: Props) {
  const tooltip = disabled ? title ?? WAITING_TOOLTIP : title;
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition";
  const styles =
    variant === "primary"
      ? "border-ocean-700 bg-ocean-700 text-white"
      : variant === "danger"
        ? "border-red-200 text-red-800"
        : "border-sand-300 bg-white text-ocean-800";

  return (
    <button
      type={type}
      disabled={disabled || busy}
      title={tooltip}
      onClick={onClick}
      className={cn(
        base,
        styles,
        "disabled:cursor-not-allowed disabled:opacity-45"
      )}
    >
      {busy ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
      ) : Icon ? (
        <Icon className="size-3.5 shrink-0" aria-hidden />
      ) : null}
      {label}
    </button>
  );
}