import {
  createFlightProfile,
  createProjection,
  photoFootprint,
  planSurvey,
  preflightChecks,
  stateAt,
  SurveyError,
} from "@drone-survey/shared";
import { useEffect, useMemo, useState } from "react";

// The demo is drawn in metres. The planner works with GPS positions, so the
// drawing has to stand for some place on Earth.
export const LAND = { width: 1600, height: 600 };
const projection = createProjection({ latitude: 12.9716, longitude: 77.5946 });
// In a drawing y points down, but north is up.
const toPosition = ({ x, y }) => projection.toPosition({ x, y: -y });
const toPoint = (position) => {
  const { x, y } = projection.toMetres(position);
  return { x, y: -y };
};

const BATTERY_PERCENT = 100;

// Plans and flies a survey of `corners` with the code that the app itself uses.
export function planDemo({ corners, home, areaType, altitude, overlapPercent }) {
  const boundary = corners.map(toPosition);
  let plan;
  try {
    plan = planSurvey({ boundary, areaType, altitude, overlapPercent });
  } catch (err) {
    if (err instanceof SurveyError) return { error: err.message };
    throw err;
  }

  const { waypoints, stats } = plan;
  const profile = createFlightProfile({
    home: toPosition(home),
    waypoints,
    altitude,
    overlapPercent,
  });

  let startsAt = 0;
  const survey = [];
  for (const leg of profile.legs) {
    if (leg.phase === "IN_PROGRESS") {
      survey.push({
        from: toPoint(leg.from),
        to: toPoint(leg.to),
        startsAt,
        seconds: leg.seconds,
        // The drone takes photos on the lanes, not on the turns between them.
        isLane: areaType === "PERIMETER" || survey.length % 2 === 0,
      });
    }
    startsAt += leg.seconds;
  }

  return {
    stats,
    profile,
    survey,
    route: waypoints.map(toPoint),
    photo: photoFootprint(altitude),
    checks: preflightChecks(profile, BATTERY_PERCENT),
  };
}

// The drone at `seconds` into the flight, placed in the drawing.
export function droneAt(profile, seconds) {
  const state = stateAt(profile, seconds);
  return {
    ...state,
    ...toPoint(state),
    batteryPercent: Math.round(BATTERY_PERCENT - state.batteryUsed),
  };
}

const prefersStillness = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// A clock that runs from 0 to 1 once and then stops. `seconds` is how long the
// whole run takes. It starts partway, so that there is something to see at once.
export function usePlayback(seconds) {
  const [progress, setProgress] = useState(0.34);
  const [isStarted, setIsStarted] = useState(() => !prefersStillness());
  const isPlaying = isStarted && progress < 1;

  useEffect(() => {
    if (!isPlaying) return;
    let previous = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const passed = Math.max(0, now - previous) / 1000;
      previous = now;
      setProgress((value) => Math.min(1, value + passed / seconds));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, seconds]);

  return {
    progress,
    isPlaying,
    toggle() {
      if (progress >= 1) setProgress(0);
      setIsStarted(!isPlaying);
    },
    seek(value) {
      setIsStarted(false);
      setProgress(value);
    },
  };
}

// Everything the demo shows: the plan of the current outline and settings.
export function useDemoPlan({ corners, home, areaType, altitude, overlapPercent }) {
  return useMemo(
    () => planDemo({ corners, home, areaType, altitude, overlapPercent }),
    [corners, home, areaType, altitude, overlapPercent],
  );
}
