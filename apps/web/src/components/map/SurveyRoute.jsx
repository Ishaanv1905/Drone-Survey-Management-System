import { CircleMarker, Polygon, Polyline, Tooltip } from "react-leaflet";

const toLatLng = ({ latitude, longitude }) => [latitude, longitude];

// The area of a survey and the route that photographs it.
export function SurveyRoute({ boundary, waypoints }) {
  const route = waypoints.map(toLatLng);
  return (
    <>
      {boundary && (
        <Polygon
          positions={boundary.map(toLatLng)}
          interactive={false}
          pathOptions={{ color: "#14202f", weight: 2, fillColor: "#c2410c", fillOpacity: 0.12 }}
        />
      )}
      <Polyline
        positions={route}
        interactive={false}
        pathOptions={{ color: "#c2410c", weight: 2.5 }}
      />
      {route.length > 0 && (
        <CircleMarker
          center={route[0]}
          radius={6}
          pathOptions={{ color: "#fff", weight: 2, fillColor: "#15803d", fillOpacity: 1 }}
        >
          <Tooltip>The survey starts here</Tooltip>
        </CircleMarker>
      )}
    </>
  );
}
