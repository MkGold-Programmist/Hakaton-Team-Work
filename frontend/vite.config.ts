import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Content JSON lives in ../shared and is shared with the backend.
export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2020",
    cssCodeSplit: true,
    rollupOptions: {
      // Two pages: the site and the embeddable 4:3 widget (widget.html, see public/embed.js).
      input: { main: "index.html", widget: "widget.html" },
      output: {
        // Long-lived, separately cached chunks: libraries change rarely, content and texts change
        // independently from the code, and pages are split by React.lazy.
        manualChunks(id) {
          if (id.includes("node_modules")) return "vendor";
          if (id.endsWith("/shared/rules.json")) return "rules"; // the widget needs only these
          if (id.includes("/shared/")) return "content";
          if (id.endsWith("/src/i18n.ts")) return "i18n";
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    fs: { allow: [".."] },
    proxy: {
      "/api": "http://localhost:8000",
      "/ws": { target: "ws://localhost:8000", ws: true },
    },
  },
});
