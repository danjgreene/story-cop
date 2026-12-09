// Seeing changes (Dec 8, 2026: docs/ux-plan.md, step 3).
// After every change, work out which parts of the story are new or rewritten
// (the spine, a movement, a beat, a scene, a movement's pages) so the screen can
// mark them "changed" until you've looked, and show a short notice with Undo.
// None of this is saved: it is only about this visit.
import type { Story } from '../story/types';
import { UI } from './state';

// A key names one part of the story: 'spine', 'mv:2', 'beat:14', 'scene:5', 'page:3'.
export const KEY_STAGE: Record<string, string> = { spine: 'spine', mv: 'movements', beat: 'beats', scene: 'scenes', page: 'pages' };
export const stageOf = (key: string) => KEY_STAGE[key.split(':')[0]];

const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);

export function diffKeys(before: Partial<Story>, after: Partial<Story>): string[] {
  const out: string[] = [];
  if (!before || !after) return out;
  if (before.logline !== after.logline || !same(before.spine, after.spine)) out.push('spine');
  const mvA = before.movements || [], mvB = after.movements || [];
  mvB.forEach((m, i) => { const o = mvA[i]; if (!o || o.title !== m.title || o.summary !== m.summary || o.time !== m.time || o.feel !== m.feel) out.push('mv:' + (i + 1)); });
  const beats = (s: Partial<Story>) => { const r: Record<string, string> = {}; (s.movements || []).forEach((m) => (m.beats || []).forEach((b) => { r[b.n] = b.t; })); return r; };
  const bA = beats(before), bB = beats(after);
  Object.keys(bB).forEach((n) => { if (bA[n] !== bB[n]) out.push('beat:' + n); });
  const scA: Record<string, any> = {}; (before.scenes || []).forEach((s) => { scA[s.n] = s; });
  (after.scenes || []).forEach((s) => { if (!same(scA[s.n], s)) out.push('scene:' + s.n); });
  const pA = before.pages || {}, pB = after.pages || {};
  Object.keys(pB).forEach((m) => { if (pA[m] !== pB[m]) out.push('page:' + m); });
  return out;
}

// Called by mutate() and undo() with the story before and after.
export function noteChange(label: string, before: Partial<Story>, after: Partial<Story>, canUndo = true) {
  const keys = diffKeys(before, after);
  const set = new Set(UI.changed || []); keys.forEach((k) => set.add(k));
  UI.changed = [...set];
  const id = (UI.notice ? UI.notice.id : 0) + 1;
  UI.notice = { id, label, keys, canUndo };
  // The notice fades after a while; History keeps the record.
  setTimeout(() => { if (UI.notice && UI.notice.id === id) { UI.notice = null; import('./refresh').then((m) => m.render()); } }, 9000);
}

export const isChanged = (key: string) => (UI.changed || []).includes(key) || (UI.flash || []).includes(key);
export const stageHasChanges = (stage: string) => (UI.changed || []).some((k) => stageOf(k) === stage);
// Leaving a stage counts as having seen its changes.
export function seen(stage: string) { UI.changed = (UI.changed || []).filter((k) => stageOf(k) !== stage); UI.flash = null; }

// "Beats 3, 9" in a reply → chips that jump to those beats.
export function affectChips(text: string): { label: string; stage: string; keys: string[] }[] {
  const out = [];
  const re = /\b(beats?|scenes?|movements?|pages?)\s+((?:\d+\s*(?:[–-]\s*\d+)?\s*(?:,|and|&)?\s*)+)/gi;
  let m;
  while ((m = re.exec(text || ''))) {
    const kind = m[1].toLowerCase().replace(/s$/, ''); const nums: number[] = [];
    m[2].replace(/(\d+)\s*(?:[–-]\s*(\d+))?/g, (_, a, b) => { const x = +a, y = b ? +b : x; for (let i = x; i <= y && i - x < 60; i++) nums.push(i); return ''; });
    if (!nums.length) continue;
    const prefix = kind === 'movement' ? 'mv' : kind;
    const label = kind[0].toUpperCase() + kind.slice(1) + (nums.length > 1 ? 's ' : ' ') + m[2].trim().replace(/[,&]\s*$|\s+and\s*$/i, '');
    out.push({ label, stage: KEY_STAGE[prefix], keys: nums.map((n) => prefix + ':' + n) });
  }
  return out;
}

// Jump to a stage and highlight some of its parts ("See it", reply chips).
export function showKeys(stage: string, keys: string[], go: (id: string) => void) {
  go(stage); UI.flash = keys; UI.mtab = 'story';
  import('./refresh').then((m) => { m.render(); const el = document.getElementById(keys[0] ? keys[0].replace(':', '-') : ''); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
}
