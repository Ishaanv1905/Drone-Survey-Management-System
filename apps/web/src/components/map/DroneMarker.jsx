import { useMemo } from "react";
import { Marker, Tooltip } from "react-leaflet";
import { droneIcon } from "./icons";

// With `isLabelled`, the name is always visible instead of only on hover.
export function DroneMarker({ drone, isLabelled = false, onClick }) {
  const icon = useMemo(() => droneIcon(drone.status), [drone.status]);
  if (drone.latitude == null || drone.longitude == null) return null;

  return (
    <Marker
      position={[drone.latitude, drone.longitude]}
      icon={icon}
      alt={drone.name}
      zIndexOffset={1000}
      eventHandlers={onClick && { click: onClick }}
    >
      {/* Leaflet cannot switch a tooltip between the two, so make a new one. */}
      <Tooltip key={String(isLabelled)} direction="top" offset={[0, -16]} permanent={isLabelled}>
        {drone.name} · {drone.batteryPercent}% battery
      </Tooltip>
    </Marker>
  );
}
