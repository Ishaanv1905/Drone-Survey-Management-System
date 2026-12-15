const prisma = require("../prisma/client");
const runningMissions = require("../utils/runningMissions");

const PHASE_DURATION_MS = {
  ARMED: 2000,
  TAKEOFF: 3000,
  RETURNING: 3000,
};

const PROGRESS_TICK_MS = 1000;
const STUCK_TIMEOUT_MS = 30000;
const STUCK_CHECK_MS = 2000;
const TERMINAL_STATES = ["COMPLETED", "FAILED", "ABORTED"];
const ACTIVE_STATES = ["ARMED", "TAKEOFF", "IN_PROGRESS", "RETURNING"];
const MISSION_MAX_SPEED_MPS = 16;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function interpolatePoint(points, progressPercent) {
  if (!points || points.length === 0) return null;
  if (points.length === 1) {
    return { lat: points[0].latitude, lng: points[0].longitude };
  }

  const boundedProgress = clamp(progressPercent, 0, 100);
  const totalSegments = points.length - 1;
  const segmentPosition = (boundedProgress / 100) * totalSegments;
  const segmentIndex = Math.min(totalSegments - 1, Math.floor(segmentPosition));
  const t = segmentPosition - segmentIndex;

  const start = points[segmentIndex];
  const end = points[segmentIndex + 1];

  return {
    lat: start.latitude + (end.latitude - start.latitude) * t,
    lng: start.longitude + (end.longitude - start.longitude) * t,
  };
}

function simulateSignalStrength(progress, missionId) {
  const wave = Math.sin((progress / 100) * Math.PI * 4 + missionId);
  const noise = (Math.random() - 0.5) * 6;
  return Math.round(clamp(72 + wave * 12 + noise, 35, 100));
}

function clearMissionRuntime(missionId) {
  const runtime = runningMissions[missionId];
  if (!runtime) return;

  if (runtime.phaseTimeoutId) clearTimeout(runtime.phaseTimeoutId);
  if (runtime.progressIntervalId) clearInterval(runtime.progressIntervalId);
  if (runtime.watchdogIntervalId) clearInterval(runtime.watchdogIntervalId);

  delete runningMissions[missionId];
}

function emitMissionUpdate(io, payload) {
  io.emit("mission_update", payload);
}

async function transitionMission(
  io,
  missionId,
  toStatus,
  message,
  updateData = {}
) {
  const existing = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!existing) throw new Error(`Mission ${missionId} not found`);

  const updated = await prisma.$transaction(async (tx) => {
    const mission = await tx.mission.update({
      where: { id: missionId },
      data: {
        status: toStatus,
        ...updateData,
      },
    });

    await tx.missionLog.create({
      data: {
        missionId,
        fromStatus: existing.status,
        toStatus,
        message,
      },
    });

    return mission;
  });

  emitMissionUpdate(io, {
    missionId,
    status: toStatus,
    progress: updated.progressPercent,
    message,
  });

  return updated;
}

async function completeMission(io, missionId, droneId) {
  clearMissionRuntime(missionId);

  await transitionMission(io, missionId, "COMPLETED", "Mission completed", {
    endTime: new Date(),
    progressPercent: 100,
  });

  await prisma.drone.update({
    where: { id: droneId },
    data: {
      status: "AVAILABLE",
      speed: 0,
      altitude: 0,
    },
  });
  const completedDrone = await prisma.drone.findUnique({ where: { id: droneId } });
  if (completedDrone) {
    io.emit("drone_update", completedDrone);
  }

  await prisma.surveyReport.upsert({
    where: { missionId },
    update: {},
    create: {
      missionId,
      durationSeconds: 300,
      distanceMeters: 1200,
      areaCovered: 900,
    },
  });
}

async function failMission(io, missionId, reason = "Mission failed due to timeout") {
  clearMissionRuntime(missionId);

  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission || TERMINAL_STATES.includes(mission.status)) return;

  await transitionMission(io, missionId, "FAILED", reason, {
    endTime: new Date(),
  });

  await prisma.drone.update({
    where: { id: mission.droneId },
    data: {
      status: "AVAILABLE",
      speed: 0,
      altitude: 0,
    },
  });
  const failedDrone = await prisma.drone.findUnique({ where: { id: mission.droneId } });
  if (failedDrone) {
    io.emit("drone_update", failedDrone);
  }
}

