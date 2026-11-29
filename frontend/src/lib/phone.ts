// Sound for the «Incoming call» trainer: a ringtone made with Web Audio (no audio files, works offline)
// and the scammer's voice via the browser's speech synthesis. Both fail silently where unsupported.
import type { Lang } from "../types";

const SOUND_KEY = "cyberguard-tj:sound";

export function loadSound(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}
export function saveSound(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    /* storage blocked: keep it for this session only */
  }
}

/** Starts a repeating ringtone (plus vibration on phones). Returns a function that stops it. */
export function ring(): () => void {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  let ctx: AudioContext | null = null;
  try {
    ctx = Ctx ? new Ctx() : null;
  } catch {
    ctx = null;
  }
  const notes = [659.25, 830.61, 987.77, 830.61, 659.25, 830.61];
  const play = () => {
    try {
      navigator.vibrate?.([400, 200, 400]);
    } catch {
      /* no vibration */
    }
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.02;
    notes.forEach((f, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "triangle";
      osc.frequency.value = f;
      const t = t0 + i * 0.13;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  };
  play();
  const id = window.setInterval(play, 2200);
  return () => {
    window.clearInterval(id);
    try {
      navigator.vibrate?.(0);
    } catch {
      /* ignore */
    }
    ctx?.close().catch(() => undefined);
  };
}

const LOCALES: Record<Lang, string[]> = { ru: ["ru"], en: ["en"], tg: ["tg", "ru"] }; // Tajik falls back to a Russian voice

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Speaks the line in a lower, calm "official" voice. `onEnd` fires when speech ends or is impossible. */
export function speak(text: string, lang: Lang, onEnd: () => void): () => void {
  if (!canSpeak()) {
    onEnd();
    return () => undefined;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices();
  for (const prefix of LOCALES[lang]) {
    const v = voices.find((x) => x.lang.toLowerCase().startsWith(prefix));
    if (v) {
      u.voice = v;
      u.lang = v.lang;
      break;
    }
  }
  if (!u.lang) u.lang = lang === "en" ? "en-US" : "ru-RU";
  u.rate = 1.02;
  u.pitch = 0.82;
  let done = false;
  const finish = () => {
    if (!done) {
      done = true;
      onEnd();
    }
  };
  u.onend = finish;
  u.onerror = finish;
  synth.speak(u);
  return () => {
    done = true;
    synth.cancel();
  };
}
