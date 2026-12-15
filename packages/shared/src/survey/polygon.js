// Geometry on polygons given as a list of { x, y } corners in metres. The last
// corner is joined to the first.

export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

export const edgesOf = (corners) =>
  corners.map((from, i) => ({ from, to: corners[(i + 1) % corners.length] }));

// Positive when c lies to the left of the line from a to b, zero when on it.
const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

export function rotate({ x, y }, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export function polygonArea(corners) {
  const doubled = edgesOf(corners).reduce(
    (sum, { from, to }) => sum + from.x * to.y - to.x * from.y,
    0,
  );
  return Math.abs(doubled) / 2;
}

// Counts how many edges a ray going east from the point crosses. An odd number
// means the point is inside.
export function containsPoint(corners, point) {
  return edgesOf(corners).reduce((inside, { from, to }) => {
    if (from.y > point.y === to.y > point.y) return inside;
    const crossingX = from.x + ((point.y - from.y) / (to.y - from.y)) * (to.x - from.x);
    return crossingX > point.x ? !inside : inside;
  }, false);
}

function segmentsTouch(a, b, c, d) {
  const isWithin = (p, q, r) =>
    Math.min(p.x, q.x) <= r.x &&
    r.x <= Math.max(p.x, q.x) &&
    Math.min(p.y, q.y) <= r.y &&
    r.y <= Math.max(p.y, q.y);

  const [c1, d1, a1, b1] = [turn(a, b, c), turn(a, b, d), turn(c, d, a), turn(c, d, b)];
  if (c1 * d1 < 0 && a1 * b1 < 0) return true;
  return (
    (c1 === 0 && isWithin(a, b, c)) ||
    (d1 === 0 && isWithin(a, b, d)) ||
    (a1 === 0 && isWithin(c, d, a)) ||
    (b1 === 0 && isWithin(c, d, b))
  );
}

// False when the outline crosses or touches itself, like a figure of eight.
export function isSimplePolygon(corners) {
  const edges = edgesOf(corners);

  return edges.every((edge, i) => {
    const next = edges[(i + 1) % edges.length];
    const doublesBack =
      turn(edge.from, edge.to, next.to) === 0 &&
      (edge.to.x - edge.from.x) * (next.to.x - next.from.x) +
        (edge.to.y - edge.from.y) * (next.to.y - next.from.y) <=
        0;
    if (doublesBack) return false;

    // Neighbouring edges always share a corner, so compare with the others only.
    return edges.every((other, j) => {
      const isNeighbour = Math.abs(i - j) <= 1 || Math.abs(i - j) === edges.length - 1;
      return isNeighbour || !segmentsTouch(edge.from, edge.to, other.from, other.to);
    });
  });
}

// The smallest convex shape around the points (Andrew's monotone chain).
export function convexHull(points) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const halfHull = (ordered) => {
    const hull = [];
    for (const point of ordered) {
      while (hull.length >= 2 && turn(hull.at(-2), hull.at(-1), point) <= 0) hull.pop();
      hull.push(point);
    }
    return hull.slice(0, -1);
  };
  return [...halfHull(sorted), ...halfHull(sorted.reverse())];
}

// The direction in which the polygon is narrowest to cross, so that flying
// along it needs the fewest lanes. It always runs along an edge of the hull.
export function bestLaneAngle(corners) {
  const hull = convexHull(corners);
  let best = { width: Infinity, angle: 0 };

  for (const { from, to } of edgesOf(hull)) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const ys = hull.map((corner) => rotate(corner, -angle).y);
    const width = Math.max(...ys) - Math.min(...ys);
    // The margin stops rounding errors from choosing between equal directions.
    if (width < best.width - 1e-6) best = { width, angle };
  }
  return best.angle;
}

// How far the polygon reaches east and west between two heights.
export function extentBetween(corners, bottom, top) {
  const xs = [];
  for (const { from, to } of edgesOf(corners)) {
    if (from.y >= bottom && from.y <= top) xs.push(from.x);
    for (const y of [bottom, top]) {
      if (from.y > y !== to.y > y) {
        xs.push(from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x));
      }
    }
  }
  return { start: Math.min(...xs), end: Math.max(...xs) };
}
