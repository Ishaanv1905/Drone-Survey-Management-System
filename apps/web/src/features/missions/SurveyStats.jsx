import { Details } from "../../components/ui/Details";
import { formatArea, formatDistance, formatNumber } from "../../lib/format";

// What the planned route adds up to.
export function SurveyStats({ stats }) {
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
        ]}
      />
    </section>
  );
}
