import { ACTIVE_MISSION_STATUSES } from "@drone-survey/shared";
import { ConflictError, NotFoundError } from "../lib/errors.js";
import { drainBattery, phaseTelemetry, signalStrength, surveyTelemetry } from "./flightModel.js";

const DEFAULT_TIMINGS = {
  armedMs: 2000,
  takeoffMs: 3000,
  progressTickMs: 1000,
  returningMs: 3000,
  retryMs: 1000,
  stuckAfterMs: 30_000,
  stuckCheckMs: 2000,
};

// Placeholder values until reports are calculated from the flown path.
const PLACEHOLDER_REPORT = { durationSeconds: 300, distanceMeters: 1200, areaCovered: 900 };

// Flies missions in simulated time. Each step saves its result and only then
// sets the timer for the next one, so the steps of a mission never overlap,
// however slow the database is.
export class MissionRunner {
  #prisma;
  #lifecycle;
  #logger;
  #timings;
  #runs = new Map(); // missionId -> state of that flight
  #watchdog;
  #watchdogBusy = false;

  constructor({ prisma, lifecycle, logger, timings = {} }) {
    this.#prisma = prisma;
    this.#lifecycle = lifecycle;
    this.#logger = logger;
    this.#timings = { ...DEFAULT_TIMINGS, ...timings };
    this.#watchdog = setInterval(() => this.#failStuckRuns(), this.#timings.stuckCheckMs);
    this.#watchdog.unref();
  }

