import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import AOS from "aos";
import "aos/dist/aos.css";
import App from "./App";
import "./styles.css";

// Animate-on-scroll: elements with data-aos fade in once as they enter the screen.
// Disabled for people who ask the system for less motion.
AOS.init({
  once: true,
  duration: 650,
  easing: "ease-out-cubic",
  offset: 40,
  disable: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA: the service worker caches the app so it opens and checks messages offline.
// Only in production builds (the dev server and the single-file build don't have /sw.js).
if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => undefined));
}
