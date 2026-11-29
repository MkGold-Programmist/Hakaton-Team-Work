// Text typed on the home screen, picked up by the scanner when it opens.
let pending = "";
export const handoff = {
  put: (text: string) => { pending = text; },
  take: () => { const t = pending; pending = ""; return t; },
};
