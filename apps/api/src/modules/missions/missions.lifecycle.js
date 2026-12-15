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

  return {
    // Moves a mission to `toStatus` together with its log entry, its drone and,
    // on completion, its report. Either all of it is saved or none of it.
    async transition(missionId, toStatus, { message, missionData, droneData, report }) {
      const { mission, drone } = await prisma.$transaction(async (tx) => {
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
        return { mission, drone };
      });

      // Only announce a change once it has been committed.
      realtime.missionUpdated(mission, message);
      realtime.droneUpdated(drone);
      return { mission, drone };
    },

    // Saves one telemetry tick. Returns false if the mission is no longer
    // IN_PROGRESS, so a late tick cannot overwrite an abort.
    async recordProgress(missionId, { progressPercent, droneData }) {
      const saved = await prisma.$transaction(async (tx) => {
        const current = await lockMission(tx, missionId);
        if (current.status !== "IN_PROGRESS") return null;

        const mission = await tx.mission.update({
          where: { id: missionId },
          data: { progressPercent },
        });
        const drone = await tx.drone.update({ where: { id: current.droneId }, data: droneData });
        return { mission, drone };
      });
      if (!saved) return false;

      realtime.missionUpdated(saved.mission);
      realtime.droneUpdated(saved.drone);
      return true;
    },
  };
}
