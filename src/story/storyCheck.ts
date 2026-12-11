// Keeping the story in step with the script (Dec 10, 2026). The script is the
// master copy. When it changes, Claude compares it with the story (logline,
// spine, movements, beats) and suggests updates; each is a card the writer
// accepts or rejects. Nothing changes until it's accepted. Changes flow one way:
// script → story, never story → script.
import type { Story } from './types';

export type UpdKind = 'logline' | 'spine' | 'movement' | 'beat' | 'beat-add' | 'beat-cut';
export interface StoryUpdate {
  id: string; kind: UpdKind;
  key?: string; // spine: which line ("GARY WANTS")
  n?: number; // movement number, or the beat's number (for beat-add, the beat it goes after)
  field?: 'title' | 'summary' | 'feel'; // movement
  now: string; // what the story says now (for a new beat: '')
  text: string; // what it would say (for a cut: '')
  why: string;
  state: 'pending' | 'accepted' | 'rejected';
}
export interface StoryCheck { at: number; summary: string; conflicts: string[]; items: StoryUpdate[] }

// Which stage an update belongs to.
export const stageOfUpdate = (u: StoryUpdate) => (u.kind === 'logline' || u.kind === 'spine' ? 'spine' : u.kind === 'movement' ? 'movements' : 'beats');

const allBeats = (st: Story) => st.movements.flatMap((m, mi) => (m.beats || []).map((b) => ({ b, m: mi })));
const beatByNum = (st: Story, n: number) => allBeats(st).find((x) => Number(x.b.n) === Number(n));
// A beat is found by its number, or by its text if the numbers have moved.
function findBeat(st: Story, n: number | undefined, text: string) {
  const byN = n != null ? beatByNum(st, n) : null;
  if (byN && (!text || byN.b.t === text)) return byN;
  return allBeats(st).find((x) => x.b.t === text) || byN || null;
}
function renumber(st: Story) { let k = 1; st.movements.forEach((m) => (m.beats || []).forEach((b) => { b.n = k++; })); }

// Turns Claude's answer into cards, checking each against the story. Ones that
// point at nothing, or change nothing, are dropped.
export function readCheck(st: Story, j: any, uid: () => string): StoryCheck {
  const items: StoryUpdate[] = [];
  const list = j && Array.isArray(j.updates) ? j.updates : [];
  for (const x of list) {
    if (!x || typeof x !== 'object') continue;
    const kind = String(x.kind || '') as UpdKind; const text = String(x.text || '').trim(); const why = String(x.why || '').trim();
    const base = { id: uid(), kind, why, state: 'pending' as const };
    if (kind === 'logline') { if (text && text !== st.logline) items.push({ ...base, now: st.logline || '', text }); }
    else if (kind === 'spine') { const s = (st.spine || []).find((y) => y.k.toLowerCase() === String(x.key || '').toLowerCase()); if (s && text && text !== s.v) items.push({ ...base, key: s.k, now: s.v, text }); }
    else if (kind === 'movement') { const m = st.movements[Number(x.n) - 1]; const f = ['title', 'summary', 'feel'].includes(x.field) ? x.field : 'summary'; if (m && text && text !== m[f]) items.push({ ...base, n: Number(x.n), field: f, now: String(m[f] || ''), text }); }
    else if (kind === 'beat') { const b = beatByNum(st, Number(x.n)); if (b && text && text !== b.b.t) items.push({ ...base, n: Number(x.n), now: b.b.t, text }); }
    else if (kind === 'beat-cut') { const b = beatByNum(st, Number(x.n)); if (b) items.push({ ...base, n: Number(x.n), now: b.b.t, text: '' }); }
    else if (kind === 'beat-add') { const after = Number(x.n) || 0; const b = after ? beatByNum(st, after) : null; if (text && (after === 0 || b)) items.push({ ...base, n: after, now: b ? b.b.t : '', text }); }
  }
  const conflicts = (j && Array.isArray(j.conflicts) ? j.conflicts : []).map((c) => String((c && c.text) || c || '').trim()).filter(Boolean);
  return { at: Date.now(), summary: String((j && j.summary) || '').trim(), conflicts, items };
}

// Applies one accepted update to the story. Returns false if what it pointed at
// is gone (the card is then marked rejected).
export function applyUpdate(st: Story, u: StoryUpdate): boolean {
  if (u.kind === 'logline') { st.logline = u.text; return true; }
  if (u.kind === 'spine') { const s = (st.spine || []).find((y) => y.k === u.key); if (!s) return false; s.v = u.text; return true; }
  if (u.kind === 'movement') { const m = st.movements[(u.n || 0) - 1]; if (!m) return false; m[u.field || 'summary'] = u.text; return true; }
  if (u.kind === 'beat') { const b = findBeat(st, u.n, u.now); if (!b) return false; b.b.t = u.text; return true; }
  if (u.kind === 'beat-cut') { const b = findBeat(st, u.n, u.now); if (!b) return false; const m = st.movements[b.m]; m.beats = m.beats.filter((x) => x !== b.b); renumber(st); return true; }
  if (u.kind === 'beat-add') {
    if (!u.n) { const m = st.movements[0]; if (!m) return false; m.beats = [{ n: 0, t: u.text }, ...(m.beats || [])]; renumber(st); return true; }
    const b = findBeat(st, u.n, u.now); if (!b) return false; const m = st.movements[b.m]; const i = m.beats.indexOf(b.b); m.beats.splice(i + 1, 0, { n: 0, t: u.text }); renumber(st); return true;
  }
  return false;
}

// How a card is labeled.
export function updateLabel(u: StoryUpdate) {
  if (u.kind === 'logline') return 'Logline';
  if (u.kind === 'spine') return u.key;
  if (u.kind === 'movement') return 'Movement ' + u.n + ' · ' + (u.field === 'title' ? 'title' : u.field === 'feel' ? 'audience feels' : 'summary');
  if (u.kind === 'beat') return 'Beat ' + u.n;
  if (u.kind === 'beat-cut') return 'Cut beat ' + u.n;
  return u.n ? 'New beat after ' + u.n : 'New first beat';
}

export const pendingUpdates = (st: Story, stage?: string) => (st.storyCheck ? st.storyCheck.items.filter((u) => u.state === 'pending' && (!stage || stageOfUpdate(u) === stage)) : []);
