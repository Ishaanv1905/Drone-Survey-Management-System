import { canTransition } from "@drone-survey/shared";
import { ConflictError, NotFoundError } from "../../lib/errors.js";

// Every change of mission status goes through here, whether an operator or the
// simulator asked for it, so the state machine is enforced in one place.
export function createMissionLifecycle({ prisma, realtime }) {
  // Locks the mission row until the transaction ends. Two changes to the same
  // mission (say, an abort and the next simulation step) then run one after the
  // other, and the second one sees the result of the first.
  async function lockMission(tx, missionId) {
    await tx.$queryRaw`SELECT 1 FROM "Mission" WHERE "id" = ${missionId} FOR UPDATE`;
    const mission = await tx.mission.findUnique({ where: { id: missionId } });
    if (!mission) throw new NotFoundError("Mission not found");
    return mission;
  }

  function saveTelemetry(tx, missionId, samples) {
    return tx.telemetrySample.createMany({
      data: samples.map((sample) => ({ ...sample, missionId })),
    });
  }

  // Only called once a change has been committed, so dashboards never show
  // something that was rolled back.
  function announce({ mission, drone }, { message, telemetry }) {
    // First, because dashboards stop watching once they hear that it has ended.
    if (telemetry.length > 0) realtime.telemetryRecorded(mission.id, telemetry);
    realtime.missionUpdated(mission, message);
    realtime.droneUpdated(drone);
  }

  return {
    // Moves a mission to `toStatus` together with its log entry, its drone, any
    // new telemetry and, on completion, its report. Either all of it is saved or
    // none of it.
    async transition(
      missionId,
      toStatus,
      { message, missionData, droneData, report, telemetry = [] },
    ) {
      const saved = await prisma.$transaction(async (tx) => {
        const current = await lockMission(tx, missionId);
        if (!canTransition(current.status, toStatus)) {
          throw new ConflictError(`Mission is ${current.status} and cannot change to ${toStatus}`);
        }

        const mission = await tx.mission.update({
          where: { id: missionId },
          data: {
            ...missionData,
            status: toStatus,
            logs: { create: { fromStatus: current.status, toStatus, message } },
            report: report && { create: report },
          },
        });
        const drone = await tx.drone.update({ where: { id: current.droneId }, data: droneData });
        await saveTelemetry(tx, missionId, telemetry);
        return { mission, drone };
      });

      announce(saved, { message, telemetry });
      return saved;
    },

    // Saves one telemetry tick. Throws if the mission is no longer in
    // `expectedStatus`, so a late tick cannot overwrite an abort.
    async recordTelemetry(missionId, expectedStatus, { missionData, droneData, telemetry }) {
      const saved = await prisma.$transaction(async (tx) => {
        const current = await lockMission(tx, missionId);
        if (current.status !== expectedStatus) {
          throw new ConflictError(`Mission is ${current.status}, not ${expectedStatus}`);
        }

        const mission = await tx.mission.update({ where: { id: missionId }, data: missionData });
        const drone = await tx.drone.update({ where: { id: current.droneId }, data: droneData });
        await saveTelemetry(tx, missionId, telemetry);
        return { mission, drone };
      });

      announce(saved, { telemetry });
    },
  };
}
