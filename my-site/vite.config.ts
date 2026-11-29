import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Content JSON lives in ../shared and is shared with the backend.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: { allow: [".."] },
    proxy: {
      "/api": "http://localhost:8000",
      "/ws": { target: "ws://localhost:8000", ws: true },
    },
  },
});
