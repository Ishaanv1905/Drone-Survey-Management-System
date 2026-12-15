import { containsPoint, distance } from "./polygon.js";

const SAMPLES_PER_SIDE = 64;

// The share of the polygon (0 to 1) that shows up in at least one photo.
// Estimated by checking an even grid of points instead of merging shapes.
export function coverageOf(corners, lanes, photo) {
  const xs = corners.map(({ x }) => x);
  const ys = corners.map(({ y }) => y);
  const [left, bottom] = [Math.min(...xs), Math.min(...ys)];
  const stepX = (Math.max(...xs) - left) / SAMPLES_PER_SIDE;
  const stepY = (Math.max(...ys) - bottom) / SAMPLES_PER_SIDE;

  const samples = [];
  for (let row = 0; row < SAMPLES_PER_SIDE; row++) {
    for (let column = 0; column < SAMPLES_PER_SIDE; column++) {
      const point = { x: left + (column + 0.5) * stepX, y: bottom + (row + 0.5) * stepY };
      if (containsPoint(corners, point)) samples.push(point);
    }
  }
  // A sliver can slip between the points of the grid, so fall back to its corners.
  if (samples.length === 0) samples.push(...corners);

  const strips = lanes.map((lane) => toStrip(lane, photo));
  const covered = samples.filter((point) => strips.some((strip) => isInStrip(strip, point)));
  return covered.length / samples.length;
}

// Photos taken along a lane cover a strip, with half a photo beyond each end.
function toStrip({ from, to }, photo) {
  const length = distance(from, to);
  const direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  return { from, direction, length, beyond: photo.length / 2, sideways: photo.width / 2 };
}

function isInStrip({ from, direction, length, beyond, sideways }, point) {
  const dx = point.x - from.x;
  const dy = point.y - from.y;
  const along = dx * direction.x + dy * direction.y;
  const across = Math.abs(dx * direction.y - dy * direction.x);
  return along >= -beyond && along <= length + beyond && across <= sideways + 1e-6;
}
