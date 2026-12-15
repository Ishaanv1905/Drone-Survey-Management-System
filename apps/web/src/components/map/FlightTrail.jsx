import { Polyline } from "react-leaflet";

// The path a drone has really flown, from its telemetry.
export function FlightTrail({ telemetry }) {
  return (
    <Polyline
      positions={telemetry.map(({ latitude, longitude }) => [latitude, longitude])}
      interactive={false}
      pathOptions={{ color: "#1d4ed8", weight: 3, opacity: 0.85 }}
    />
  );
}
