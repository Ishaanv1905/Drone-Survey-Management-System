import { ACTIVE_MISSION_STATUSES } from "@drone-survey/shared";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { Page } from "../../components/layout/AppShell";
import { BaseMap, FitTo } from "../../components/map/BaseMap";
import { DroneMarker } from "../../components/map/DroneMarker";
import { FlightTrail } from "../../components/map/FlightTrail";
import { SurveyRoute } from "../../components/map/SurveyRoute";
import { Card } from "../../components/ui/Card";
import { Details } from "../../components/ui/Details";
import { BatteryMeter, Meter } from "../../components/ui/Meter";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorState, QueryState } from "../../components/ui/QueryState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import {
  formatArea,
  formatDateTime,
  formatDistance,
  formatDuration,
  formatNumber,
  humanize,
} from "../../lib/format";
import { useMission } from "../../lib/queries";
import { useTelemetry } from "../../lib/telemetry";
import { FlightRecorder } from "./FlightRecorder";
import { MissionActions } from "./MissionActions";
import { MissionTimeline } from "./MissionTimeline";

export default function MissionDetailPage() {
  const { id } = useParams();
  const query = useMission(Number(id));

  return (
    <Page>
      <QueryState query={query} label="Loading mission">
        {(mission) => <MissionDetail key={mission.id} mission={mission} />}
      </QueryState>
    </Page>
  );
}

function MissionDetail({ mission }) {
  const { drone, report } = mission;
  const isActive = ACTIVE_MISSION_STATUSES.includes(mission.status);
  const telemetry = useTelemetry(mission.id, isActive);
  // The moment picked in the flight recorder, or null to follow the drone.
  const [moment, setMoment] = useState(null);

  const samples = telemetry.data ?? [];
  const replayed = moment === null ? undefined : samples[moment];
  const isOnMap = isActive || replayed !== undefined;

  return (
    <>
      <PageHeader title={mission.name} description={`Planned ${formatDateTime(mission.createdAt)}`}>
        <StatusBadge status={mission.status} />
        <MissionActions mission={mission} />
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="h-[28rem]">
              <MissionMap
                mission={mission}
                telemetry={samples}
                drone={isOnMap && { ...drone, ...replayed, status: "IN_MISSION" }}
              />
            </div>
            <MapLegend hasFlown={samples.length > 0} />
          </Card>
          {mission.status !== "PLANNED" &&
            (telemetry.isError ? (
              <Card title="Flight recorder">
                <ErrorState error={telemetry.error} onRetry={telemetry.refetch} />
              </Card>
            ) : (
              telemetry.data && (
                <FlightRecorder
                  telemetry={samples}
                  plannedSeconds={isActive ? mission.plannedSeconds : null}
                  moment={moment}
                  onMoment={setMoment}
                  isFlying={isActive}
                />
              )
            ))}
          {report && (
            <Card title="Survey report">
              <Details
                className="grid-cols-3 p-4"
                items={[
                  ["Flight time", formatDuration(report.durationSeconds)],
                  ["Distance flown", formatDistance(report.distanceMeters)],
                  [
                    "Battery used",
                    report.batteryUsedPercent == null ? "–" : `${report.batteryUsedPercent}%`,
                  ],
                  ["Area photographed", formatArea(report.areaCovered)],
                  ["Photos", formatNumber(report.photoCount)],
                  [
                    "Detail",
                    report.groundSampleCm == null
                      ? "–"
                      : `${formatNumber(report.groundSampleCm, 1)} cm/px`,
                  ],
                ]}
              />
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Progress">
            <div className="space-y-4 p-4">
              <Meter label="Progress" value={mission.progressPercent} />
              <Details
                items={[
                  ["Planned flight time", formatDuration(mission.plannedSeconds)],
                  ["Flown", formatDuration(mission.flightSeconds)],
                  ["Started", formatDateTime(mission.startTime)],
                  ["Ended", formatDateTime(mission.endTime)],
                ]}
              />
              {isActive && (
                <p className="text-xs text-muted">The simulation runs faster than real time.</p>
              )}
            </div>
          </Card>
          <Card title={drone.name} action={<StatusBadge status={drone.status} />}>
            <div className="space-y-4 p-4">
              <BatteryMeter value={drone.batteryPercent} />
              {isActive && (
                <Details
                  items={[
                    ["Altitude", `${formatNumber(drone.altitude, 1)} m`],
                    ["Speed", `${formatNumber(drone.speed, 1)} m/s`],
                    ["Signal", `${formatNumber(drone.signalStrength)}%`],
                  ]}
                />
              )}
            </div>
          </Card>
          <Card title="Flight plan">
            <Details
              className="grid-cols-2 p-4"
              items={[
                ["Pattern", humanize(mission.areaType)],
                ["Altitude", `${mission.altitude} m`],
                ["Overlap", `${mission.overlapPercent}%`],
                ["Waypoints", mission.waypoints.length],
              ]}
            />
          </Card>
          <Card title="Timeline">
            <MissionTimeline missionId={mission.id} />
          </Card>
        </div>
      </div>
    </>
  );
}

function MissionMap({ mission, telemetry, drone }) {
  const everything = [...mission.waypoints, ...(mission.boundary ?? [])];
  if (mission.homeLatitude != null) {
    everything.push({ latitude: mission.homeLatitude, longitude: mission.homeLongitude });
  }
  return (
    <BaseMap>
      <SurveyRoute boundary={mission.boundary} waypoints={mission.waypoints} />
      <FlightTrail telemetry={telemetry} />
      {drone && <DroneMarker drone={drone} />}
      <FitTo
        positions={everything.map(({ latitude, longitude }) => [latitude, longitude])}
        fitKey={mission.id}
      />
    </BaseMap>
  );
}

function MapLegend({ hasFlown }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-muted">
      <LegendItem color="bg-accent">Planned route</LegendItem>
      {hasFlown && <LegendItem color="bg-blue-700">Flown path</LegendItem>}
    </ul>
  );
}

function LegendItem({ color, children }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`h-0.5 w-5 rounded-full ${color}`} aria-hidden />
      {children}
    </li>
  );
}
