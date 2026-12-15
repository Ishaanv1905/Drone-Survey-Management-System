import { MISSION_STATUSES } from "@drone-survey/shared";
import { Plus, Route } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Page } from "../../components/layout/AppShell";
import { ButtonLink } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { SelectField } from "../../components/ui/Field";
import { Meter } from "../../components/ui/Meter";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pagination } from "../../components/ui/Pagination";
import { EmptyState, QueryState } from "../../components/ui/QueryState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatDateTime, humanize } from "../../lib/format";
import { useMissions } from "../../lib/queries";
import { MissionActions } from "./MissionActions";

export default function MissionsPage() {
  const [filters, setFilters] = useState({ page: 1, limit: 10, status: "" });
  const query = useMissions(filters);

  return (
    <Page>
      <PageHeader title="Missions" description="Progress updates live while drones are flying.">
        <ButtonLink to="/missions/new" variant="primary" icon={Plus}>
          Plan mission
        </ButtonLink>
      </PageHeader>

      <div className="mb-4 w-48">
        <SelectField
          label="Status"
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
        >
          <option value="">All</option>
          {MISSION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {humanize(status)}
            </option>
          ))}
        </SelectField>
      </div>

      <Card>
        <QueryState query={query} label="Loading missions">
          {({ missions, pagination }) =>
            missions.length === 0 ? (
              <EmptyState
                icon={Route}
                title={filters.status ? "No missions with this status" : "No missions yet"}
              >
                {!filters.status && "Plan the first one to see a drone fly it."}
              </EmptyState>
            ) : (
              <>
                <MissionTable missions={missions} />
                <Pagination
                  pagination={pagination}
                  onChange={(page) => setFilters({ ...filters, page })}
                />
              </>
            )
          }
        </QueryState>
      </Card>
    </Page>
  );
}

function MissionTable({ missions }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="px-4 py-2.5 font-medium">Mission</th>
            <th className="px-4 py-2.5 font-medium">Drone</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="w-48 px-4 py-2.5 font-medium">Progress</th>
            <th className="px-4 py-2.5 font-medium">Planned</th>
            <th className="px-4 py-2.5">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {missions.map((mission) => (
            <tr key={mission.id} className="h-16 hover:bg-canvas/60">
              <td className="px-4 py-2">
                <Link
                  to={`/missions/${mission.id}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {mission.name}
                </Link>
                <p className="text-xs text-muted">{humanize(mission.areaType)}</p>
              </td>
              <td className="px-4 py-2 whitespace-nowrap">{mission.drone.name}</td>
              <td className="px-4 py-2">
                <StatusBadge status={mission.status} />
              </td>
              <td className="px-4 py-2">
                <Meter label="Progress" value={mission.progressPercent} />
              </td>
              <td className="px-4 py-2 whitespace-nowrap text-muted">
                {formatDateTime(mission.createdAt)}
              </td>
              <td className="px-4 py-2">
                <MissionActions mission={mission} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
