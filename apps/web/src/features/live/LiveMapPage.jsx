import { ACTIVE_MISSION_STATUSES, OPEN_MISSION_STATUSES } from "@drone-survey/shared";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Polygon } from "react-leaflet";
import { Link } from "react-router-dom";
import { BaseMap, FitTo } from "../../components/map/BaseMap";
import { DroneMarker } from "../../components/map/DroneMarker";
import { FlightTrail } from "../../components/map/FlightTrail";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Details } from "../../components/ui/Details";
import { BatteryMeter, Meter } from "../../components/ui/Meter";
import { ErrorState, Loading } from "../../components/ui/QueryState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatDuration, formatNumber } from "../../lib/format";
import { useDrones, useMissions } from "../../lib/queries";
import { useTelemetry } from "../../lib/telemetry";
import { MissionActions } from "../missions/MissionActions";

const isFlying = ({ status }) => ACTIVE_MISSION_STATUSES.includes(status);
const toLatLng = ({ latitude, longitude }) => [latitude, longitude];

export default function LiveMapPage() {
  const openMissions = useMissions({ status: OPEN_MISSION_STATUSES.join(","), limit: 100 });
  const fleet = useDrones({ limit: 100 });
  // What the map last zoomed to: a mission, or null for everything.
  const [focusedId, setFocusedId] = useState(null);

  const failed = [openMissions, fleet].find(({ isError, data }) => isError && !data);
  const isLoaded = Boolean(openMissions.data && fleet.data);

  // A mission that ended drops out when the list is fetched again, but its
  // status changes a moment sooner.
  const missions = (openMissions.data?.missions ?? []).filter(({ status }) =>
    OPEN_MISSION_STATUSES.includes(status),
  );
  const drones = fleet.data?.drones ?? [];

  return (
    <div className="lg:grid lg:h-dvh lg:grid-cols-[22rem_1fr]">
      <title>Live map · Drone Survey Ops</title>
      <div className="h-[55dvh] lg:order-last lg:h-full">
        <LiveMap missions={missions} drones={drones} focusedId={focusedId} isLoaded={isLoaded} />
      </div>
      <div className="border-r border-line bg-surface lg:overflow-y-auto">
        {failed ? (
          <ErrorState error={failed.error} onRetry={failed.refetch} />
        ) : isLoaded ? (
          <LivePanel
            missions={missions}
            drones={drones}
            focusedId={focusedId}
            onFocus={setFocusedId}
          />
        ) : (
          <Loading label="Loading the live map" />
        )}
      </div>
    </div>
  );
}

function LiveMap({ missions, drones, focusedId, isLoaded }) {
  const focused = missions.find(({ id }) => id === focusedId);
  const inView = focused
    ? [...(focused.boundary ?? []), focused.drone]
    : [...drones, ...missions.flatMap(({ boundary }) => boundary ?? [])];

  return (
    <BaseMap>
      {missions.map((mission) => (
        <MissionOnMap key={mission.id} mission={mission} />
      ))}
      {drones.map((drone) => (
        <DroneMarker key={drone.id} drone={drone} isLabelled={drone.status === "IN_MISSION"} />
      ))}
      {isLoaded && (
        <FitTo
          positions={inView.filter(({ latitude }) => latitude != null).map(toLatLng)}
          fitKey={focused?.id ?? "everything"}
        />
      )}
    </BaseMap>
  );
}

function MissionOnMap({ mission }) {
  const telemetry = useTelemetry(mission.id, isFlying(mission));
  return (
    <>
      {mission.boundary && (
        <Polygon
          positions={mission.boundary.map(toLatLng)}
          interactive={false}
          pathOptions={{ color: "#c2410c", weight: 2, fillColor: "#c2410c", fillOpacity: 0.1 }}
        />
      )}
      {telemetry.data && <FlightTrail telemetry={telemetry.data} />}
    </>
  );
}

function LivePanel({ missions, drones, focusedId, onFocus }) {
  const flying = missions.filter(isFlying);
  const ready = missions.filter((mission) => !isFlying(mission));
  const parked = drones.filter(({ status }) => status !== "IN_MISSION");

  const renderMission = (mission) => (
    <MissionItem
      key={mission.id}
      mission={mission}
      isFocused={mission.id === focusedId}
      onFocus={() => onFocus(mission.id === focusedId ? null : mission.id)}
    />
  );

  return (
    <div className="space-y-8 p-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Live map</h1>
        <p className="mt-1 text-sm text-muted">
          {flying.length === 0
            ? "Nothing is flying right now."
            : flying.length === 1
              ? "1 drone is in the air."
              : `${flying.length} drones are in the air.`}
        </p>
      </header>

      {flying.length > 0 && <Section title="In flight">{flying.map(renderMission)}</Section>}
      {ready.length > 0 && <Section title="Ready to launch">{ready.map(renderMission)}</Section>}
      {missions.length === 0 && (
        <ButtonLink to="/missions/new" variant="primary" icon={Plus} className="w-full">
          Plan a mission
        </ButtonLink>
      )}
      {parked.length > 0 && (
        <Section title="On the ground">
          {parked.map((drone) => (
            <li key={drone.id} className="space-y-2 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate font-medium">{drone.name}</span>
                <StatusBadge status={drone.status} />
              </div>
              <BatteryMeter value={drone.batteryPercent} />
            </li>
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section>
      <h2 className="border-b border-line pb-2 text-sm font-semibold">{title}</h2>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}

function MissionItem({ mission, isFocused, onFocus }) {
  const { drone } = mission;
  const secondsLeft = Math.max(0, (mission.plannedSeconds ?? 0) - mission.flightSeconds);

  return (
    <li className="space-y-3 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm">
          <Link to={`/missions/${mission.id}`} className="font-medium hover:underline">
            {mission.name}
          </Link>
          <p className="text-muted">
            {drone.name}, {drone.batteryPercent}% battery
          </p>
        </div>
        <StatusBadge status={mission.status} />
      </div>
      {isFlying(mission) && (
        <>
          <Meter label="Progress" value={mission.progressPercent} />
          <Details
            className="grid-cols-3"
            items={[
              ["Altitude", `${formatNumber(drone.altitude)} m`],
              ["Speed", `${formatNumber(drone.speed, 1)} m/s`],
              ["Flight left", formatDuration(secondsLeft)],
            ]}
          />
        </>
      )}
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" onClick={onFocus} className="-ml-3.5">
          {isFocused ? "Show everything" : "Zoom to area"}
        </Button>
        <MissionActions mission={mission} />
      </div>
    </li>
  );
}
