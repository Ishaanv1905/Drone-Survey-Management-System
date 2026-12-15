const METRES_PER_DEGREE = 111_320;

// Maps GPS positions to flat metres east (x) and north (y) of `origin`, and
// back. Ignoring the curve of the Earth is fine for an area a few km across.
export function createProjection(origin) {
  const metresPerDegreeEast = METRES_PER_DEGREE * Math.cos((origin.latitude * Math.PI) / 180);

  return {
    toMetres: ({ latitude, longitude }) => ({
      x: (longitude - origin.longitude) * metresPerDegreeEast,
      y: (latitude - origin.latitude) * METRES_PER_DEGREE,
    }),
    toPosition: ({ x, y }) => ({
      latitude: origin.latitude + y / METRES_PER_DEGREE,
      longitude: origin.longitude + x / metresPerDegreeEast,
    }),
  };
}

// Straight-line distance over the ground between two GPS positions, in metres.
export function distanceBetween(from, to) {
  const { x, y } = createProjection(from).toMetres(to);
  return Math.hypot(x, y);
}
