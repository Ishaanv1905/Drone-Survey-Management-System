import { DRONE_STATUSES } from "@drone-survey/shared";
import { BatteryCharging, Drone, Plus, PlugZap } from "lucide-react";
import { useState } from "react";
import { Page } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Details } from "../../components/ui/Details";
import { ConfirmDialog } from "../../components/ui/Dialog";
import { SelectField } from "../../components/ui/Field";
import { BatteryMeter } from "../../components/ui/Meter";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pagination } from "../../components/ui/Pagination";
import { EmptyState, QueryState } from "../../components/ui/QueryState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatNumber, formatPosition, formatTime, humanize } from "../../lib/format";
import { useDrones, useSetDroneStatus } from "../../lib/queries";
import { AddDroneDialog } from "./AddDroneDialog";

export default function FleetPage() {
  const [filters, setFilters] = useState({ page: 1, limit: 12, status: "" });
  const [isAdding, setIsAdding] = useState(false);
  const query = useDrones(filters);

  return (
    <Page>
      <PageHeader title="Fleet" description="Battery, position and status of every drone.">
        <Button variant="primary" icon={Plus} onClick={() => setIsAdding(true)}>
          Add drone
        </Button>
      </PageHeader>

      <div className="mb-4 w-48">
        <SelectField
          label="Status"
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
        >
          <option value="">All</option>
          {DRONE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {humanize(status)}
            </option>
          ))}
        </SelectField>
      </div>

      <QueryState query={query} label="Loading fleet">
        {({ drones, pagination }) =>
          drones.length === 0 ? (
            <Card>
              <EmptyState
                icon={Drone}
                title={filters.status ? "No drones with this status" : "The fleet is empty"}
              >
                {!filters.status && "Add a drone to start planning missions."}
              </EmptyState>
            </Card>
          ) : (
            <>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {drones.map((drone) => (
                  <li key={drone.id}>
                    <DroneCard drone={drone} />
                  </li>
                ))}
              </ul>
              <Pagination
                pagination={pagination}
                onChange={(page) => setFilters({ ...filters, page })}
              />
            </>
          )
        }
      </QueryState>

      {isAdding && <AddDroneDialog onClose={() => setIsAdding(false)} />}
    </Page>
  );
}

function DroneCard({ drone }) {
  const [request, setRequest] = useState(null);
  const setStatus = useSetDroneStatus();

  const isCharging = drone.status === "CHARGING";
  const isFull = drone.status === "AVAILABLE" && drone.batteryPercent >= 100;
  const next = isCharging ? "AVAILABLE" : "CHARGING";
  const change = () => setStatus.mutate({ id: drone.id, status: next });

  const handleClick = () => {
    if (drone.status !== "IN_MISSION") return change();
    setRequest({
      title: "Take this drone off its mission?",
      body: `${drone.name} is assigned to a mission. Sending it to charge aborts that mission.`,
      action: "Abort and charge",
      onConfirm: change,
    });
  };

  return (
    <Card title={drone.name} action={<StatusBadge status={drone.status} />}>
      <div className="space-y-4 p-4">
        <BatteryMeter value={drone.batteryPercent} />
        <Details
          items={[
            ["Position", formatPosition(drone)],
            ["Signal", drone.signalStrength == null ? "–" : `${drone.signalStrength}%`],
            ["Altitude", `${formatNumber(drone.altitude ?? 0, 1)} m`],
            ["Last contact", formatTime(drone.lastHeartbeat)],
          ]}
        />
        <Button
          icon={isCharging ? PlugZap : BatteryCharging}
          busy={setStatus.isPending}
          disabled={isFull || setStatus.isPending}
          onClick={handleClick}
          className="w-full"
        >
          {isCharging ? "Stop charging" : isFull ? "Fully charged" : "Send to charge"}
        </Button>
      </div>
      <ConfirmDialog request={request} onClose={() => setRequest(null)} />
    </Card>
  );
}
