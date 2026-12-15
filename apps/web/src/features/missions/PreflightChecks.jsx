import { CircleCheck, TriangleAlert } from "lucide-react";

// Whether the chosen drone can fly the plan, checked while the user draws. The
// server makes the same checks again when the mission is saved.
export function PreflightChecks({ checks }) {
  return (
    <section aria-labelledby="preflight">
      <h2 id="preflight" className="text-sm font-medium">
        Pre-flight checks
      </h2>
      <ul className="mt-2 space-y-2 text-sm">
        {checks.map(({ id, ok, message }) => {
          const Icon = ok ? CircleCheck : TriangleAlert;
          return (
            <li key={id} className="flex gap-2">
              <Icon
                className={`mt-0.5 size-4 shrink-0 ${ok ? "text-green-700" : "text-red-700"}`}
                role="img"
                aria-label={ok ? "Passed:" : "Failed:"}
              />
              <span className={ok ? "text-muted" : "text-red-900"}>{message}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
