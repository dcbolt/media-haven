"use client";

type Props = {
  label: string;
  disabled: boolean;
  variant?: "default" | "primary" | "danger";
  title?: string;
  onClick?: () => void;
  type?: "button" | "submit";
};

const WAITING_TOOLTIP = "Waiting on node control path";

export default function DeviceControlButton({
  label,
  disabled,
  variant = "default",
  title,
  onClick,
  type = "button",
}: Props) {
  const tooltip = disabled ? title ?? WAITING_TOOLTIP : title;
  const base =
    "rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition";
  const styles =
    variant === "primary"
      ? "border-ocean-700 bg-ocean-700 text-white"
      : variant === "danger"
        ? "border-red-200 text-red-800"
        : "border-sand-300 bg-white text-ocean-800";

  return (
    <button
      type={type}
      disabled={disabled}
      title={tooltip}
      onClick={onClick}
      className={`${base} ${styles} disabled:cursor-not-allowed disabled:opacity-45`}
    >
      {label}
    </button>
  );
}