// Small one-shot messages between pages.
// put/take: text typed on the home screen, picked up by the scanner.
// openItem/takeItem: open a specific scenario/call/incident straight away (from the story or the
// rogues gallery) and remember where «Back» should lead.
import type { Page } from "../appContext";

let pending = "";
let item: { page: Page; id: string; back?: Page } | null = null;

export const handoff = {
  put: (text: string) => { pending = text; },
  take: () => { const t = pending; pending = ""; return t; },
  openItem: (page: Page, id: string, back?: Page) => { item = { page, id, back }; },
  takeItem: (page: Page): { id: string; back?: Page } | null => {
    if (!item || item.page !== page) return null;
    const out = { id: item.id, back: item.back };
    // Cleared on the next tick, not now: React's StrictMode runs state initialisers twice in development.
    setTimeout(() => { item = null; }, 0);
    return out;
  },
};
