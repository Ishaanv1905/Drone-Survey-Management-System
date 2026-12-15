import { MISSION_STATUSES } from "@drone-survey/shared";
import { Link } from "react-router-dom";
import { Page } from "../../components/layout/AppShell";
import { BarList } from "../../components/charts/BarList";
import { ColumnChart } from "../../components/charts/ColumnChart";
import { Card } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState, QueryState } from "../../components/ui/QueryState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import {
  formatArea,
  formatDateTime,
  formatDistance,
  formatDuration,
  formatWeek,
} from "../../lib/format";
import { useAnalytics, useMissions } from "../../lib/queries";

const countMissions = (count) => (count === 1 ? "1 mission" : `${count} missions`);

export default function AnalyticsPage() {
  const analytics = useAnalytics();
  const completed = useMissions({ status: "COMPLETED", limit: 10 });

  return (
    <Page>
      <PageHeader title="Analytics" description="Totals cover every completed mission." />

      <QueryState query={analytics} label="Loading analytics">
        {(summary) => (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="Missions completed" value={summary.completedMissions} />
              <Stat label="Distance flown" value={formatDistance(summary.totalDistanceMeters)} />
              <Stat label="Area photographed" value={formatArea(summary.totalAreaCovered)} />
              <Stat label="Flight time" value={formatDuration(summary.totalDurationSeconds)} />
            </dl>
            {summary.byDrone.length > 0 && (
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <Card title="Area photographed per week">
                  <ColumnChart
                    data={summary.weekly.map(({ weekStart, areaCovered, missions }) => ({
                      label: formatWeek(weekStart),
                      value: areaCovered,
                      detail: countMissions(missions),
                    }))}
                    format={formatArea}
                    labelHeading="Week starting"
                    valueHeading="Area"
                  />
                </Card>
                <Card title="Flight time by drone">
                  <BarList
                    data={summary.byDrone.map(({ id, name, flightSeconds, missions }) => ({
                      id,
                      label: name,
                      value: flightSeconds,
                      detail: countMissions(missions),
                    }))}
                    format={formatDuration}
                  />
                </Card>
              </div>
            )}
            <Card title="Missions by status">
              <ul className="grid grid-cols-2 gap-x-6 gap-y-3 p-4 sm:grid-cols-4">
                {MISSION_STATUSES.map((status) => (
                  <li key={status} className="flex items-center justify-between gap-3">
                    <StatusBadge status={status} />
                    <span className="font-medium tabular-nums">{summary.statusCounts[status]}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}
      </QueryState>

      <Card title="Latest reports" className="mt-6">
        <QueryState query={completed} label="Loading reports">
          {({ missions }) =>
            missions.length === 0 ? (
              <EmptyState title="No completed missions yet" />
            ) : (
              <ReportTable missions={missions} />
            )
          }
        </QueryState>
      </Card>
    </Page>
  );
}

export function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
    </div>
  );
}

function ReportTable({ missions }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="px-4 py-2.5 font-medium">Mission</th>
            <th className="px-4 py-2.5 font-medium">Drone</th>
            <th className="px-4 py-2.5 font-medium">Completed</th>
            <th className="px-4 py-2.5 text-right font-medium">Flight time</th>
            <th className="px-4 py-2.5 text-right font-medium">Distance</th>
            <th className="px-4 py-2.5 text-right font-medium">Area</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {missions.map(({ id, name, drone, endTime, report }) => (
            <tr key={id}>
              <td className="px-4 py-3">
                <Link to={`/missions/${id}`} className="font-medium hover:underline">
                  {name}
                </Link>
              </td>
              <td className="px-4 py-3">{drone.name}</td>
              <td className="px-4 py-3 whitespace-nowrap text-muted">{formatDateTime(endTime)}</td>
              <td className="px-4 py-3 text-right">{formatDuration(report?.durationSeconds)}</td>
              <td className="px-4 py-3 text-right">{formatDistance(report?.distanceMeters)}</td>
              <td className="px-4 py-3 text-right">{formatArea(report?.areaCovered)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
