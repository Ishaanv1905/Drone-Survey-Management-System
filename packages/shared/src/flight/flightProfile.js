import { photoSpacing } from "../survey/camera.js";
import { distanceBetween } from "../survey/projection.js";

// How the simulated drone flies. Round numbers typical of a small survey
// quadcopter with about half an hour of battery, not the data of a real model.
export const FLIGHT = {
  armingSeconds: 10,
  climbSpeed: 3, // m/s
  descentSpeed: 2,
  cruiseSpeed: 12, // between home and the area
  maxSurveySpeed: 8,
  secondsPerPhoto: 2, // the camera needs this long between two photos
};

// Battery use in percentage points per minute.
const BATTERY_USE = { idle: 1, climb: 5, cruise: 3.5, survey: 3.2, descent: 2.5 };

// Drones start from where they are parked. If that is unknown, assume the start
// of the route.
export function homeOf(drone, waypoints) {
  const { latitude, longitude } =
    drone.latitude == null || drone.longitude == null ? waypoints[0] : drone;
  return { latitude, longitude };
}

// Works out the whole flight in advance as a list of legs, each at a constant
// speed. `stateAt` can then tell where the drone is at any moment.
export function createFlightProfile({ home, waypoints, altitude, overlapPercent }) {
  // Slower when photos are close together, so that the camera can keep up.
  const surveySpeed = Math.min(
    FLIGHT.maxSurveySpeed,
    photoSpacing(altitude, overlapPercent).alongLane / FLIGHT.secondsPerPhoto,
  );
  const [first, last] = [waypoints[0], waypoints.at(-1)];

  const onGround = (phase, seconds, batteryUse) =>
    leg({ phase, from: home, to: home, seconds, batteryUse });
  const vertical = (phase, fromAltitude, toAltitude, speed, batteryUse) =>
    leg({ phase, from: home, to: home, fromAltitude, toAltitude, speed, batteryUse });
  const level = (phase, from, to, speed, batteryUse) =>
    leg({ phase, from, to, fromAltitude: altitude, toAltitude: altitude, speed, batteryUse });

  const legs = [
    onGround("ARMED", FLIGHT.armingSeconds, BATTERY_USE.idle),
    vertical("TAKEOFF", 0, altitude, FLIGHT.climbSpeed, BATTERY_USE.climb),
    level("TAKEOFF", home, first, FLIGHT.cruiseSpeed, BATTERY_USE.cruise),
    ...waypoints
      .slice(1)
      .map((to, i) => level("IN_PROGRESS", waypoints[i], to, surveySpeed, BATTERY_USE.survey)),
    level("RETURNING", last, home, FLIGHT.cruiseSpeed, BATTERY_USE.cruise),
    vertical("RETURNING", altitude, 0, FLIGHT.descentSpeed, BATTERY_USE.descent),
  ].filter(({ seconds }) => seconds > 0);

  const total = (value) => legs.reduce((sum, item) => sum + value(item), 0);
  return {
    home,
    legs,
    durationSeconds: total(({ seconds }) => seconds),
    surveySeconds: total(({ phase, seconds }) => (phase === "IN_PROGRESS" ? seconds : 0)),
    distanceMeters: total(({ from, to }) => distanceBetween(from, to)),
    batteryUsed: total(batteryUsedOn),
    farthestMeters: Math.max(...waypoints.map((waypoint) => distanceBetween(home, waypoint))),
  };
}

function leg({ fromAltitude = 0, toAltitude = 0, speed = 0, ...rest }) {
  const length = distanceBetween(rest.from, rest.to) + Math.abs(toAltitude - fromAltitude);
  return { fromAltitude, toAltitude, speed, seconds: length / speed, ...rest };
}

const batteryUsedOn = ({ seconds, batteryUse }) => (seconds / 60) * batteryUse;

// The state of the drone after `seconds` of flight. It depends on nothing else,
// so a flight can be continued, repeated or tested from any moment.
export function stateAt(profile, seconds) {
  const { home, legs, durationSeconds, surveySeconds } = profile;
  if (seconds >= durationSeconds) {
    return {
      phase: "COMPLETED",
      ...home,
      altitude: 0,
      speed: 0,
      batteryUsed: profile.batteryUsed,
      progressPercent: 100,
    };
  }

  // Find the leg the drone is on, adding up the legs before it.
  let index = 0;
  let startedAt = 0;
  let batteryUsed = 0;
  let surveyed = 0;
  // Never past the last leg, even if rounding errors make the sum fall short.
  while (index < legs.length - 1 && seconds >= startedAt + legs[index].seconds) {
    const leg = legs[index++];
    startedAt += leg.seconds;
    batteryUsed += batteryUsedOn(leg);
    if (leg.phase === "IN_PROGRESS") surveyed += leg.seconds;
  }

  const current = legs[index];
  const flown = Math.min(1, Math.max(0, (seconds - startedAt) / current.seconds));
  const between = (from, to) => from + (to - from) * flown;
  if (current.phase === "IN_PROGRESS") surveyed += current.seconds * flown;

  return {
    phase: current.phase,
    latitude: between(current.from.latitude, current.to.latitude),
    longitude: between(current.from.longitude, current.to.longitude),
    altitude: between(current.fromAltitude, current.toAltitude),
    speed: current.speed,
    batteryUsed: batteryUsed + batteryUsedOn(current) * flown,
    progressPercent: Math.floor((surveyed / surveySeconds) * 100 + 1e-9),
  };
}
