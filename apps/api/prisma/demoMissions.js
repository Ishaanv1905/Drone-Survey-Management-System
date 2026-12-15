import {
  createFlightProfile,
  createProjection,
  homeOf,
  planSurvey,
  preflightChecks,
  stateAt,
} from "@drone-survey/shared";
import { createReport } from "../src/simulation/report.js";
import { samplesBetween } from "../src/simulation/telemetry.js";

const DAY = 24 * 60 * 60 * 1000;
const MISSIONS_PER_DRONE = 8;

// Made-up survey sites: corners in metres east and north of the drone's home.
const SITES = [
  {
    name: "Rooftops",
    corners: [
      [150, 100],
      [650, 160],
      [620, 420],
      [130, 370],
    ],
  },
  {
    name: "Storm drains",
    corners: [
      [-520, 80],
      [-180, 40],
      [-120, 300],
      [-380, 420],
      [-560, 280],
    ],
  },
  {
    name: "Road junction",
    corners: [
      [60, -480],
      [420, -520],
      [520, -260],
      [240, -140],
    ],
  },
  {
    name: "Construction site",
    corners: [
      [-260, -320],
      [-60, -340],
      [-40, -140],
      [-240, -120],
    ],
  },
];

const FLIGHTS = [
  { areaType: "GRID", altitude: 80, overlapPercent: 70 },
  { areaType: "GRID", altitude: 100, overlapPercent: 75 },
  { areaType: "CROSSHATCH", altitude: 110, overlapPercent: 65 },
  { areaType: "PERIMETER", altitude: 50, overlapPercent: 60 },
];

// Past missions for the demo, so that the lists and charts have something to
// show. The sites are invented, but every number follows from the same planner
// and flight model that new missions use. The same input always gives the same
// missions, apart from their dates.
export function createDemoMissions(drones, now = Date.now()) {
  return drones.flatMap((drone, droneIndex) =>
    Array.from({ length: MISSIONS_PER_DRONE - droneIndex }, (_, i) => {
      const site = SITES[(i + droneIndex) % SITES.length];
      const flight = FLIGHTS[(i * 3 + droneIndex) % FLIGHTS.length];
      // Spread over the last 8 weeks, at different times of day.
      const daysAgo = 2 + i * 7 + droneIndex * 1.3;
      const startTime = new Date(now - daysAgo * DAY);
      const isAborted = (i + droneIndex * 2) % 9 === 5;
      return createMission({ drone, site, flight, startTime, isAborted });
    }),
  );
}

// A mission that only needs someone to press Start.
export function createReadyMission(drone) {
  const { mission } = planDemoMission({
    drone,
    site: SITES[0],
    flight: FLIGHTS[0],
    startBattery: drone.batteryPercent,
  });
  return {
    ...mission,
    status: "PLANNED",
    logs: { create: { toStatus: "PLANNED", message: "Mission planned" } },
  };
}

// The part that every mission has, whether it has flown yet or not.
function planDemoMission({ drone, site, flight, startBattery }) {
  const { toPosition } = createProjection(drone);
  const boundary = site.corners.map(([x, y]) => toPosition({ x, y }));
  const { waypoints } = planSurvey({ ...flight, boundary });
  const home = homeOf(drone, waypoints);
  const profile = createFlightProfile({ ...flight, home, waypoints });

  const problem = preflightChecks(profile, startBattery).find(({ ok }) => !ok);
  if (problem) throw new Error(`Demo mission ${site.name} cannot fly: ${problem.message}`);

  return {
    profile,
    mission: {
      name: `${site.name} – ${flight.areaType.toLowerCase()} survey`,
      ...flight,
      boundary,
      droneId: drone.id,
      homeLatitude: home.latitude,
      homeLongitude: home.longitude,
      startBattery,
      plannedSeconds: Math.round(profile.durationSeconds),
      waypoints: { create: waypoints },
    },
  };
}

function createMission({ drone, site, flight, startTime, isAborted }) {
  const startBattery = 100;
  const { mission, profile } = planDemoMission({ drone, site, flight, startBattery });

  // An aborted mission stops halfway.
  const flightSeconds = profile.durationSeconds * (isAborted ? 0.5 : 1);
  const after = (seconds) => new Date(startTime.getTime() + seconds * 1000);
  const endTime = after(flightSeconds);
  const createdAt = after(-15 * 60);

  return {
    ...mission,
    status: isAborted ? "ABORTED" : "COMPLETED",
    flightSeconds,
    progressPercent: stateAt(profile, flightSeconds).progressPercent,
    createdAt,
    startTime,
    endTime,
    telemetry: {
      createMany: { data: samplesBetween({ profile, startBattery }, -1, flightSeconds) },
    },
    report: isAborted
      ? undefined
      : { create: { ...createReport(mission, profile), createdAt: endTime } },
    logs: {
      create: [
        { toStatus: "PLANNED", message: "Mission planned", createdAt },
        {
          fromStatus: "PLANNED",
          toStatus: "ARMED",
          message: "Pre-flight checks passed, motors armed",
          createdAt: startTime,
        },
        isAborted
          ? {
              fromStatus: "IN_PROGRESS",
              toStatus: "ABORTED",
              message: "Mission aborted by user request",
              createdAt: endTime,
            }
          : {
              fromStatus: "RETURNING",
              toStatus: "COMPLETED",
              message: "Landed safely at home",
              createdAt: endTime,
            },
      ],
    },
  };
}
