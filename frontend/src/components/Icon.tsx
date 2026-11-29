// One consistent line-icon set (24×24, 1.8 stroke, round joins) instead of mixed emoji,
// so every icon matches the type weight and takes the current text colour in both themes.
import type { CSSProperties } from "react";

type Shape = [tag: "path" | "circle" | "rect", attrs: Record<string, string | number>];
const p = (d: string): Shape => ["path", { d }];

const ICONS = {
  home: [p("M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z")],
  scan: [["circle", { cx: 11, cy: 11, r: 7 }], p("m20 20-3.6-3.6"), p("M8 11h6")],
  hunt: [p("m9 11-6 6v3h9l3-3"), p("m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4")],
  call: [p("M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z")],
  sim: [p("M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"), p("M8 9h8"), p("M8 13h5")],
  lab: [p("M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"), p("M12 8v4"), p("M12 16h.01")],
  academy: [p("M22 10 12 5 2 10l10 5 10-5z"), p("M6 12v5c3 3 9 3 12 0v-5"), p("M22 10v6")],
  challenge: [p("M8 21h8"), p("M12 17v4"), p("M7 4h10v5a5 5 0 0 1-10 0z"), p("M17 5h3v2a3 3 0 0 1-3 3"), p("M7 5H4v2a3 3 0 0 0 3 3")],
  intel: [p("M3 3v18h18"), p("M7 15l4-4 3 3 6-6")],
  shield: [p("M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"), p("m9 12 2 2 4-4")],
  sun: [["circle", { cx: 12, cy: 12, r: 4 }], p("M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4")],
  moon: [p("M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z")],
  auto: [["rect", { x: 2, y: 3, width: 20, height: 14, rx: 2 }], p("M8 21h8"), p("M12 17v4")],
  sparkles: [p("M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"), p("M19 3v4"), p("M17 5h4")],
  image: [["rect", { x: 3, y: 3, width: 18, height: 18, rx: 3 }], ["circle", { cx: 9, cy: 9, r: 2 }], p("m21 15-5-5L5 21")],
  send: [p("M22 2 11 13"), p("M22 2l-7 20-4-9-9-4z")],
  close: [p("M18 6 6 18"), p("M6 6l12 12")],
  arrow: [p("M5 12h14"), p("M13 6l6 6-6 6")],
  safe: [["circle", { cx: 12, cy: 12, r: 10 }], p("m8 12 3 3 5-6")],
  suspicious: [p("M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"), p("M12 9v4"), p("M12 17h.01")],
  dangerous: [p("M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z"), p("M12 8v5"), p("M12 16h.01")],
  lock: [["rect", { x: 4, y: 11, width: 16, height: 10, rx: 2 }], p("M8 11V7a4 4 0 0 1 8 0v4")],
  volume: [p("M11 5 6 9H2v6h4l5 4z"), p("M15.5 8.5a5 5 0 0 1 0 7"), p("M19 5a10 10 0 0 1 0 14")],
  mute: [p("M11 5 6 9H2v6h4l5 4z"), p("M22 9l-6 6"), p("M16 9l6 6")],
  mail: [["rect", { x: 2, y: 4, width: 20, height: 16, rx: 2 }], p("m22 7-10 6L2 7")],
  plane: [p("M22 2 2 9.5l7.5 3L12 20l3-6.5z"), p("m9.5 12.5 4-4")],
  hourglass: [p("M6 2h12"), p("M6 22h12"), p("M7 2v4l5 6 5-6V2"), p("M7 22v-4l5-6 5 6v4")],
  flag: [p("M4 22V4"), p("M4 4h13l-2 4 2 4H4")],
  bolt: [p("M13 2 3 14h9l-1 8 10-12h-9z")],
  widget: [["rect", { x: 3, y: 3, width: 7, height: 7, rx: 1.5 }], ["rect", { x: 14, y: 3, width: 7, height: 7, rx: 1.5 }], ["rect", { x: 3, y: 14, width: 7, height: 7, rx: 1.5 }], p("M17.5 14v7M14 17.5h7")],
  live: [["circle", { cx: 12, cy: 12, r: 2 }], p("M16.2 7.8a6 6 0 0 1 0 8.4"), p("M7.8 16.2a6 6 0 0 1 0-8.4"), p("M19.1 4.9a10 10 0 0 1 0 14.2"), p("M4.9 19.1a10 10 0 0 1 0-14.2")],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, className, style, label }: {
  name: IconName; size?: number; className?: string; style?: CSSProperties; label?: string;
}) {
  return (
    <svg className={`icon ${className ?? ""}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={style}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {ICONS[name].map(([Tag, attrs], i) => <Tag key={i} {...attrs} />)}
    </svg>
  );
}

/** An icon on a soft tinted tile — used on cards and list items. */
export function IconTile({ name, tone = "accent", size = 22 }: { name: IconName; tone?: "accent" | "ok" | "warn" | "bad"; size?: number }) {
  return <span className={`icon-tile t-${tone}`} aria-hidden><Icon name={name} size={size} /></span>;
}
