import L from "leaflet";

export function numberedIcon(number) {
  return L.divIcon({ className: "map-vertex", html: String(number), iconSize: [24, 24] });
}

const DRONE_COLORS = { AVAILABLE: "#15803d", IN_MISSION: "#1d4ed8", CHARGING: "#b45309" };

export function droneIcon(status) {
  return L.divIcon({
    className: "map-drone",
    iconSize: [36, 36],
    html: `<svg viewBox="0 0 36 36" fill="none" stroke="${DRONE_COLORS[status]}" stroke-width="2.4" stroke-linecap="round">
      <circle cx="18" cy="18" r="17" fill="#fff" stroke="none"/>
      <path d="M11.5 11.5l13 13M24.5 11.5l-13 13"/>
      <circle cx="10" cy="10" r="4" fill="#fff"/><circle cx="26" cy="10" r="4" fill="#fff"/>
      <circle cx="10" cy="26" r="4" fill="#fff"/><circle cx="26" cy="26" r="4" fill="#fff"/>
      <circle cx="18" cy="18" r="3" fill="${DRONE_COLORS[status]}"/>
    </svg>`,
  });
}
