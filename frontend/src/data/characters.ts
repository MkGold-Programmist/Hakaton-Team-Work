import type { Look } from "../components/Avatar";

const SKIN = { light: "#f3d2b3", mid: "#e2b28c", warm: "#c98f68", deep: "#9a6646" };

/** Avatars a player can pick for their profile. */
export const PLAYER_AVATARS: Look[] = [
  { bg: "#cfe9db", skin: SKIN.mid, hair: "short", hat: "tubeteika", outfit: "shirt", outfitColor: "#2f6fb0" },
  { bg: "#f6dccf", skin: SKIN.light, hair: "long", hairColor: "#3a2618", outfit: "dress", outfitColor: "#b23a48", mood: "smile" },
  { bg: "#dbe7f7", skin: SKIN.warm, hair: "short", beard: true, outfit: "jacket", outfitColor: "#3b4f63", mood: "calm" },
  { bg: "#f7ecc9", skin: SKIN.mid, hat: "scarf", hatColor: "#2f8a5f", outfit: "dress", outfitColor: "#2f8a5f" },
  { bg: "#e7dcf5", skin: SKIN.light, hair: "bun", hairColor: "#5a3a22", glasses: true, outfit: "shirt", outfitColor: "#6b4bb0" },
  { bg: "#d6efe9", skin: SKIN.deep, hair: "short", hairColor: "#141414", hat: "cap", hatColor: "#0f7a4f", outfit: "hoodie", outfitColor: "#e07b2f" },
  { bg: "#fde3cf", skin: SKIN.warm, hat: "scarf", hatColor: "#d9822b", glasses: true, outfit: "dress", outfitColor: "#7a3b2e", mood: "calm" },
  { bg: "#e2ecd2", skin: SKIN.light, hair: "none", beard: true, hairColor: "#bdbdbd", hat: "tubeteika", glasses: true, outfit: "jacket", outfitColor: "#4a5a3a" },
];

/** A fictional family — heroes of the story (names are invented: fruits and trees of a Tajik garden). */
export const FAMILY: Record<string, Look> = {
  anor: { bg: "#fde3cf", skin: SKIN.warm, hat: "scarf", hatColor: "#b23a48", glasses: true, outfit: "dress", outfitColor: "#7a3b2e", mood: "smile" },
  chinor: { bg: "#e2ecd2", skin: SKIN.mid, hair: "none", beard: true, hairColor: "#9e9e9e", hat: "tubeteika", outfit: "jacket", outfitColor: "#4a5a3a", mood: "calm" },
  bodom: { bg: "#d6efe9", skin: SKIN.mid, hair: "short", outfit: "hoodie", outfitColor: "#2f6fb0" },
  zardolu: { bg: "#e7dcf5", skin: SKIN.light, hair: "long", hairColor: "#3a2618", outfit: "shirt", outfitColor: "#6b4bb0" },
  sebak: { bg: "#f7ecc9", skin: SKIN.mid, hat: "scarf", hatColor: "#2f8a5f", outfit: "dress", outfitColor: "#2f8a5f", mood: "worried" },
};

const HOOD = (bg: string): Look => ({ bg, skin: "#c9a48a", hat: "hood", hatColor: "#26262b", outfit: "hoodie", outfitColor: "#26262b", mask: true, mood: "sly" });

/** Scammer personas: the mask they wear and who is really behind it. */
export const ROGUE_LOOKS: Record<string, { mask: Look; real: Look }> = {
  bank: { mask: { bg: "#dbe7f7", skin: SKIN.light, hair: "short", outfit: "suit", outfitColor: "#24384f", tie: "#c0362c", headset: true, mood: "smile" }, real: HOOD("#3a2b2b") },
  police: { mask: { bg: "#dfe6ee", skin: SKIN.mid, hat: "police", outfit: "uniform", outfitColor: "#24384f", mood: "calm" }, real: HOOD("#2f2a3a") },
  boss: { mask: { bg: "#f6eccf", skin: SKIN.warm, hair: "short", glasses: true, outfit: "suit", outfitColor: "#3b3b3b", tie: "#0f7a4f", mood: "smile" }, real: HOOD("#3a332a") },
  buyer: { mask: { bg: "#e6f2da", skin: SKIN.mid, hair: "short", hat: "cap", hatColor: "#2f6fb0", outfit: "jacket", outfitColor: "#6b7d4a", mood: "smile" }, real: HOOD("#2a3a30") },
  relative: { mask: { bg: "#d6efe9", skin: SKIN.mid, hair: "short", outfit: "hoodie", outfitColor: "#2f6fb0", mood: "worried" }, real: HOOD("#2a3038") },
  prize: { mask: { bg: "#fde3cf", skin: SKIN.light, hair: "bun", hairColor: "#c47a2c", outfit: "dress", outfitColor: "#c0362c", mood: "smile" }, real: HOOD("#3a2a34") },
};
