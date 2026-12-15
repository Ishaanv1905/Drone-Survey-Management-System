import {
  ACTIVE_MISSION_STATUSES,
  createFlightProfile,
  distanceBetween,
  signalAt,
  stateAt,
} from "@drone-survey/shared";
import { ConflictError, NotFoundError } from "../lib/errors.js";
import { createReport } from "./report.js";

const DEFAULT_TIMINGS = {
  tickMs: 1000,
  retryMs: 1000,
  stuckAfterMs: 30_000,
  stuckCheckMs: 2000,
};

// The statuses of a flight that goes well, in order, and their log messages.
const PHASES = [...ACTIVE_MISSION_STATUSES, "COMPLETED"];
const MESSAGES = {
  ARMED: "Pre-flight checks passed, motors armed",
  TAKEOFF: "Took off, heading for the survey area",
  IN_PROGRESS: "Survey started",
  RETURNING: "Survey finished, returning home",
  COMPLETED: "Landed safely at home",
};

// Flies missions in simulated time. The flight itself is worked out in advance
// (see createFlightProfile), so all the runner does is move a clock forward and
// save where the drone is at that moment. Each step saves its result and only
// then sets the timer for the next one, so the steps of a mission never
// overlap, however slow the database is.
export class MissionRunner {
  #prisma;
  #lifecycle;
  #logger;
  #timings;
  #secondsPerTick;
  #runs = new Map(); // missionId -> state of that flight
  #watchdog;
  #watchdogBusy = false;

  constructor({ prisma, lifecycle, logger, simSpeed, timings = {} }) {
    this.#prisma = prisma;
    this.#lifecycle = lifecycle;
    this.#logger = logger;
    this.#timings = { ...DEFAULT_TIMINGS, ...timings };
    this.#secondsPerTick = (this.#timings.tickMs / 1000) * simSpeed;
    this.#watchdog = setInterval(() => this.#failStuckRuns(), this.#timings.stuckCheckMs);
    this.#watchdog.unref();
  }

  // Launches a PLANNED mission. Throws ConflictError from any other status.
  async start(missionId) {
    const run = await this.#load(missionId);
    const { mission } = await this.#lifecycle.transition(missionId, "ARMED", {
      message: MESSAGES.ARMED,
      missionData: { startTime: new Date() },
      droneData: telemetryAt(run, 0),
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
      include: { waypoints: { orderBy: { sequence: "asc" } } },
    });
    if (!mission) throw new NotFoundError("Mission not found");

    return {
      missionId,
      mission,
      // Missions that ended before flights were modelled have no home. They
      // never get past the status check, so they need no profile either.
      profile: mission.homeLatitude == null ? null : profileOf(mission),
      status: mission.status,
      flightSeconds: mission.flightSeconds,
      lastActivityAt: Date.now(),
      timer: null,
      currentStep: null,
      stopped: false,
    };
  }

  #track(run, status) {
    run.status = status;
    run.lastActivityAt = Date.now();
    this.#runs.set(run.missionId, run);
    this.#scheduleStep(run, this.#timings.tickMs);
  }

  #scheduleStep(run, delayMs) {
    if (run.stopped) return;
    run.timer = setTimeout(() => {
      run.currentStep = this.#runStep(run);
    }, delayMs);
  }

  async #runStep(run) {
    try {
      await this.#advance(run);
      run.lastActivityAt = Date.now();
      if (run.status === "COMPLETED") return this.stop(run.missionId);
      this.#scheduleStep(run, this.#timings.tickMs);
    } catch (err) {
      if (run.stopped) return;
      // The mission was ended by someone else just as this step began.
      if (err instanceof ConflictError) return this.stop(run.missionId);

      // Probably temporary, e.g. the database restarting. Each step is a single
      // transaction, so it is safe to repeat. The watchdog decides when to give up.
      this.#logger.warn({ err, missionId: run.missionId }, "Mission step failed, retrying");
      this.#scheduleStep(run, this.#timings.retryMs);
    }
  }

  // Moves the clock of one flight forward by a tick.
  async #advance(run) {
    const flightSeconds = Math.min(
      run.flightSeconds + this.#secondsPerTick,
      run.profile.durationSeconds,
    );
    const state = stateAt(run.profile, flightSeconds);
    const missionData = { flightSeconds, progressPercent: state.progressPercent };
    const droneData = telemetryAt(run, flightSeconds);

    let { status } = run;
    if (state.phase === status) {
      await this.#lifecycle.recordTelemetry(run.missionId, status, { missionData, droneData });
    } else {
      // One phase per tick, so that none is skipped however fast time runs.
      status = PHASES[PHASES.indexOf(status) + 1];
      await this.#enter(run, status, { missionData, droneData });
    }

    // Only move on once the tick is saved, so a retry repeats the same one.
    run.status = status;
    run.flightSeconds = flightSeconds;
  }

  #enter(run, status, { missionData, droneData }) {
    const change = { message: MESSAGES[status], missionData, droneData };
    if (status === "COMPLETED") {
      change.missionData = { ...missionData, endTime: new Date() };
      change.droneData = { ...droneData, status: "AVAILABLE" };
      change.report = createReport(run.mission, run.profile);
    }
    return this.#lifecycle.transition(run.missionId, status, change);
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

const profileOf = (mission) =>
  createFlightProfile({
    home: { latitude: mission.homeLatitude, longitude: mission.homeLongitude },
    waypoints: mission.waypoints,
    altitude: mission.altitude,
    overlapPercent: mission.overlapPercent,
  });

// What the drone reports after `seconds` of flight.
function telemetryAt({ profile, mission }, seconds) {
  if (!profile) return {};
  const state = stateAt(profile, seconds);
  return {
    latitude: state.latitude,
    longitude: state.longitude,
    altitude: Number(state.altitude.toFixed(1)),
    speed: Number(state.speed.toFixed(1)),
    batteryPercent: Math.round(mission.startBattery - state.batteryUsed),
    signalStrength: signalAt(distanceBetween(profile.home, state)),
    lastHeartbeat: new Date(),
  };
}
