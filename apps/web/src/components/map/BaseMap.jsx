import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { MapContainer, ScaleControl, TileLayer, useMap } from "react-leaflet";

// Bengaluru, where the demo fleet is based.
const DEFAULT_CENTER = [12.9716, 77.5946];

export function BaseMap({ className = "", children, ...props }) {
  return (
    // `isolate` keeps Leaflet's own layers below the rest of the page.
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={13}
      className={`isolate size-full ${className}`}
      {...props}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ScaleControl position="bottomleft" imperial={false} />
      {children}
    </MapContainer>
  );
}

// Zooms the map to the given positions each time `fitKey` changes, so live
// position updates do not pull the map away from where the user moved it.
export function FitTo({ positions, fitKey }) {
  const map = useMap();

  useEffect(() => {
    if (positions.length > 0) map.fitBounds(positions, { padding: [40, 40], maxZoom: 17 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when asked to, see above
  }, [map, fitKey]);

  return null;
}
