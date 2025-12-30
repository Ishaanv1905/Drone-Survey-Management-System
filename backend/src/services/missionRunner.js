const prisma = require("../prisma/client");
const runningMissions = require("../utils/runningMissions");

// This function is the ONLY place that creates timers
function runMission(io, missionId, droneId, startProgress = 0) {

  // SAFETY: ensure only ONE timer per mission
  if (runningMissions[missionId]) {
    clearInterval(runningMissions[missionId]);
    delete runningMissions[missionId];
  }

  let progress = startProgress;

  const interval = setInterval(async () => {
    progress = Math.min(progress + 1, 100);

    // Update progress in DB
    await prisma.mission.update({
      where: { id: missionId },
      data: { progressPercent: progress },
    });

    // Send live update to frontend
    io.emit("mission_update", {
      missionId,
      progress,
      status: "RUNNING",
    });

    console.log(`Mission ${missionId} progress: ${progress}%`);

    // Mission completed
    if (progress >= 100) {
      clearInterval(interval);
      delete runningMissions[missionId];

      await prisma.mission.update({
        where: { id: missionId },
        data: {
          status: "COMPLETED",
          endTime: new Date(),
          progressPercent: 100,
        },
      });

      await prisma.drone.update({
        where: { id: droneId },
        data: { status: "AVAILABLE" },
      });

      await prisma.surveyReport.create({
        data: {
          missionId,
          durationSeconds: 300,
          distanceMeters: 1200,
          areaCovered: 900,
        },
      });

      io.emit("mission_update", {
        missionId,
        progress: 100,
        status: "COMPLETED",
      });

      console.log(`Mission ${missionId} completed`);
    }
  }, 1000);

  runningMissions[missionId] = interval;
}

module.exports = runMission;
