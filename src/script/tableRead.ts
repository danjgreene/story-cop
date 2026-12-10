// The table read (Dec 10, 2026): the script as a list of lines to be read
// aloud, scene by scene. A narrator reads scene headings and action; each
// character reads their own speeches. Parentheticals aren't read: they're kept
// as direction for how the line is said. Transitions (CUT TO:) are skipped.
import { parseLines, speaker } from './parse';

export const NARRATOR = 'NARRATOR';
export interface ReadLine { id: string; who: string; text: string; from: number; to: number; dir?: string }
export interface ReadScene { n: number; heading: string; line: number; lines: ReadLine[] }

// "INT. BRANSON RESORT - SALES FLOOR - DAY" → "Interior. Branson resort, sales floor. Day."
export function speakHeading(h: string) {
  let s = h.trim().replace(/^\.\s*/, '');
  let lead = '';
  const m = /^(INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?)\s*/i.exec(s);
  if (m) { const k = m[1].toUpperCase().replace(/[.\s]/g, ''); lead = k === 'INT' ? 'Interior. ' : k === 'EXT' ? 'Exterior. ' : k === 'EST' ? 'Establishing. ' : 'Interior, exterior. '; s = s.slice(m[0].length); }
  const parts = s.split(/\s+[-–—]+\s+/).map((x) => x.trim()).filter(Boolean);
  const lower = (x: string) => x.toLowerCase().replace(/(^|[\s(])([a-z])/g, (_a, b, c) => b + c.toUpperCase());
  const last = parts.length > 1 && /^(DAY|NIGHT|MORNING|EVENING|DUSK|DAWN|LATER|CONTINUOUS|SAME|MOMENTS LATER|SUNSET|SUNRISE|AFTERNOON)$/i.test(parts[parts.length - 1]) ? parts.pop() : '';
  return (lead + parts.map(lower).join(', ') + '.' + (last ? ' ' + lower(last) + '.' : '')).replace(/\.\./g, '.');
}

// Long action is split at sentence ends so no line passes the voice's limit.
function chunks(text: string, max = 1500): string[] {
  const t = text.replace(/\s*\n\s*/g, ' ').trim(); if (t.length <= max) return t ? [t] : [];
  const out: string[] = []; let buf = '';
  t.split(/(?<=[.!?…])\s+/).forEach((s) => { if (buf && (buf + ' ' + s).length > max) { out.push(buf); buf = s; } else buf = buf ? buf + ' ' + s : s; });
  if (buf) out.push(buf);
  return out.flatMap((c) => (c.length > max ? c.match(new RegExp('.{1,' + max + '}(\\s|$)', 'g')) || [c] : [c])).map((c) => c.trim()).filter(Boolean);
}

export function readingOf(script: string): ReadScene[] {
  const els = parseLines(script || '');
  const scenes: ReadScene[] = []; let curS: ReadScene | null = null;
  const push = (l: ReadLine) => { if (!curS) { curS = { n: 0, heading: 'Opening', line: l.from, lines: [] }; scenes.push(curS); } curS.lines.push(l); };
  for (let k = 0; k < els.length; k++) {
    const e = els[k];
    if (e.t === 'scene') { curS = { n: scenes.filter((s) => s.n > 0).length + 1, heading: e.x, line: e.from, lines: [] }; scenes.push(curS); curS.lines.push({ id: 'L' + e.from, who: NARRATOR, text: speakHeading(e.x), from: e.from, to: e.to }); continue; }
    if (e.t === 'action' || e.t === 'center') { chunks(e.x).forEach((c, i) => push({ id: 'L' + e.from + (i ? '-' + i : ''), who: NARRATOR, text: c, from: e.from, to: e.to })); continue; }
    if (e.t === 'char') {
      const who = speaker(e.x); const ext = /\((.*)\)/.exec(e.x.replace(/\^$/, '')); const said: string[] = []; const dirs: string[] = []; let to = e.to;
      if (ext) dirs.push(ext[1]);
      while (k + 1 < els.length && (els[k + 1].t === 'dial' || els[k + 1].t === 'paren')) { const d = els[++k]; to = d.to; if (d.t === 'paren') dirs.push(d.x.replace(/^\(|\)$/g, '')); else said.push(d.x); }
      const text = said.join(' ').trim(); if (!text) continue;
      chunks(text).forEach((c, i) => push({ id: 'L' + e.from + (i ? '-' + i : ''), who, text: c, from: e.from, to, ...(dirs.length ? { dir: dirs.join('; ') } : {}) }));
    }
  }
  return scenes.filter((s) => s.lines.length);
}

// ---- casting ----
export interface Part { voice: string; rate: number }
export interface Cast { narrator: Part; chars: Record<string, Part> }
const ORDER = ['buttery', 'glassy', 'airy'];
const RATES = [1, 0.92, 1.08, 0.86, 1.14];

// Everyone who speaks, most lines first.
export function speakers(scenes: ReadScene[]): string[] {
  const n: Record<string, number> = {};
  scenes.forEach((s) => s.lines.forEach((l) => { if (l.who !== NARRATOR) n[l.who] = (n[l.who] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
}
// The narrator gets the round voice; the speakers take the other three in turn,
// most lines first, and anyone sharing a voice gets a different pace. Parts the
// writer already set are kept unless fresh is true.
export function autoCast(names: string[], old?: Cast | null, fresh = false): Cast {
  const keep = fresh ? null : old;
  const cast: Cast = { narrator: keep && keep.narrator ? keep.narrator : { voice: 'rounded', rate: 1 }, chars: {} };
  names.forEach((name, i) => {
    cast.chars[name] = keep && keep.chars && keep.chars[name] ? keep.chars[name] : { voice: ORDER[i % ORDER.length], rate: RATES[Math.floor(i / ORDER.length) % RATES.length] };
  });
  return cast;
}
export const partOf = (cast: Cast, who: string): Part => (who === NARRATOR ? cast.narrator : cast.chars[who]) || cast.narrator;

// ---- direction ----
// Claude may only reshape a line's punctuation (pauses, breaks, emphasis), never
// its words, and set its pace. A line whose words changed keeps the original.
const words = (s: string) => (s.toLowerCase().match(/[a-z0-9]+(?:['’][a-z0-9]+)*/g) || []).join(' ').replace(/’/g, '\'');
export interface Directed { id: string; text: string; rate: number }
export function applyDirection(lines: ReadLine[], answer: any): Directed[] {
  const got: Record<string, any> = {};
  (answer && Array.isArray(answer.lines) ? answer.lines : []).forEach((x) => { if (x && x.id) got[String(x.id)] = x; });
  return lines.map((l) => {
    const d = got[l.id]; const text = d && typeof d.text === 'string' && words(d.text) === words(l.text) ? d.text.trim() : l.text;
    const r = d ? Number(d.rate) : 1;
    return { id: l.id, text, rate: r >= 0.7 && r <= 1.4 ? r : 1 };
  });
}

// ---- the voice script export (Dec 10, 2026) ----
// For an outside AI voice service: every line with its speaker, the delivery
// notes (the script's parentheticals and Claude's pace), as a text file to
// upload or a spreadsheet (CSV). The app never talks to that service.
export interface VoiceRow { scene: number; heading: string; who: string; text: string; notes: string; rate: number }
export const paceWord = (r: number) => (r <= 0.9 ? 'slowly' : r < 0.97 ? 'a little slower' : r >= 1.12 ? 'quickly' : r > 1.04 ? 'a little faster' : '');

export function voiceRows(scenes: ReadScene[], directed: Record<string, Directed> = {}): VoiceRow[] {
  return scenes.flatMap((s) => s.lines.map((l) => {
    const d = directed[l.id]; const rate = d ? d.rate : 1;
    const notes = [l.dir || '', paceWord(rate)].filter(Boolean).join('; ');
    return { scene: s.n, heading: s.heading, who: l.who, text: d ? d.text : l.text, notes, rate };
  }));
}

export function voiceScriptText(o: { title: string; author?: string; rows: VoiceRow[]; notes: boolean; directed: boolean; date?: string }): string {
  const count: Record<string, number> = {}; o.rows.forEach((r) => { count[r.who] = (count[r.who] || 0) + 1; });
  const parts = Object.keys(count).sort((a, b) => (a === NARRATOR ? -1 : b === NARRATOR ? 1 : count[b] - count[a]));
  const out: string[] = [
    o.title.toUpperCase() + ' — voice script',
    o.author ? 'Written by ' + o.author : '',
    'Made with Story COP' + (o.date ? ', ' + o.date : '') + '. One line per speaker turn, as SPEAKER: text.' + (o.notes ? ' Delivery notes in [brackets] come from the script’s parentheticals' + (o.directed ? ' and Claude’s direction' : '') + '; remove them if your voice tool reads them aloud.' : ''),
    '', 'PARTS',
    ...parts.map((p) => p + (p === NARRATOR ? ' (scene headings and action)' : '') + ' — ' + count[p] + (count[p] === 1 ? ' line' : ' lines')),
  ].filter((x, i) => x !== '' || i > 2);
  let scene = -1;
  o.rows.forEach((r) => {
    if (r.scene !== scene) { scene = r.scene; out.push('', '', r.scene ? 'SCENE ' + r.scene + '. ' + r.heading : 'OPENING', ''); }
    out.push(r.who + ': ' + (o.notes && r.notes ? '[' + r.notes + '] ' : '') + r.text);
  });
  return out.join('\n').replace(/\n{4,}/g, '\n\n\n') + '\n';
}

const csvCell = (x: any) => { const s = String(x ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function voiceScriptCSV(rows: VoiceRow[]): string {
  return ['Scene,Heading,Speaker,Line,Delivery,Pace', ...rows.map((r) => [r.scene, r.heading, r.who, r.text, r.notes, r.rate.toFixed(2)].map(csvCell).join(','))].join('\r\n') + '\r\n';
}
