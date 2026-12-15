// Resets the database to a known demo state: an empty mission history and a small drone fleet.
// Run with: npm run db:seed
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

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
  // Children before parents: foreign keys are ON DELETE RESTRICT.
  await prisma.$transaction([
    prisma.missionLog.deleteMany(),
    prisma.surveyReport.deleteMany(),
    prisma.waypoint.deleteMany(),
    prisma.mission.deleteMany(),
    prisma.drone.deleteMany(),
  ]);

  await prisma.drone.createMany({
    data: DRONES.map((drone) => ({ ...drone, altitude: 0, speed: 0, signalStrength: 100 })),
  });

  console.log(`Seeded ${DRONES.length} drones.`);
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
