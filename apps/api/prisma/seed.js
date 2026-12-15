// Resets the database to a known demo state: a small drone fleet, the missions it
// flew in the last 8 weeks, and one that is ready to launch.
// Run with: npm run db:seed
import { PrismaClient } from "@prisma/client";
import { createDemoMissions, createReadyMission } from "./demoMissions.js";

const prisma = new PrismaClient();

// The seed deletes everything first, so make sure nobody runs it against a
// shared or hosted database by accident.
function assertSafeToClear() {
  const { hostname } = new URL(process.env.DATABASE_URL);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  if (!isLocal && process.env.SEED_REMOTE !== "yes") {
    throw new Error(
      `DATABASE_URL points to ${hostname}. Seeding deletes all data there. ` +
        "Set SEED_REMOTE=yes if that is really what you want.",
    );
  }
}

// A small fleet parked around Bengaluru (the planner's default map centre).
const DRONES = [
  {
    name: "Drone-Alpha",
    status: "AVAILABLE",
    batteryPercent: 85,
    latitude: 12.9716,
    longitude: 77.5946,
  },
  {
    name: "Drone-Beta",
    status: "AVAILABLE",
    batteryPercent: 42,
    latitude: 12.9721,
    longitude: 77.5951,
  },
  {
    name: "Drone-Gamma",
    status: "AVAILABLE",
    batteryPercent: 98,
    latitude: 12.9352,
    longitude: 77.6245,
  },
  {
    name: "Drone-Delta",
    status: "CHARGING",
    batteryPercent: 23,
    latitude: 13.0358,
    longitude: 77.597,
  },
];

async function main() {
  assertSafeToClear();

  // Children before parents: foreign keys are ON DELETE RESTRICT.
  await prisma.$transaction([
    prisma.telemetrySample.deleteMany(),
    prisma.missionLog.deleteMany(),
    prisma.surveyReport.deleteMany(),
    prisma.waypoint.deleteMany(),
    prisma.mission.deleteMany(),
    prisma.drone.deleteMany(),
  ]);

  const drones = await prisma.drone.createManyAndReturn({
    data: DRONES.map((drone) => ({ ...drone, altitude: 0, speed: 0, signalStrength: 100 })),
  });

  // One at a time and oldest first, so that the newest has the highest id.
  const missions = createDemoMissions(drones).sort((a, b) => a.createdAt - b.createdAt);
  for (const data of missions) await prisma.mission.create({ data });

  // A mission holds its drone from the moment it is planned.
  const gamma = drones.find(({ name }) => name === "Drone-Gamma");
  await prisma.mission.create({ data: createReadyMission(gamma) });
  await prisma.drone.update({ where: { id: gamma.id }, data: { status: "IN_MISSION" } });

  console.log(
    `Seeded ${drones.length} drones, ${missions.length} past missions and 1 ready to launch.`,
  );
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
