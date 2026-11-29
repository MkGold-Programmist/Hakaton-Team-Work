// Illustrated characters drawn in code (SVG): no image files, work offline, crisp at any size.
// A face is assembled from parts — skin, hair, headwear (tubeteika, headscarf, police cap, hood), outfit and extras.

export interface Look {
  bg: string;
  skin: string;
  hair?: "short" | "long" | "bun" | "none";
  hairColor?: string;
  hat?: "tubeteika" | "scarf" | "police" | "hood" | "cap";
  hatColor?: string;
  outfit: "suit" | "shirt" | "uniform" | "hoodie" | "dress" | "jacket";
  outfitColor: string;
  tie?: string;
  beard?: boolean;
  glasses?: boolean;
  headset?: boolean;
  mask?: boolean;      // domino mask: the "true face" of a scammer
  mood?: "smile" | "calm" | "sly" | "worried";
}

const SKIN_SHADE = "rgba(0,0,0,0.08)";

export function Avatar({ look, size = 96, className, title }: { look: Look; size?: number; className?: string; title?: string }) {
  const l = look;
  const hair = l.hairColor ?? "#2b211c";
  const sly = l.mood === "sly";
  return (
    <svg className={`avatar ${className ?? ""}`} width={size} height={size} viewBox="0 0 120 120" role={title ? "img" : undefined}
      aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <clipPath id="av-clip"><circle cx="60" cy="60" r="60" /></clipPath>
      </defs>
      <g clipPath="url(#av-clip)">
        <rect width="120" height="120" fill={l.bg} />
        <circle cx="96" cy="22" r="26" fill="#fff" opacity="0.12" />

        {/* long hair / hood sit behind the head */}
        {l.hair === "long" && !l.hat && <path d="M33 58c0-22 12-34 27-34s27 12 27 34v34H33z" fill={hair} />}
        {l.hat === "hood" && <path d="M26 120V66c0-24 15-42 34-42s34 18 34 42v54z" fill={l.hatColor ?? l.outfitColor} />}
        {l.hat === "scarf" && <path d="M30 120c0-30 2-48 6-62 4-20 13-32 24-32s20 12 24 32c4 14 6 32 6 62z" fill={l.hatColor ?? "#b23a48"} />}

        {/* body */}
        <path d="M18 120c2-22 18-34 42-34s40 12 42 34z" fill={l.outfitColor} />
        {l.outfit === "suit" && <>
          <path d="M50 87l10 16 10-16-10-2z" fill="#f4f4f2" />
          <path d="M60 92l-4 4 4 18 4-18z" fill={l.tie ?? "#1f4f8f"} />
          <path d="M42 89l18 31-6 0-16-28zM78 89l-18 31 6 0 16-28z" fill="rgba(0,0,0,0.18)" />
        </>}
        {l.outfit === "uniform" && <>
          <path d="M50 87l10 12 10-12" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="3" />
          <rect x="70" y="100" width="12" height="9" rx="2" fill="#e8c35a" />
        </>}
        {l.outfit === "hoodie" && <path d="M48 88c3 8 21 8 24 0" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="4" strokeLinecap="round" />}
        {l.outfit === "shirt" && <path d="M50 87l10 10 10-10" fill="#fff" opacity="0.85" />}
        {l.outfit === "dress" && <path d="M44 90c5 6 27 6 32 0" fill="none" stroke="#f2d06b" strokeWidth="3" strokeDasharray="2 4" />}
        {l.outfit === "jacket" && <path d="M60 88v32" stroke="rgba(0,0,0,0.25)" strokeWidth="3" />}

        {/* neck + head */}
        <rect x="52" y="70" width="16" height="18" rx="6" fill={l.skin} />
        <rect x="52" y="76" width="16" height="6" fill={SKIN_SHADE} />
        <ellipse cx="60" cy="56" rx="21" ry="24" fill={l.skin} />
        <ellipse cx="39.5" cy="58" rx="3.5" ry="5" fill={l.skin} />
        <ellipse cx="80.5" cy="58" rx="3.5" ry="5" fill={l.skin} />

        {/* hair on top */}
        {(l.hair === "short" || l.hair === "long") && !l.hat && <path d="M38 52c-1-17 9-26 22-26s23 9 22 26c-4-8-12-12-22-12s-18 4-22 12z" fill={hair} />}
        {l.hair === "bun" && !l.hat && <>
          <circle cx="60" cy="27" r="9" fill={hair} />
          <path d="M38 52c-1-17 9-25 22-25s23 8 22 25c-5-9-13-13-22-13s-17 4-22 13z" fill={hair} />
        </>}
        {l.beard && <path d="M40 60c2 18 10 24 20 24s18-6 20-24c-4 8-10 10-20 10s-16-2-20-10z" fill={hair} />}

        {/* headwear */}
        {l.hat === "tubeteika" && <>
          <path d="M39 42c0-9 9-15 21-15s21 6 21 15z" fill={l.hatColor ?? "#1d1d1f"} />
          <path d="M44 40l4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6" fill="none" stroke="#f2f2f2" strokeWidth="1.6" />
        </>}
        {l.hat === "scarf" && <path d="M38 50c0-16 9-25 22-25s22 9 22 25c-6-6-13-9-22-9s-16 3-22 9z" fill={l.hatColor ?? "#b23a48"} />}
        {l.hat === "police" && <>
          <path d="M36 40c4-12 14-16 24-16s20 4 24 16z" fill={l.hatColor ?? "#24384f"} />
          <rect x="35" y="38" width="50" height="6" rx="3" fill="#162434" />
          <circle cx="60" cy="31" r="4" fill="#e8c35a" />
        </>}
        {l.hat === "cap" && <>
          <path d="M38 44c0-12 10-19 22-19s22 7 22 19z" fill={l.hatColor ?? "#c2410c"} />
          <path d="M60 42h30c2 0 2 4 0 4H60z" fill={l.hatColor ?? "#c2410c"} opacity="0.85" />
        </>}

        {/* face */}
        {!l.mask && <>
          <path d={sly ? "M47 50l7 1M73 50l-7 1" : "M47 49q4-2 8 0M65 49q4-2 8 0"} stroke="#2b211c" strokeWidth="2" fill="none" strokeLinecap="round" />
          {sly ? <>
            <path d="M48 56q3-2 6 0M66 56q3-2 6 0" stroke="#1d1d1f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </> : <>
            <ellipse cx="51" cy="56" rx="2.6" ry="3" fill="#1d1d1f" />
            <ellipse cx="69" cy="56" rx="2.6" ry="3" fill="#1d1d1f" />
          </>}
        </>}
        {l.mask && <>
          <path d="M40 52c6-5 14-5 20 0 6-5 14-5 20 0v6c-6 4-14 4-20-1-6 5-14 5-20 1z" fill="#151515" />
          <circle cx="50" cy="55" r="2.6" fill="#f5f5f5" />
          <circle cx="70" cy="55" r="2.6" fill="#f5f5f5" />
        </>}
        <path d="M58 60q2 4 4 0" stroke="rgba(0,0,0,0.25)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        {l.mood === "worried"
          ? <path d="M53 70q7-4 14 0" stroke="#7a2e2e" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          : sly
            ? <path d="M52 68q8 5 16-2" stroke="#7a2e2e" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            : l.mood === "calm"
              ? <path d="M54 69h12" stroke="#7a2e2e" strokeWidth="2.2" strokeLinecap="round" />
              : <path d="M52 67q8 7 16 0" stroke="#7a2e2e" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
        <circle cx="46" cy="64" r="3.5" fill="#ff8a8a" opacity={l.mood === "worried" ? 0 : 0.25} />
        <circle cx="74" cy="64" r="3.5" fill="#ff8a8a" opacity={l.mood === "worried" ? 0 : 0.25} />

        {l.glasses && <>
          <circle cx="51" cy="56" r="6.5" fill="rgba(255,255,255,0.15)" stroke="#2b2b2b" strokeWidth="1.8" />
          <circle cx="69" cy="56" r="6.5" fill="rgba(255,255,255,0.15)" stroke="#2b2b2b" strokeWidth="1.8" />
          <path d="M57.5 56h5" stroke="#2b2b2b" strokeWidth="1.8" />
        </>}
        {l.headset && <>
          <path d="M38 56c0-16 10-25 22-25s22 9 22 25" fill="none" stroke="#2b2b2b" strokeWidth="3" />
          <rect x="34" y="52" width="7" height="12" rx="3" fill="#2b2b2b" />
          <path d="M37 64c2 8 8 10 14 10" fill="none" stroke="#2b2b2b" strokeWidth="2" />
          <circle cx="52" cy="74" r="2.5" fill="#2b2b2b" />
        </>}
      </g>
    </svg>
  );
}

