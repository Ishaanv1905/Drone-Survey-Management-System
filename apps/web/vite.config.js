import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The API only accepts browser requests from this origin (CORS_ORIGIN), so
  // fail if the port is taken instead of quietly moving to another one.
  server: { port: 5173, strictPort: true },
});
