import { QueryState } from "../../components/ui/QueryState";
import { formatTime } from "../../lib/format";
import { useMissionLogs } from "../../lib/queries";

export function MissionTimeline({ missionId }) {
  return (
    <QueryState query={useMissionLogs(missionId)} label="Loading timeline">
      {(logs) => (
        <ol className="space-y-3 p-4">
          {logs.map((log) => (
            <li key={log.id} className="flex items-baseline justify-between gap-4 text-sm">
              <span>{log.message}</span>
              <time
                dateTime={log.createdAt}
                className="shrink-0 font-mono text-xs text-muted tabular-nums"
              >
                {formatTime(log.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </QueryState>
  );
}
