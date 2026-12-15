import { distance, edgesOf, extentBetween, rotate } from "./polygon.js";

// How many lanes it takes to cover the polygon, flying in the direction `angle`.
export function countLanes(corners, { angle, photoWidth, spacing }) {
  const ys = corners.map((corner) => rotate(corner, -angle).y);
  const inner = Math.max(...ys) - Math.min(...ys) - photoWidth;
  return inner > 0 ? Math.ceil(inner / spacing - 1e-9) + 1 : 1;
}

// Parallel lanes that together photograph the whole polygon, flown back and
// forth like mowing a lawn. Each lane is { from, to }.
export function parallelLanes(corners, options) {
  const { angle, photoWidth } = options;
  // Turn the polygon so that the lanes run east-west, which keeps the maths
  // simple, and turn the finished lanes back at the end.
  const turned = corners.map((corner) => rotate(corner, -angle));
  const ys = turned.map(({ y }) => y);
  const bottom = Math.min(...ys);
  const height = Math.max(...ys) - bottom;

  // The outer lanes fly half a photo inside the edge. The rest are spread evenly
  // between them, at most `spacing` apart.
  const count = countLanes(corners, options);
  const step = count > 1 ? (height - photoWidth) / (count - 1) : 0;
  const firstY = count > 1 ? bottom + photoWidth / 2 : bottom + height / 2;

  return Array.from({ length: count }, (_, i) => {
    const y = firstY + i * step;
    // Long enough for everything within the photo's width, so that slanted
    // edges are covered too.
    const { start, end } = extentBetween(turned, y - photoWidth / 2, y + photoWidth / 2);
    const lane = [
      { x: start, y },
      { x: end, y },
    ].map((point) => rotate(point, angle));
    const [from, to] = i % 2 === 0 ? lane : lane.reverse();
    return { from, to };
  });
}

// One lap along the outline.
export const outlineLanes = (corners) => edgesOf(corners);

const reversed = (lanes) => lanes.toReversed().map(({ from, to }) => ({ from: to, to: from }));
const flipped = (lanes) => lanes.map(({ from, to }) => ({ from: to, to: from }));

// The same lanes, entered at whichever of their four ends is nearest.
export function startNearest(lanes, point) {
  const options = [lanes, reversed(lanes), flipped(lanes), flipped(reversed(lanes))];
  return options.reduce((best, option) =>
    distance(point, option[0].from) < distance(point, best[0].from) ? option : best,
  );
}
