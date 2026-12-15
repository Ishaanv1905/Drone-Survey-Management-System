import { humanize } from "../../lib/format";

const TONES = {
  // Missions
  PLANNED: "bg-slate-100 text-slate-800 before:bg-slate-500",
  ARMED: "bg-amber-50 text-amber-900 before:bg-amber-500",
  TAKEOFF: "bg-sky-50 text-sky-900 before:bg-sky-500",
  IN_PROGRESS: "bg-blue-50 text-blue-900 before:bg-blue-600",
  RETURNING: "bg-violet-50 text-violet-900 before:bg-violet-500",
  COMPLETED: "bg-green-50 text-green-900 before:bg-green-600",
  FAILED: "bg-red-50 text-red-900 before:bg-red-600",
  ABORTED: "bg-stone-100 text-stone-800 before:bg-stone-500",
  // Drones
  AVAILABLE: "bg-green-50 text-green-900 before:bg-green-600",
  IN_MISSION: "bg-blue-50 text-blue-900 before:bg-blue-600",
  CHARGING: "bg-amber-50 text-amber-900 before:bg-amber-500",
};

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap before:size-1.5 before:rounded-full ${TONES[status]}`}
    >
      {humanize(status)}
    </span>
  );
}