  // Launches a PLANNED mission. Throws ConflictError from any other status.
  async start(missionId) {
    const run = await this.#load(missionId);
    const { mission } = await this.#lifecycle.transition(missionId, "ARMED", {
      message: "Mission armed",
      missionData: { startTime: new Date() },
      droneData: {
        ...phaseTelemetry("ARMED"),
        signalStrength: signalStrength(missionId, 0),
        lastHeartbeat: new Date(),
      },
    });
    this.#track(run, "ARMED");
    return mission;
  }

  // Picks up missions that were in flight when the server last stopped.
  async resumeInterrupted() {
    const missions = await this.#prisma.mission.findMany({
      where: { status: { in: ACTIVE_MISSION_STATUSES } },
    });

    for (const { id, status, progressPercent } of missions) {
      const run = await this.#load(id);
      await this.#prisma.missionLog.create({
        data: {
          missionId: id,
          fromStatus: status,
          toStatus: status,
          message: `Resumed after server restart at ${progressPercent}%`,
        },
      });
      this.#track(run, status);
      this.#logger.info({ missionId: id, status, progressPercent }, "Resumed mission");
    }
  }

  // Stops simulating a mission. Does not change its status.
  stop(missionId) {
    const run = this.#runs.get(missionId);
    if (!run) return;
    run.stopped = true;
    clearTimeout(run.timer);
    this.#runs.delete(missionId);
  }

  // Stops every flight and waits for steps already running to finish saving.
  async shutdown() {
    clearInterval(this.#watchdog);
    const runs = [...this.#runs.values()];
    for (const run of runs) this.stop(run.missionId);
    await Promise.allSettled(runs.map((run) => run.currentStep));
  }

  async #load(missionId) {
    const mission = await this.#prisma.mission.findUnique({
      where: { id: missionId },
      include: { waypoints: { orderBy: { sequence: "asc" } }, drone: true },
    });
    if (!mission) throw new NotFoundError("Mission not found");

    return {
      missionId,
      waypoints: mission.waypoints,
      cruiseAltitude: mission.altitude,
      progressPercent: mission.progressPercent,
      battery: mission.drone.batteryPercent,
      lastActivityAt: Date.now(),
      timer: null,
      currentStep: null,
      stopped: false,
    };
  }

  #track(run, status) {
    this.#runs.set(run.missionId, run);
    run.lastActivityAt = Date.now();
    this.#scheduleNext(run, status);
  }

  // The flight plan: what happens next from each status, and after how long.
  #scheduleNext(run, status) {
    const { armedMs, takeoffMs, progressTickMs, returningMs } = this.#timings;

    switch (status) {
      case "ARMED":
        return this.#schedule(run, armedMs, () =>
          this.#enter(run, "TAKEOFF", "Mission taking off"),
        );
      case "TAKEOFF":
        return this.#schedule(run, takeoffMs, () =>
          this.#enter(run, "IN_PROGRESS", "Mission in progress"),
        );
      case "IN_PROGRESS":
        return run.progressPercent < 100
          ? this.#schedule(run, progressTickMs, () => this.#survey(run))
          : this.#schedule(run, 0, () =>
              this.#enter(run, "RETURNING", "Mission returning to base"),
            );
      case "RETURNING":
        return this.#schedule(run, returningMs, () => this.#complete(run));
      default:
        return this.stop(run.missionId);
    }
  }

  #schedule(run, delayMs, step) {
    if (run.stopped) return;
    run.timer = setTimeout(() => {
      run.currentStep = this.#runStep(run, step);
    }, delayMs);
  }

  // Runs one step, which returns the status the mission is in afterwards.
  async #runStep(run, step) {
    try {
      const status = await step();
      run.lastActivityAt = Date.now();
      this.#scheduleNext(run, status);
    } catch (err) {
      if (run.stopped) return;
      // The mission was ended by someone else just as this step began.
      if (err instanceof ConflictError) return this.stop(run.missionId);

      // Probably temporary, e.g. the database restarting. Each step is a single
      // transaction, so it is safe to repeat. The watchdog decides when to give up.
      this.#logger.warn({ err, missionId: run.missionId }, "Mission step failed, retrying");
      this.#schedule(run, this.#timings.retryMs, step);
    }
  }

  async #enter(run, status, message) {
    await this.#lifecycle.transition(run.missionId, status, {
      message,
      droneData: {
        ...phaseTelemetry(status, run.cruiseAltitude),
        signalStrength: signalStrength(run.missionId, run.progressPercent),
        lastHeartbeat: new Date(),
      },
    });
    return status;
  }

  async #survey(run) {
    const progressPercent = run.progressPercent + 1;
    const battery = drainBattery(run.battery, 1);

    const stillFlying = await this.#lifecycle.recordProgress(run.missionId, {
      progressPercent,
      droneData: {
        ...surveyTelemetry({ ...run, progressPercent }),
        batteryPercent: Math.round(battery),
        signalStrength: signalStrength(run.missionId, progressPercent),
        lastHeartbeat: new Date(),
      },
    });

    // Only move on once the tick is saved, so a retry repeats the same one.
    run.progressPercent = progressPercent;
    run.battery = battery;
    return stillFlying ? "IN_PROGRESS" : null;
  }

  async #complete(run) {
    await this.#lifecycle.transition(run.missionId, "COMPLETED", {
      message: "Mission completed",
      missionData: { endTime: new Date() },
      droneData: { status: "AVAILABLE", speed: 0, altitude: 0 },
      report: PLACEHOLDER_REPORT,
    });
    return "COMPLETED";
  }

  // Gives up on missions that have made no progress for too long, because a step
  // keeps failing or never finishes.
  async #failStuckRuns() {
    if (this.#watchdogBusy) return;
    this.#watchdogBusy = true;

    for (const run of [...this.#runs.values()]) {
      const idleMs = Date.now() - run.lastActivityAt;
      if (idleMs > this.#timings.stuckAfterMs) {
        await this.#fail(run, `Mission auto-failed: no activity for ${Math.round(idleMs / 1000)}s`);
      }
    }
    this.#watchdogBusy = false;
  }

  async #fail(run, message) {
    try {
      await this.#lifecycle.transition(run.missionId, "FAILED", {
        message,
        missionData: { endTime: new Date() },
        droneData: { status: "AVAILABLE", speed: 0, altitude: 0 },
      });
      this.stop(run.missionId);
    } catch (err) {
      if (err instanceof ConflictError) return this.stop(run.missionId);
      // Still tracked, so the watchdog tries again on its next check.
      this.#logger.error({ err, missionId: run.missionId }, "Could not mark mission as failed");
    }
  }
}
