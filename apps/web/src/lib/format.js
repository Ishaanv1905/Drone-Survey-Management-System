const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const time = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });

export const formatDateTime = (value) => (value ? dateTime.format(new Date(value)) : "–");
export const formatTime = (value) => (value ? time.format(new Date(value)) : "–");

export function formatNumber(value, digits = 0) {
  return value == null
    ? "–"
    : value.toLocaleString(undefined, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
}

export function formatDistance(metres) {
  if (metres == null) return "–";
  return metres < 1000 ? `${formatNumber(metres)} m` : `${formatNumber(metres / 1000, 2)} km`;
}

export function formatArea(squareMetres) {
  if (squareMetres == null) return "–";
  return squareMetres < 10_000
    ? `${formatNumber(squareMetres)} m²`
    : `${formatNumber(squareMetres / 10_000, 1)} ha`;
}

export function formatDuration(seconds) {
  if (seconds == null) return "–";
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours) return `${hours} h ${minutes} min`;
  return minutes ? `${minutes} min ${total % 60} s` : `${total} s`;
}

export function formatPosition({ latitude, longitude }) {
  return latitude == null || longitude == null
    ? "Unknown"
    : `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

// "IN_PROGRESS" -> "In progress"
export function humanize(value) {
  const text = value.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
