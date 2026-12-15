import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { paginationMeta, toSkipTake } from "../../lib/pagination.js";

export function createDronesService({ prisma, realtime, missionsService }) {
  return {
    async list({ page, limit, status }) {
      const where = { status };
      const [drones, total] = await Promise.all([
        prisma.drone.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          ...toSkipTake({ page, limit }),
        }),
        prisma.drone.count({ where }),
      ]);
      return { drones, pagination: paginationMeta({ page, limit }, total) };
    },

    async create(data) {
      const drone = await prisma.drone.create({
        data: { ...data, signalStrength: data.signalStrength ?? 100, status: "AVAILABLE" },
      });
      realtime.droneCreated(drone);
      return drone;
    },

    // Operator control: make a drone available or send it to charge. A drone
    // that is on a mission is taken off it first.
    async setStatus(droneId, status) {
      const drone = await prisma.drone.findUnique({ where: { id: droneId } });
      if (!drone) throw new NotFoundError("Drone not found");

      const released = await missionsService.abortForDrone(droneId, status);
      if (released) return released;

      // Skip the write if a mission reserved the drone a moment ago.
      const { count } = await prisma.drone.updateMany({
        where: { id: droneId, status: { not: "IN_MISSION" } },
        data: { status },
      });
      if (count === 0) {
        throw new ConflictError("Drone was just assigned to a mission. Please try again.");
      }

      const updated = await prisma.drone.findUnique({ where: { id: droneId } });
      realtime.droneUpdated(updated);
      return updated;
    },
  };
}
