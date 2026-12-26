// What the browser remembers between visits. Some browsers block this (private windows, strict settings),
// so every read and write may fail quietly; the game then remembers things only until the page closes.
const mem = {};
export const store = {
  get(k) { try { return localStorage.getItem(k) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } },
  set(k, v) { mem[k] = String(v); try { localStorage.setItem(k, v); delete mem[k]; } catch { } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch { } },
  // a saved object, keeping only the numbers we know about, so a damaged one can never stop the game
  numbers(k, known) { const o = { ...known }; try { const s = JSON.parse(this.get(k)) || {}; for (const n in known) if (Number.isFinite(s[n])) o[n] = s[n]; } catch { } return o; },
};
