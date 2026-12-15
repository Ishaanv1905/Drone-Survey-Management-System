const FULL_CHARGE_MINUTES = 45;

// Charges every drone that is CHARGING, one percent at a time, and makes it
// AVAILABLE once it is full. The battery level in the database is the only
// state, so charging simply continues after a restart.
export function createChargingStation({ prisma, realtime, logger, simSpeed, percentMs }) {
  const interval = percentMs ?? (FULL_CHARGE_MINUTES * 60_000) / 100 / simSpeed;
  let timer = null;
  let currentStep = null;
  let stopped = false;

  async function addOnePercent() {
    const charged = await prisma.drone.updateManyAndReturn({
      where: { status: "CHARGING", batteryPercent: { lt: 100 } },
      data: { batteryPercent: { increment: 1 } },
    });
    const full = await prisma.drone.updateManyAndReturn({
      where: { status: "CHARGING", batteryPercent: { gte: 100 } },
      data: { status: "AVAILABLE" },
    });

    const stillCharging = charged.filter(({ batteryPercent }) => batteryPercent < 100);
    for (const drone of [...stillCharging, ...full]) realtime.droneUpdated(drone);
  }

  function scheduleNext() {
    if (stopped) return;
    timer = setTimeout(() => {
      currentStep = addOnePercent()
        .catch((err) => logger.warn({ err }, "Could not charge the drones, trying again later"))
        .finally(scheduleNext);
    }, interval);
  }

  return {
    start: scheduleNext,

    // Waits for a step that is already running to finish saving.
    async shutdown() {
      stopped = true;
      clearTimeout(timer);
      await currentStep;
    },
  };
}
