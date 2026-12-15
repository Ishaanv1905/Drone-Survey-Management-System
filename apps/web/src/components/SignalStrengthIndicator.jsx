function barsFromSignal(level) {
  if (level >= 80) return 4;
  if (level >= 55) return 3;
  if (level >= 30) return 2;
  if (level > 0) return 1;
  return 0;
}

function SignalStrengthIndicator({ level = 0 }) {
  const safeLevel = Math.max(0, Math.min(100, Number(level) || 0));
  const activeBars = barsFromSignal(safeLevel);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "2px", height: "16px" }}>
        {[1, 2, 3, 4].map((bar) => (
          <div
            key={bar}
            style={{
              width: "4px",
              height: `${bar * 4}px`,
              background: bar <= activeBars ? "#2563eb" : "#d1d5db",
              borderRadius: "1px",
            }}
          />
        ))}
      </div>
      <span style={{ fontSize: "12px", color: "#333" }}>{safeLevel}%</span>
    </div>
  );
}

export default SignalStrengthIndicator;