/** «Хирад» — the owl mascot of the helper (Tajik: wisdom). */
export function Owl({ size = 40, className, blink = true }: { size?: number; className?: string; blink?: boolean }) {
  return (
    <svg className={`owl ${blink ? "blinks" : ""} ${className ?? ""}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M12 20 8 6l14 8M52 20l4-14-14 8" fill="#2f6b4f" />
      <ellipse cx="32" cy="36" rx="22" ry="24" fill="#3f8a63" />
      <ellipse cx="32" cy="44" rx="14" ry="14" fill="#e8f3d8" />
      <path d="M24 42q2 2 4 0M30 46q2 2 4 0M36 42q2 2 4 0M27 50q2 2 4 0M33 50q2 2 4 0" stroke="#9cbf8a" strokeWidth="1.4" fill="none" />
      <circle cx="22" cy="28" r="10" fill="#fff" />
      <circle cx="42" cy="28" r="10" fill="#fff" />
      <g className="owl-eyes">
        <circle cx="23" cy="29" r="5" fill="#13251b" />
        <circle cx="41" cy="29" r="5" fill="#13251b" />
        <circle cx="25" cy="27" r="1.6" fill="#fff" />
        <circle cx="43" cy="27" r="1.6" fill="#fff" />
      </g>
      <path d="M29 34h6l-3 5z" fill="#f2a93b" />
      <path d="M10 36c-2 8 0 14 6 18M54 36c2 8 0 14-6 18" stroke="#2f6b4f" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
