import { Details } from "../../components/ui/Details";
import { formatArea, formatDistance, formatDuration, formatNumber } from "../../lib/format";

// What the planned route adds up to. `flight` is only known once a drone is
// chosen, because it includes the way from and to its home.
export function SurveyStats({ stats, flight }) {
  return (
    <section aria-label="Planned survey" className="rounded-md border border-line bg-canvas p-4">
      <Details
        className="grid-cols-3"
        items={[
          ["Area", formatArea(stats.area)],
          ["Photographed", `${formatNumber(stats.coveragePercent)}%`],
          ["Detail", `${formatNumber(stats.groundSampleCm, 1)} cm/px`],
          ["Route", formatDistance(stats.distanceMeters)],
          ["Lanes", formatNumber(stats.laneCount)],
          ["Photos", formatNumber(stats.photoCount)],
          ...(flight
            ? [
                ["Flight time", formatDuration(flight.durationSeconds)],
                // Rounded up, like in the pre-flight checks.
                ["Battery use", `${Math.ceil(flight.batteryUsed)}%`],
              ]
            : []),
        ]}
      />
    </section>
  );
}
