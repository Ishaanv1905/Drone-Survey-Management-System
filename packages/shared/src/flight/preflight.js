// A drone has to land with at least this much battery.
export const BATTERY_RESERVE = 20;

// How far the radio link reaches.
export const MAX_RANGE_METERS = 5000;

// Signal strength in percent: full next to home, 40% at the edge of the range.
export function signalAt(metersFromHome) {
  return Math.max(0, Math.round(100 - 60 * (metersFromHome / MAX_RANGE_METERS)));
}

const km = (meters) => `${(meters / 1000).toFixed(1)} km`;

// Decides whether a drone can safely fly a profile. Each check comes with a
// message for the user. The mission may only be planned if all of them are ok.
export function preflightChecks(profile, batteryPercent) {
  const used = Math.ceil(profile.batteryUsed);
  const needed = used + BATTERY_RESERVE;

  return [
    // First, because a drone that is far away also needs too much battery.
    {
      id: "range",
      ok: profile.farthestMeters <= MAX_RANGE_METERS,
      message:
        profile.farthestMeters > MAX_RANGE_METERS
          ? `The area is ${km(profile.farthestMeters)} from the drone, beyond its radio range of ${km(MAX_RANGE_METERS)}`
          : `Within radio range: at most ${km(profile.farthestMeters)} from home`,
    },
    {
      id: "battery",
      ok: needed <= batteryPercent,
      message:
        needed > 100
          ? `This flight needs more than a full battery. Draw a smaller area, fly higher or lower the overlap`
          : needed > batteryPercent
            ? `This flight needs ${needed}% battery, including a reserve of ${BATTERY_RESERVE}%, but the drone has ${batteryPercent}%`
            : `Battery is enough: uses ${used}% and lands with ${batteryPercent - used}%`,
    },
  ];
}
