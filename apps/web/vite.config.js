import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The API only accepts browser requests from this origin (CORS_ORIGIN), so
  // fail if the port is taken instead of quietly moving to another one.
  server: { port: 5173, strictPort: true },
});
