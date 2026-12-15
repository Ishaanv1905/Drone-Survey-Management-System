import { groundSampleCm, photoFootprint, photoSpacing } from "./camera.js";
import { coverageOf } from "./coverage.js";
import { countLanes, outlineLanes, parallelLanes, startNearest } from "./lanes.js";
import { bestLaneAngle, distance, isSimplePolygon, polygonArea } from "./polygon.js";
import { createProjection } from "./projection.js";

const MIN_AREA = 100; // m²
const MAX_AREA = 4_000_000; // m², or 4 km²
const MAX_LANES = 300;

// A survey that cannot be planned. The message can be shown to the user.
export class SurveyError extends Error {
  name = "SurveyError";
}

// Works out the flight that photographs the area inside `boundary`. The
// dashboard uses this for its live preview and the API for the mission it
// saves, so the two always agree.
export function planSurvey({ boundary, areaType, altitude, overlapPercent }) {
  const projection = createProjection(boundary[0]);
  const corners = boundary.map(projection.toMetres);
  if (!isSimplePolygon(corners)) throw new SurveyError("The outline of the area crosses itself");

  const area = polygonArea(corners);
  if (area < MIN_AREA) throw new SurveyError("The area is too small to survey");
  if (area > MAX_AREA) throw new SurveyError("The area is too large: the limit is 4 km²");

  const photo = photoFootprint(altitude);
  const spacing = photoSpacing(altitude, overlapPercent);
  const lanes = lanesFor(areaType, corners, photo, spacing);

  const route = lanes.flatMap(({ from, to }) => [from, to]);
  const points = route.filter((point, i) => i === 0 || distance(route[i - 1], point) > 0.01);
  const photosOn = (lane) => Math.floor(distance(lane.from, lane.to) / spacing.alongLane) + 1;
  const coverage = coverageOf(corners, lanes, photo);

  return {
    waypoints: points.map((point, i) => {
      const { latitude, longitude } = projection.toPosition(point);
      // Seven decimals is about a centimetre.
      return {
        latitude: Number(latitude.toFixed(7)),
        longitude: Number(longitude.toFixed(7)),
        sequence: i + 1,
      };
    }),
    stats: {
      area,
      areaCovered: area * coverage,
      coveragePercent: coverage * 100,
      distanceMeters: points.reduce(
        (sum, point, i) => (i === 0 ? 0 : sum + distance(points[i - 1], point)),
        0,
      ),
      laneCount: lanes.length,
      photoCount: lanes.reduce((sum, lane) => sum + photosOn(lane), 0),
      groundSampleCm: groundSampleCm(altitude),
    },
  };
}

function lanesFor(areaType, corners, photo, spacing) {
  if (areaType === "PERIMETER") return outlineLanes(corners);

  const along = { photoWidth: photo.width, spacing: spacing.betweenLanes };
  const angle = bestLaneAngle(corners);
  const passes = [{ ...along, angle }];
  // A second pass at a right angle, which helps with 3D models of steep terrain.
  if (areaType === "CROSSHATCH") passes.push({ ...along, angle: angle + Math.PI / 2 });

  // Checked before building them: a low flight over a large area could need
  // millions.
  const total = passes.reduce((sum, pass) => sum + countLanes(corners, pass), 0);
  if (total > MAX_LANES) {
    throw new SurveyError(
      "This needs too many lanes: fly higher, lower the overlap or draw a smaller area",
    );
  }

  const [first, second] = passes.map((pass) => parallelLanes(corners, pass));
  return second ? [...first, ...startNearest(second, first.at(-1).to)] : first;
}
