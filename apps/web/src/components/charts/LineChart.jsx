// One line over time, meant to be stacked with others that share its time axis.
// `points` is [{ x, y }]. The line is stretched to fit, but keeps its thickness.
export function LineChart({ points, maxX, maxY, activeX, onHover }) {
  const path = points.map(({ x, y }) => `${(x / maxX) * 100},${100 - (y / maxY) * 100}`).join(" ");

  return (
    <div
      className="relative h-16 touch-pan-y border-b border-line"
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        onHover(((event.clientX - box.left) / box.width) * maxX);
      }}
      aria-hidden
    >
      <div className="absolute inset-x-0 top-0 border-t border-line" />
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
      >
        <polyline
          points={path}
          fill="none"
          stroke="var(--color-chart)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div
        className="absolute inset-y-0 w-px bg-ink"
        style={{ left: `${(activeX / maxX) * 100}%` }}
      />
    </div>
  );
}
