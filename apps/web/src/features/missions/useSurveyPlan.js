import {
  createFlightProfile,
  createMissionSchema,
  homeOf,
  planSurvey,
  preflightChecks,
  SurveyError,
} from "@drone-survey/shared";
import { useDeferredValue, useMemo } from "react";

const planInput = createMissionSchema.pick({
  areaType: true,
  altitude: true,
  overlapPercent: true,
  boundary: true,
});

// Plans the route in the browser while the user draws, with the same code the
// server runs when the mission is saved. Returns `plan`, plus `flight` and
// `checks` once a drone is chosen, or `error` if the area cannot be surveyed.
// Returns nothing while the form is not filled in far enough.
export function useSurveyPlan(mission, drone) {
  // Lets React draw the corner being dragged first and catch up on the route.
  const deferred = useDeferredValue(mission);

  const planned = useMemo(() => {
    const input = planInput.safeParse(deferred);
    if (!input.success) return {};
    try {
      return { input: input.data, plan: planSurvey(input.data) };
    } catch (err) {
      if (err instanceof SurveyError) return { error: err.message };
      throw err;
    }
  }, [deferred]);

  return useMemo(() => {
    const { input, plan, error } = planned;
    if (!plan || !drone) return { plan, error };

    const { waypoints } = plan;
    const flight = createFlightProfile({ ...input, home: homeOf(drone, waypoints), waypoints });
    return { plan, flight, checks: preflightChecks(flight, drone.batteryPercent) };
  }, [planned, drone]);
}
