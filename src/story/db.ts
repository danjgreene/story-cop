// Where stories live. Phase 2 keeps the prototype's localStorage key and format;
// phase 4 moves this to IndexedDB.
import type { Database, Story } from './types';

export const LS = 'storycop.v1';
export const DB: Database = (() => { try { const t = localStorage.getItem(LS); if (t) return JSON.parse(t); } catch (e) {} return { stories: {}, current: null }; })();

// Browser storage holds about 5 MB, and every Undo step keeps a full copy of the
// story. When a save doesn't fit (Dec 10, 2026), the oldest Undo steps, across
// all stories, are cleared until it does, and the writer is told. If it still
// doesn't fit, nothing is lost from the screen, but "Saved" turns into "Not
// saved" so they know to back up.
export const saveState = { ok: true, trimmed: 0, told: false };
const isQuota = (e: any) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

// Clears about a quarter of the Undo steps, oldest first, keeping each story's
// last few while others have more. Returns false when there's nothing left to clear.
function trimHistory(): boolean {
  const all: { st: Story; at: number; i: number }[] = [];
  Object.values(DB.stories).forEach((st: Story) => (st.history || []).forEach((h, i) => all.push({ st, at: h.at || 0, i })));
  if (!all.length) return false;
  all.sort((a, b) => a.at - b.at);
  const drop = Math.max(1, Math.ceil(all.length / 4));
  const keepLast = all.length > drop * 2 ? 3 : 0;
  const gone = new Map<Story, number>();
  for (const x of all) {
    if ([...gone.values()].reduce((a, b) => a + b, 0) >= drop) break;
    const n = (x.st.history || []).length - (gone.get(x.st) || 0);
    if (n <= keepLast) continue;
    gone.set(x.st, (gone.get(x.st) || 0) + 1);
  }
  if (!gone.size) { all.slice(0, drop).forEach((x) => gone.set(x.st, (gone.get(x.st) || 0) + 1)); }
  gone.forEach((k, st) => { st.history = (st.history || []).slice(k); });
  saveState.trimmed += [...gone.values()].reduce((a, b) => a + b, 0);
  return true;
}

export function saveDB(): boolean {
  for (let tries = 0; tries < 40; tries++) {
    try { localStorage.setItem(LS, JSON.stringify(DB)); saveState.ok = true; return true; }
    catch (e) { if (!isQuota(e) || !trimHistory()) break; }
  }
  saveState.ok = false; return false;
}
export const cur = (): Story | null => (DB.current ? DB.stories[DB.current] : null);
