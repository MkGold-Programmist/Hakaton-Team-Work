// Передача данных между страницами (текст в сканер, открыть нужный уровень).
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
    // Очищаем позже: StrictMode вызывает инициализатор дважды.
    setTimeout(() => { item = null; }, 0);
    return out;
  },
};
