// AI revisions in the script, as tracked changes (Dec 8, 2026: docs/ux-plan.md,
// step 6). The editor's answer is a list of edits ("find this, put that"). They
// are shown in the script, struck through and highlighted, and nothing changes
// until the writer accepts each one (or all of them). The pending revision is
// saved with the story, so closing the page doesn't lose it.
import type { Story } from './types';
import { saveDB, cur } from './db';
import { mutate } from './store';
import { uid } from '../util/id';
import { render } from '../ui/refresh';

export interface Edit { id: string; find: string; replace: string; why: string; at: number; state: 'pending' | 'accepted' | 'rejected' }
export interface Revision {
  note: string; where: string; summary: string; edits: Edit[]; dropped: number;
  // From a plan (Dec 9, 2026): the plan's items, and what changed in each scene.
  items?: { k: number; title: string }[];
  scenes?: { n: number; text: string }[];
}

// Every place `find` occurs in `text`.
function hits(text: string, find: string): number[] { const out = []; if (!find) return out; let i = text.indexOf(find); while (i >= 0) { out.push(i); i = text.indexOf(find, i + 1); } return out; }

// Where an edit is in the script now: the occurrence nearest where it was.
export function locate(text: string, e: Edit): number { const hs = hits(text, e.find); if (!hs.length) return -1; return hs.reduce((b, x) => (Math.abs(x - e.at) < Math.abs(b - e.at) ? x : b), hs[0]); }

// Turn the editor's answer into edits that can really be applied to the passage
// (from..to in the script). Edits whose text isn't there, or that overlap an
// earlier one, are dropped and counted.
export function makeRevision(script: string, from: number, to: number, note: string, where: string, j: any): Revision {
  const passage = script.slice(from, to); const edits: Edit[] = []; let dropped = 0;
  const taken: [number, number][] = [];
  for (const raw of (j && j.edits) || []) {
    if (!raw || typeof raw.find !== 'string') { dropped++; continue; }
    let find = raw.find.replace(/\r/g, ''); const replace = String(raw.replace ?? '').replace(/\r/g, '').replace(/^```[a-z]*\n?/i, '').replace(/```\s*$/, '');
    let i = passage.indexOf(find);
    if (i < 0 && find.trim()) { find = find.trim(); i = passage.indexOf(find); } // forgive stray blank lines at the edges
    if (!find || i < 0 || find === replace) { dropped++; continue; }
    const a = from + i, b = a + find.length;
    if (taken.some(([x, y]) => a < y && b > x)) { dropped++; continue; }
    taken.push([a, b]);
    edits.push({ id: uid(), find, replace, why: String(raw.why || ''), at: a, state: 'pending' });
  }
  edits.sort((x, y) => x.at - y.at);
  return { note, where, summary: String((j && j.summary) || ''), edits, dropped };
}

export const pending = (st: Story) => (st && st.revision ? st.revision.edits.filter((e) => e.state === 'pending') : []);

// When nothing is left to decide, the revision is noted in the conversation and put away.
function finish(s: Story) {
  const r = s.revision; if (!r || r.edits.some((e) => e.state === 'pending')) return;
  const n = r.edits.filter((e) => e.state === 'accepted').length;
  const plan = [...s.chat].reverse().find((m) => m.planDone && !m.planResult); if (plan) plan.planResult = { accepted: n, of: r.edits.length }; // shown on the exchange (Dec 9, 2026)
  s.chat.push({ who: 'system', at: Date.now(), text: 'Script revision "' + r.note + '" (' + r.where + '): accepted ' + n + ' of ' + r.edits.length + (r.edits.length === 1 ? ' change' : ' changes') + '.' + (n ? ' Undo or History can take them back.' : '') });
  delete s.revision;
  if (n) { s.scriptChanged = true; roundDone = true; } // the story is checked against it (Dec 10, 2026)
}
// Called once a round of script changes is decided with at least one accepted.
let roundDone = false; let onRound: (() => void) | null = null;
export function onRevisionRound(fn: () => void) { onRound = fn; }
function fireRound() { if (roundDone) { roundDone = false; if (onRound) setTimeout(onRound, 0); } }

function apply(s: Story, e: Edit): boolean {
  const i = locate(s.script || '', e); if (i < 0) { e.state = 'rejected'; return false; }
  const delta = e.replace.length - e.find.length;
  s.script = s.script.slice(0, i) + e.replace + s.script.slice(i + e.find.length);
  e.state = 'accepted';
  s.revision.edits.forEach((o) => { if (o !== e && o.at > i) o.at += delta; });
  return true;
}

export function acceptEdit(id: string) {
  const st = cur(); const e = st && st.revision && st.revision.edits.find((x) => x.id === id); if (!e || e.state !== 'pending') return;
  mutate('Accepted a script change' + (e.why ? ': ' + e.why : ''), (s) => { const live = s.revision.edits.find((x) => x.id === id); apply(s, live); finish(s); });
  fireRound();
}
export function rejectEdit(id: string) {
  const st = cur(); const e = st && st.revision && st.revision.edits.find((x) => x.id === id); if (!e || e.state !== 'pending') return;
  e.state = 'rejected'; finish(st); saveDB(); render();
  fireRound();
}
export function acceptAll() {
  const st = cur(); if (!pending(st).length) return;
  mutate('Accepted script revision: ' + st.revision.note, (s) => {
    // From the end of the script backwards, so earlier positions stay right.
    s.revision.edits.filter((e) => e.state === 'pending').sort((a, b) => b.at - a.at).forEach((e) => apply(s, e));
    finish(s);
  });
  fireRound();
}
export function rejectAll() {
  const st = cur(); if (!st || !st.revision) return;
  st.revision.edits.forEach((e) => { if (e.state === 'pending') e.state = 'rejected'; }); finish(st); saveDB(); render();
  fireRound();
}

// Accept or reject a group of changes at once, such as everything for one plan
// item (Dec 9, 2026).
export function acceptSome(ids: string[], label: string) {
  const st = cur(); if (!st || !st.revision) return;
  const want = new Set(ids.filter((id) => st.revision.edits.some((e) => e.id === id && e.state === 'pending'))); if (!want.size) return;
  mutate('Accepted script changes: ' + label, (s) => {
    s.revision.edits.filter((e) => want.has(e.id) && e.state === 'pending').sort((a, b) => b.at - a.at).forEach((e) => apply(s, e));
    finish(s);
  });
  fireRound();
}
export function rejectSome(ids: string[]) {
  const st = cur(); if (!st || !st.revision) return;
  st.revision.edits.forEach((e) => { if (ids.includes(e.id) && e.state === 'pending') e.state = 'rejected'; }); finish(st); saveDB(); render();
  fireRound();
}
