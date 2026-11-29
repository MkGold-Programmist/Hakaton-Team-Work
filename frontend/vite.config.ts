import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Сборка сайта. Контент лежит в ../shared (его же использует сервер).
export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2020",
    cssCodeSplit: true,
    rollupOptions: {
      // Две страницы: сайт и виджет 4×3 (widget.html).
      input: { main: "index.html", widget: "widget.html" },
      output: {
        // Отдельные файлы для библиотек, правил, контента и текстов — кэшируются независимо.
        manualChunks(id) {
          if (id.includes("node_modules")) return "vendor";
          if (id.endsWith("/shared/rules.json")) return "rules"; // виджету нужны только правила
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
