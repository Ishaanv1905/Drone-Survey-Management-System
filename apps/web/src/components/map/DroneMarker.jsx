import { useMemo } from "react";
import { Marker, Tooltip } from "react-leaflet";
import { droneIcon } from "./icons";

export function DroneMarker({ drone, onClick }) {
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
      <Tooltip direction="top" offset={[0, -16]}>
        {drone.name} · {drone.batteryPercent}% battery
      </Tooltip>
    </Marker>
  );
}
