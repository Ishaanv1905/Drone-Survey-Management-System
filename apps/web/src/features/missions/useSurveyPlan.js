import { createMissionSchema, planSurvey, SurveyError } from "@drone-survey/shared";
import { useDeferredValue, useMemo } from "react";

const planInput = createMissionSchema.pick({
  areaType: true,
  altitude: true,
  overlapPercent: true,
  boundary: true,
});

// Plans the route in the browser while the user draws, with the same code the
// server runs when the mission is saved. Returns { plan } or { error }, or
// neither while the form is not filled in far enough to plan anything.
export function useSurveyPlan(mission) {
  // Lets React draw the corner being dragged first and catch up on the route.
  const deferred = useDeferredValue(mission);

  return useMemo(() => {
    const input = planInput.safeParse(deferred);
    if (!input.success) return {};
    try {
      return { plan: planSurvey(input.data) };
    } catch (err) {
      if (err instanceof SurveyError) return { error: err.message };
      throw err;
    }
  }, [deferred]);
}
