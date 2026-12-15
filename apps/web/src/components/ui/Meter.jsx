const FILLS = {
  accent: "bg-blue-600",
  good: "bg-green-600",
  warning: "bg-amber-500",
  danger: "bg-red-600",
};

export function Meter({ label, value, tone = "accent" }) {
  const percent = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="flex items-center gap-2">
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${FILLS[tone]}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-10 shrink-0 text-right font-mono text-xs tabular-nums">
        {value == null ? "–" : `${Math.round(percent)}%`}
      </span>
    </div>
  );
}

export function BatteryMeter({ value }) {
  const tone = value <= 20 ? "danger" : value <= 40 ? "warning" : "good";
  return <Meter label="Battery" value={value} tone={tone} />;
}
