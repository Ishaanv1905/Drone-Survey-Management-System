import { planSurvey } from "@drone-survey/shared";

// The survey report of a completed mission, worked out from its plan and the
// flight that was flown.
export function createReport(mission, profile) {
  const { areaCovered, photoCount, groundSampleCm } = planSurvey(mission).stats;
  return {
    durationSeconds: Math.round(profile.durationSeconds),
    distanceMeters: Math.round(profile.distanceMeters),
    batteryUsedPercent: Math.round(profile.batteryUsed),
    areaCovered: Math.round(areaCovered),
    photoCount,
    groundSampleCm: Number(groundSampleCm.toFixed(2)),
  };
}
