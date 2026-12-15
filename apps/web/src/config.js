// Base URL of the API server (REST + WebSocket). Override with VITE_API_URL in apps/web/.env.
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
