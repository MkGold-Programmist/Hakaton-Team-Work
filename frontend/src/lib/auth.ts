// Аккаунт для дуэлей (ник + PIN): токен хранится в браузере.
import { useEffect, useState } from "react";

const KEY = "cyberguard-tj:auth";
export interface Auth { nickname: string; token: string }

let current: Auth | null = (() => {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Auth) : null;
  } catch {
    return null;
  }
})();
const listeners = new Set<(a: Auth | null) => void>();

export function setAuth(a: Auth | null) {
  current = a;
  try {
    if (a) window.localStorage.setItem(KEY, JSON.stringify(a));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* хранилище недоступно */
  }
  listeners.forEach((l) => l(a));
}

export function useAuth(): Auth | null {
  const [a, set] = useState(current);
  useEffect(() => {
    listeners.add(set);
    return () => { listeners.delete(set); };
  }, []);
  return a;
}