async function abortMission(io, missionId, reason = "Mission aborted by user") {
  clearMissionRuntime(missionId);

  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission || TERMINAL_STATES.includes(mission.status)) return mission;

  const aborted = await transitionMission(io, missionId, "ABORTED", reason, {
    endTime: new Date(),
  });

  const abortedDrone = await prisma.drone.update({
    where: { id: mission.droneId },
    data: {
      status: "AVAILABLE",
      speed: 0,
      altitude: 0,
    },
  });
  io.emit("drone_update", abortedDrone);

  return aborted;
}

function startWatchdog(io, missionId) {
  const runtime = runningMissions[missionId];
  if (!runtime) return;

  runtime.watchdogIntervalId = setInterval(async () => {
    const currentRuntime = runningMissions[missionId];
    if (!currentRuntime) return;

    const inactiveFor = Date.now() - currentRuntime.lastActivityAt;
    if (inactiveFor > STUCK_TIMEOUT_MS) {
      await failMission(
        io,
        missionId,
        `Mission auto-failed: no activity for ${Math.floor(inactiveFor / 1000)}s`
      );
    }
  }, STUCK_CHECK_MS);
}

function runMission(io, missionId, droneId, options = {}) {
  clearMissionRuntime(missionId);

  const runtime = {
    phaseTimeoutId: null,
    progressIntervalId: null,
    watchdogIntervalId: null,
    lastActivityAt: Date.now(),
  };
  runningMissions[missionId] = runtime;

  startWatchdog(io, missionId);

  const startFromStatus = options.startFromStatus || "PLANNED";
  let progress = Number(options.startProgress ?? 0);
  let waypoints = [];
  let missionAltitude = 0;
  let startBattery = 100;
  let droneIdRef = droneId;

  const scheduleReturning = async () => {
    runtime.lastActivityAt = Date.now();
    await prisma.drone.update({
      where: { id: droneIdRef },
      data: {
        speed: Number((MISSION_MAX_SPEED_MPS * 0.45).toFixed(2)),
        altitude: Number((missionAltitude * 0.6).toFixed(2)),
        signalStrength: simulateSignalStrength(progress, missionId),
        lastHeartbeat: new Date(),
      },
    });
    await transitionMission(io, missionId, "RETURNING", "Mission returning to base");
    const returningDrone = await prisma.drone.findUnique({ where: { id: droneIdRef } });
    if (returningDrone) io.emit("drone_update", returningDrone);

    runtime.phaseTimeoutId = setTimeout(async () => {
      await completeMission(io, missionId, droneId);
    }, PHASE_DURATION_MS.RETURNING);
  };

  const startInProgress = async () => {
    runtime.lastActivityAt = Date.now();
    await transitionMission(io, missionId, "IN_PROGRESS", "Mission in progress");

    runtime.progressIntervalId = setInterval(async () => {
      runtime.lastActivityAt = Date.now();
      progress = Math.min(progress + 1, 100);

      const interpolated = interpolatePoint(waypoints, progress);
      const telemetryBattery = Math.round(clamp(startBattery - progress * 0.45, 5, 100));
      const telemetrySignal = simulateSignalStrength(progress, missionId);
      const telemetryAltitude =
        missionAltitude > 0
          ? missionAltitude + Math.sin((progress / 100) * Math.PI * 2) * 1.5
          : 0;
      const telemetrySpeed = MISSION_MAX_SPEED_MPS * (0.75 + Math.random() * 0.25);

      const mission = await prisma.mission.update({
        where: { id: missionId },
        data: { progressPercent: progress },
      });

      const droneUpdateData = {
        batteryPercent: telemetryBattery,
        signalStrength: telemetrySignal,
        altitude: Number(telemetryAltitude.toFixed(2)),
        speed: Number(telemetrySpeed.toFixed(2)),
        lastHeartbeat: new Date(),
      };

      if (interpolated) {
        droneUpdateData.latitude = interpolated.lat;
        droneUpdateData.longitude = interpolated.lng;
      }

      const updatedDrone = await prisma.drone.update({
        where: { id: droneIdRef },
        data: droneUpdateData,
      });

      emitMissionUpdate(io, {
        missionId,
        status: "IN_PROGRESS",
        progress: mission.progressPercent,
      });
      io.emit("drone_update", updatedDrone);

      if (progress >= 100) {
        if (runtime.progressIntervalId) clearInterval(runtime.progressIntervalId);
        runtime.progressIntervalId = null;
        await scheduleReturning();
      }
    }, PROGRESS_TICK_MS);
  };

  const scheduleTakeoff = async () => {
    runtime.lastActivityAt = Date.now();
    await prisma.drone.update({
      where: { id: droneIdRef },
      data: {
        speed: Number((MISSION_MAX_SPEED_MPS * 0.35).toFixed(2)),
        altitude: Number((missionAltitude * 0.4).toFixed(2)),
        signalStrength: simulateSignalStrength(progress, missionId),
        lastHeartbeat: new Date(),
      },
    });
    await transitionMission(io, missionId, "TAKEOFF", "Mission taking off");
    const takeoffDrone = await prisma.drone.findUnique({ where: { id: droneIdRef } });
    if (takeoffDrone) io.emit("drone_update", takeoffDrone);

    runtime.phaseTimeoutId = setTimeout(async () => {
      await startInProgress();
    }, PHASE_DURATION_MS.TAKEOFF);
  };

  const scheduleArmed = async () => {
    runtime.lastActivityAt = Date.now();
    await prisma.drone.update({
      where: { id: droneIdRef },
      data: {
        speed: 0,
        altitude: 0,
        signalStrength: simulateSignalStrength(progress, missionId),
        lastHeartbeat: new Date(),
      },
    });
    await transitionMission(io, missionId, "ARMED", "Mission armed");
    const armedDrone = await prisma.drone.findUnique({ where: { id: droneIdRef } });
    if (armedDrone) io.emit("drone_update", armedDrone);

    runtime.phaseTimeoutId = setTimeout(async () => {
      await scheduleTakeoff();
    }, PHASE_DURATION_MS.ARMED);
  };

  (async () => {
    const mission = await prisma.mission.findUnique({ where: { id: missionId } });
    if (!mission) {
      clearMissionRuntime(missionId);
      return;
    }

    const missionWithPlan = await prisma.mission.findUnique({
      where: { id: missionId },
      include: {
        waypoints: { orderBy: { sequence: "asc" } },
        drone: true,
      },
    });
    if (!missionWithPlan || !missionWithPlan.drone) {
      clearMissionRuntime(missionId);
      return;
    }

    waypoints = missionWithPlan.waypoints || [];
    missionAltitude = missionWithPlan.altitude || 0;
    startBattery = missionWithPlan.drone.batteryPercent || 100;
    droneIdRef = missionWithPlan.droneId;

    if (!mission.startTime) {
      await prisma.mission.update({
        where: { id: missionId },
        data: { startTime: new Date() },
      });
    }

    // Resume a mission interrupted by a server restart at the next step of its lifecycle.
    switch (startFromStatus) {
      case "ARMED":
        await scheduleTakeoff();
        return;
      case "TAKEOFF":
        await startInProgress();
        return;
      case "IN_PROGRESS":
        progress = Math.max(progress, mission.progressPercent);
        await startInProgress();
        return;
      case "RETURNING":
        runtime.phaseTimeoutId = setTimeout(async () => {
          await completeMission(io, missionId, droneIdRef);
        }, PHASE_DURATION_MS.RETURNING);
        return;
      default:
        await scheduleArmed();
    }
  })().catch(async (error) => {
    console.error(`Mission runner error for mission ${missionId}:`, error);
    await failMission(io, missionId, "Mission failed due to internal runner error");
  });
}

function isMissionRunning(missionId) {
  return Boolean(runningMissions[missionId]);
}

module.exports = {
  ACTIVE_STATES,
  isMissionRunning,
  runMission,
  abortMission,
  failMission,
  clearMissionRuntime,
};
