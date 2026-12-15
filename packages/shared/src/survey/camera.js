// A 1-inch, 20-megapixel camera pointing straight down, common on survey drones.
export const CAMERA = {
  sensorWidthMm: 13.2,
  sensorHeightMm: 8.8,
  focalLengthMm: 8.8,
  imageWidthPx: 5472,
};

// What one photo covers on the ground. By similar triangles, the ground is as
// many times larger than the sensor as the altitude is than the focal length.
export function photoFootprint(altitude) {
  const scale = altitude / CAMERA.focalLengthMm;
  return { width: CAMERA.sensorWidthMm * scale, length: CAMERA.sensorHeightMm * scale };
}

// Ground sample distance: the size on the ground of one pixel, in centimetres.
export function groundSampleCm(altitude) {
  return (photoFootprint(altitude).width * 100) / CAMERA.imageWidthPx;
}

// Distances that make neighbouring photos share `overlapPercent` of their area:
// between lanes, and between photos along a lane.
export function photoSpacing(altitude, overlapPercent) {
  const { width, length } = photoFootprint(altitude);
  const newShare = 1 - overlapPercent / 100;
  return { betweenLanes: width * newShare, alongLane: length * newShare };
}
