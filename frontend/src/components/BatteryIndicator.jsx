function batteryColor(level) {
  if (level >= 70) return "#16a34a";
  if (level >= 35) return "#f59e0b";
  return "#dc2626";
}

function BatteryIndicator({ level = 0 }) {
  const safeLevel = Math.max(0, Math.min(100, Number(level) || 0));

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <div
        style={{
          width: "58px",
          height: "18px",
          border: "1px solid #999",
          borderRadius: "4px",
          position: "relative",
          background: "#fff",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${safeLevel}%`,
            height: "100%",
            background: batteryColor(safeLevel),
            transition: "width 0.3s ease",
          }}
        />
      </div>
      <span style={{ fontSize: "12px", color: "#333" }}>{safeLevel}%</span>
    </div>
  );
}

export default BatteryIndicator;
