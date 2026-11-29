// Точка входа сайта.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import AOS from "aos";
import "aos/dist/aos.css";
import App from "./App";
import "./styles.css";

// Анимации при прокрутке (выключены, если система просит меньше движения).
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

// PWA: работа без интернета (только в рабочей сборке).
if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => undefined));
}
