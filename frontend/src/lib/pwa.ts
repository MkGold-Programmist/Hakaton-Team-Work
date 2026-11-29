// PWA install: catch the browser's install offer once and let any page show an «Install» button.
import { useEffect, useState } from "react";

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

let offer: InstallEvent | null = null;
let installed = typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as InstallEvent; notify(); });
  window.addEventListener("appinstalled", () => { offer = null; installed = true; notify(); });
}

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function usePwa() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return {
    canInstall: offer !== null,
    installed,
    install: async () => {
      if (!offer) return false;
      await offer.prompt();
      const { outcome } = await offer.userChoice;
      offer = null;
      if (outcome === "accepted") installed = true;
      notify();
      return outcome === "accepted";
    },
  };
}

/** Text shared to the app from another one (Android «Share» → CYBERGUARD), see share_target in the manifest. */
export function takeShared(): string {
  const q = new URLSearchParams(window.location.search);
  const parts = [q.get("title"), q.get("text"), q.get("url")].map((v) => (v ?? "").trim()).filter(Boolean);
  // Some apps put the same words into title and text: keep each piece once.
  const text = parts.filter((p, i) => !parts.some((o, j) => j !== i && o.length > p.length && o.includes(p)))
    .filter((p, i, a) => a.indexOf(p) === i).join("\n");
  if (q.has("text") || q.has("url") || q.has("title") || q.has("source")) {
    window.history.replaceState(null, "", window.location.pathname + (text ? "#scan" : window.location.hash));
  }
  return text;
}
