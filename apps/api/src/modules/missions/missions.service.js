import {
  createFlightProfile,
  homeOf,
  OPEN_MISSION_STATUSES,
  planSurvey,
  preflightChecks,
  SurveyError,
} from "@drone-survey/shared";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { paginationMeta, toSkipTake } from "../../lib/pagination.js";

// The same planner as the dashboard's preview, run again here because the
// server cannot trust a route worked out in the browser.
function planOrThrow(mission) {
  try {
    return planSurvey(mission);
  } catch (err) {
    if (!(err instanceof SurveyError)) throw err;
    throw new ValidationError(err.message, [{ field: "boundary", message: err.message }]);
  }
}

// Works out the flight from where the drone is parked, and refuses it if the
// drone would not make it back.
function prepareFlight(drone, waypoints, { altitude, overlapPercent }) {
  const home = homeOf(drone, waypoints);
  const profile = createFlightProfile({ home, waypoints, altitude, overlapPercent });
  const problem = preflightChecks(profile, drone.batteryPercent).find(({ ok }) => !ok);
  if (problem) throw new ConflictError(problem.message);

  return {
    homeLatitude: home.latitude,
    homeLongitude: home.longitude,
    startBattery: drone.batteryPercent,
    plannedSeconds: Math.round(profile.durationSeconds),
  };
}

export function createMissionsService({ prisma, realtime, lifecycle, runner }) {
  async function findOrThrow(missionId, include) {
    const mission = await prisma.mission.findUnique({ where: { id: missionId }, include });
    if (!mission) throw new NotFoundError("Mission not found");
    return mission;
  }

  async function endEarly(missionId, message, droneStatus = "AVAILABLE") {
    const result = await lifecycle.transition(missionId, "ABORTED", {
      message,
      missionData: { endTime: new Date() },
      droneData: { status: droneStatus, speed: 0, altitude: 0 },
    });
    runner.stop(missionId);
    return result;
  }

  return {
    async list({ page, limit, status }) {
      const where = { status: status && { in: status } };
      const [missions, total] = await Promise.all([
        prisma.mission.findMany({
          where,
          include: { drone: true, report: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          ...toSkipTake({ page, limit }),
        }),
        prisma.mission.count({ where }),
      ]);
      return { missions, pagination: paginationMeta({ page, limit }, total) };
    },

    get(missionId) {
      return findOrThrow(missionId, {
        drone: true,
        waypoints: { orderBy: { sequence: "asc" } },
        report: true,
      });
    },

    async listLogs(missionId) {
      const { logs } = await findOrThrow(missionId, { logs: { orderBy: { id: "asc" } } });
      return logs;
    },

    // Everything the drone recorded on this mission so far, oldest first.
    async listTelemetry(missionId) {
      const { telemetry } = await findOrThrow(missionId, {
        telemetry: { orderBy: { second: "asc" }, omit: { missionId: true } },
      });
      return telemetry;
    },

    // Plans the route, then reserves the drone and saves the mission in one
    // transaction. The reservation only succeeds while the drone is still
    // AVAILABLE, so two requests arriving together can never both get it.
    async create({ droneId, ...fields }) {
      const { waypoints } = planOrThrow(fields);

      const { mission, drone } = await prisma.$transaction(async (tx) => {
        const reserved = await tx.drone.updateMany({
          where: { id: droneId, status: "AVAILABLE" },
          data: { status: "IN_MISSION" },
        });
        const drone = await tx.drone.findUnique({ where: { id: droneId } });
        if (!drone) throw new NotFoundError("Drone not found");
        if (reserved.count === 0) throw new ConflictError("Drone is not available");

        // The drone is reserved now, so its battery and position stay as they are
        // until launch. Throwing here undoes the reservation.
        const flight = prepareFlight(drone, waypoints, fields);

        const mission = await tx.mission.create({
          data: {
            ...fields,
            ...flight,
            droneId,
            status: "PLANNED",
            waypoints: { create: waypoints },
            logs: { create: { toStatus: "PLANNED", message: "Mission planned" } },
          },
          include: { waypoints: { orderBy: { sequence: "asc" } } },
        });
        return { mission, drone };
      });

      realtime.droneUpdated(drone);
      return mission;
    },

    start: (missionId) => runner.start(missionId),

    // Aborts a mission in flight, or cancels one that has not launched yet.
    async abort(missionId) {
      const { status } = await findOrThrow(missionId);
      const { mission } = await endEarly(
        missionId,
        status === "PLANNED"
          ? "Mission cancelled before launch"
          : "Mission aborted by user request",
      );
      return mission;
    },

    // Takes a drone off its mission, if it has one, and leaves it in
    // `droneStatus`. Returns the updated drone, or null if it was not on a mission.
    async abortForDrone(droneId, droneStatus) {
      const mission = await prisma.mission.findFirst({
        where: { droneId, status: { in: OPEN_MISSION_STATUSES } },
      });
      if (!mission) return null;

      const { drone } = await endEarly(
        mission.id,
        `Mission aborted: drone ${droneId} set to ${droneStatus} by operator`,
        droneStatus,
      );
      return drone;
    },
  };
}
