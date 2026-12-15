const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  // 1️⃣ Delete child tables FIRST (order matters because of relations)
  await prisma.surveyReport.deleteMany();
  await prisma.waypoint.deleteMany();
  await prisma.mission.deleteMany();

  // 2️⃣ Delete drones last
  await prisma.drone.deleteMany();

  // 3️⃣ Re-create base drones
  await prisma.drone.createMany({
    data: [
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
        name: "Drone-Delta",
        status: "AVAILABLE",
        batteryPercent: 98,
        latitude: 14.5716,
        longitude: 98.5946,
      },
      {
        name: "Drone-Gamma",
        status: "AVAILABLE",
        batteryPercent: 98,
        latitude: 98.5946,
        longitude: 12.9721,
      }
    ],
  });

  console.log("Database reset to clean slate 🚀");
}

main()
  .catch((e) => {
    console.error(e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
