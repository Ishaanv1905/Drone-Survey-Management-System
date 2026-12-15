import {
  distanceBetween,
  signalAt,
  stateAt,
  TELEMETRY_INTERVAL_SECONDS as INTERVAL,
} from "@drone-survey/shared";

// What the drone measures after `seconds` of flight.
export function readingAt({ profile, startBattery }, seconds) {
  const state = stateAt(profile, seconds);
  return {
    // Seven decimals is about a centimetre.
    latitude: Number(state.latitude.toFixed(7)),
    longitude: Number(state.longitude.toFixed(7)),
    altitude: Number(state.altitude.toFixed(1)),
    speed: Number(state.speed.toFixed(1)),
    batteryPercent: Math.round(startBattery - state.batteryUsed),
    signalStrength: signalAt(distanceBetween(profile.home, state)),
  };
}

// The telemetry recorded after `from` and up to `to` seconds of flight. The
// interval is in flight time, so a recording has the same detail however fast
// the simulation runs.
export function samplesBetween(flight, from, to) {
  const samples = [];
  const record = (second) => samples.push({ second, ...readingAt(flight, second) });

  for (let s = (Math.floor(from / INTERVAL) + 1) * INTERVAL; s <= to; s += INTERVAL) record(s);

  // A flight rarely lasts a round number of seconds, so add the landing.
  const { durationSeconds } = flight.profile;
  if (from < durationSeconds && to >= durationSeconds && durationSeconds % INTERVAL !== 0) {
    record(Math.ceil(durationSeconds));
  }
  return samples;
}
