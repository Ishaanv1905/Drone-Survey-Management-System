import { LineChart } from "../../components/charts/LineChart";
import { niceTicks } from "../../components/charts/ticks";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/QueryState";
import { formatDuration, formatNumber } from "../../lib/format";

const CHARTS = [
  { field: "altitude", label: "Altitude", format: (value) => `${formatNumber(value)} m` },
  { field: "speed", label: "Speed", format: (value) => `${formatNumber(value, 1)} m/s` },
  { field: "batteryPercent", label: "Battery", format: (value) => `${value}%`, max: 100 },
];

// The label, the chart and its scale. The slider below lines up with them.
const ROW = "grid grid-cols-[5rem_1fr_1.75rem] gap-x-3";

// Replays a flight from its telemetry. Moving over the charts, or dragging the
// slider, picks a moment, and the map shows where the drone was right then.
// `moment` is a position in the recording, or null to stay at its end.
export function FlightRecorder({ telemetry, plannedSeconds, moment, onMoment, isFlying }) {
  if (telemetry.length === 0) {
    return (
      <Card title="Flight recorder">
        <EmptyState title="No telemetry yet">It is recorded once the drone launches.</EmptyState>
      </Card>
    );
  }

  const lastIndex = telemetry.length - 1;
  const index = Math.min(moment ?? lastIndex, lastIndex);
  const sample = telemetry[index];
  const { second: lastSecond } = telemetry[lastIndex];
  // During a flight the charts leave room for the part that is still to come.
  const maxX = Math.max(lastSecond, plannedSeconds ?? 0, 1);

  const pickSecond = (second) => {
    const nearest = telemetry.findLastIndex((item) => item.second <= second);
    onMoment(Math.max(nearest, 0));
  };

  return (
    <Card
      title="Flight recorder"
      action={
        <p className="text-sm text-muted tabular-nums">
          {formatDuration(sample.second)} into the flight
        </p>
      }
    >
      <div className="p-4">
        <div className="space-y-4">
          {CHARTS.map(({ field, label, format, max }) => {
            const maxY = max ?? niceTicks(Math.max(...telemetry.map((item) => item[field]))).at(-1);
            return (
              <div key={field} className={`${ROW} items-center`}>
                <div>
                  <p className="text-xs text-muted">{label}</p>
                  <p className="font-medium tabular-nums">{format(sample[field])}</p>
                </div>
                <LineChart
                  points={telemetry.map((item) => ({ x: item.second, y: item[field] }))}
                  maxX={maxX}
                  maxY={maxY}
                  activeX={sample.second}
                  onHover={pickSecond}
                />
                <div
                  className="flex h-[4.75rem] flex-col justify-between text-xs text-muted tabular-nums"
                  aria-hidden
                >
                  <span>{maxY}</span>
                  <span>0</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className={`${ROW} mt-3 min-h-9 items-center`}>
          {isFlying && moment !== null ? (
            <Button onClick={() => onMoment(null)}>Live</Button>
          ) : (
            <span className="text-xs text-muted">Replay</span>
          )}
          <input
            type="range"
            aria-label="Moment in the flight"
            aria-valuetext={`${formatDuration(sample.second)}: ${CHARTS.map(
              ({ field, label, format }) => `${label} ${format(sample[field])}`,
            ).join(", ")}`}
            min={0}
            max={lastIndex}
            value={index}
            onChange={(e) => onMoment(Number(e.target.value))}
            className="m-0 h-8 accent-chart"
            style={{ width: `${(lastSecond / maxX) * 100}%` }}
          />
        </div>
      </div>
    </Card>
  );
}
