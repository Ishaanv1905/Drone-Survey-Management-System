// Pure functions that describe how a simulated drone behaves. No database, no
// timers and no sockets, so every rule here can be tested on its own.

const MAX_SPEED_MPS = 16;
const BATTERY_DRAIN_PER_PERCENT = 0.45;
const MIN_BATTERY = 5;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round2 = (value) => Number(value.toFixed(2));

// Position along the route at a given progress, moving in a straight line
// between neighbouring waypoints. Each leg takes an equal share of the progress.
export function positionAt(waypoints, progressPercent) {
  if (waypoints.length === 0) return {};

  const legs = waypoints.length - 1;
  if (legs === 0) return { latitude: waypoints[0].latitude, longitude: waypoints[0].longitude };

  const position = (clamp(progressPercent, 0, 100) / 100) * legs;
  const leg = Math.min(Math.floor(position), legs - 1);
  const t = position - leg;
  const from = waypoints[leg];
  const to = waypoints[leg + 1];

  return {
    latitude: from.latitude + (to.latitude - from.latitude) * t,
    longitude: from.longitude + (to.longitude - from.longitude) * t,
  };
}

// Battery left after flying `percentFlown` percent of the route.
export function drainBattery(battery, percentFlown) {
  return clamp(battery - percentFlown * BATTERY_DRAIN_PER_PERCENT, MIN_BATTERY, 100);
}

export function signalStrength(missionId, progressPercent, random = Math.random) {
  const wave = Math.sin((progressPercent / 100) * Math.PI * 4 + missionId);
  const noise = (random() - 0.5) * 6;
  return Math.round(clamp(72 + wave * 12 + noise, 35, 100));
}

// What the drone reports on entering a phase.
export function phaseTelemetry(status, cruiseAltitude) {
  switch (status) {
    case "TAKEOFF":
      return { speed: round2(MAX_SPEED_MPS * 0.35), altitude: round2(cruiseAltitude * 0.4) };
    case "IN_PROGRESS":
      return { speed: round2(MAX_SPEED_MPS * 0.75), altitude: cruiseAltitude };
    case "RETURNING":
      return { speed: round2(MAX_SPEED_MPS * 0.45), altitude: round2(cruiseAltitude * 0.6) };
    default:
      return { speed: 0, altitude: 0 };
  }
}

// What the drone reports while surveying.
export function surveyTelemetry(
  { waypoints, cruiseAltitude, progressPercent },
  random = Math.random,
) {
  return {
    ...positionAt(waypoints, progressPercent),
    speed: round2(MAX_SPEED_MPS * (0.75 + random() * 0.25)),
    altitude: round2(cruiseAltitude + Math.sin((progressPercent / 100) * Math.PI * 2) * 1.5),
  };
}
