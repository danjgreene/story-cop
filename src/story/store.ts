// Creating stories and changing them. Every change goes through mutate(), which
// snapshots the story first so Undo can step back (up to 30 steps).
import type { Story } from './types';
import { DB, saveDB, cur } from './db';
import { uid } from '../util/id';
import { normFrame } from './frame';
import { UI } from '../ui/state';
import { render } from '../ui/refresh';
import { noteChange } from '../ui/changes';

export function makeStory(j: any, fallbackTitle?: string, intro?: string): Story {
  const st: Story = { id: uid(), title: j.title || fallbackTitle || 'Untitled', logline: j.logline || '', tone: j.tone || '', runtime: Number(j.runtime) || 100, spine: j.spine || [], movements: j.movements || [],
    locked: [...(j.locked || []).map((t) => ({ id: uid(), text: t, by: 'you' })), ...(j.rolled || []).map((t) => ({ id: uid(), text: t, by: 'ai' }))],
    open: (j.open || []).map((o) => ({ id: uid(), q: o.q, job: o.job || '', affects: o.affects || '' })), dead: j.dead || [], ledger: j.ledger || [],
    scenes: [], pages: {}, chat: intro ? [{ who: 'editor', text: intro }] : [], stale: false, version: 1, history: [], reviewed: j.reviewed || {}, seenGuide: false, frame: j.frame ? normFrame(j.frame) : null };
  st.created = Date.now(); // shown in the Library (Dec 8, 2026)
  DB.stories[st.id] = st; DB.current = st.id; saveDB(); return st;
}

// ---------- versioning ----------
export function mutate(label: string, fn: (st: Story) => void) {
  const st = cur(); if (!st) return;
  const copy = JSON.parse(JSON.stringify(st)); delete copy.history;
  st.history = st.history || []; st.history.push({ label, data: copy, at: Date.now() }); if (st.history.length > 30) st.history.shift();
  const n0 = (st.chat || []).length;
  fn(st); st.version = (st.version || 1) + 1;
  (st.chat || []).slice(n0).forEach((m) => { if (!m.stage) m.stage = UI.zoom; if (!m.at) m.at = Date.now(); }); // tag new notices with the stage they happened on
  noteChange(label, copy, st); // mark what changed and show a notice with Undo (Dec 8, 2026)
  saveDB(); render();
}
export function undo() {
  const st = cur(); if (!st || !st.history || !st.history.length) return;
  const last = st.history.pop(); const restored = { ...last.data, history: st.history, version: (st.version || 1) + 1 };
  restored.chat = (restored.chat || []).concat([{ who: 'system', text: 'Undid: ' + last.label }]);
  DB.stories[st.id] = restored; saveDB(); UI.roll = null;
  noteChange('Undid: ' + last.label, st, restored, false);
  render();
}

// History (Dec 8, 2026): go back to the story as it was before change i.
// This is itself a change, so it can be undone and nothing is lost.
export function restoreTo(i: number) {
  const st = cur(); if (!st || !st.history || !st.history[i]) return;
  const e = st.history[i]; const data = JSON.parse(JSON.stringify(e.data));
  mutate('Went back to before: ' + e.label, (s) => {
    Object.keys(s).forEach((k) => { if (!['id', 'history', 'version'].includes(k) && !(k in data)) delete s[k]; });
    Object.keys(data).forEach((k) => { if (!['id', 'history', 'version'].includes(k)) s[k] = data[k]; });
  });
  UI.roll = null; render();
}
