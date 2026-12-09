// The script, element by element, with where each element sits in the text
// (Dec 8, 2026: stage 7, docs/ux-plan.md step 5). This follows parseFountain()
// and layoutPages() in src/export exactly, so the screen shows the same elements
// and the same page breaks as the PDF; tests/script-parse.test.ts checks that.
import { LAY, ASCII, wrapText } from '../export/pdf';

export interface El { t: string; x: string; from: number; to: number } // from/to: first and last line (0-based)

export function parseLines(txt: string): El[] {
  const L = String(txt).replace(/\r/g, '').split('\n'); const out: El[] = []; let i = 0;
  const isScene = (s) => /^(\.(?!\.)|(INT|EXT|EST|INT\.?\/EXT|I\/E)[\.\s])/i.test(s);
  const isTrans = (s) => /^[A-Z0-9 .\-']+TO:$/.test(s) || (/^>/.test(s) && !/<$/.test(s));
  const isChar = (s) => (/^@/.test(s)) || (/^[A-Z0-9][A-Z0-9 .\-'’#&]*(\s*\(.*\))?\s*\^?$/.test(s) && /[A-Z]/.test(s) && s.length < 42);
  const clean = (s) => s.replace(/\*{1,3}|(^|\s)_|_(\s|$)/g, '$1$2');
  while (i < L.length) {
    const s = L[i].trim(); if (!s) { i++; continue; }
    const prevBlank = i === 0 || !L[i - 1].trim(); const nextBlank = !L[i + 1] || !L[i + 1].trim();
    if (prevBlank && isScene(s)) { out.push({ t: 'scene', x: s.replace(/^\./, '').toUpperCase(), from: i, to: i }); i++; continue; }
    if (/^>.*<$/.test(s)) { out.push({ t: 'center', x: clean(s.replace(/^>\s*|\s*<$/g, '')), from: i, to: i }); i++; continue; }
    if (prevBlank && nextBlank && isTrans(s)) { out.push({ t: 'trans', x: s.replace(/^>\s*/, ''), from: i, to: i }); i++; continue; }
    if (prevBlank && !nextBlank && isChar(s)) {
      out.push({ t: 'char', x: s.replace(/^@/, ''), from: i, to: i }); i++;
      while (i < L.length && L[i].trim()) { const d = L[i].trim(); out.push({ t: /^\(.*\)$/.test(d) ? 'paren' : 'dial', x: clean(d), from: i, to: i }); i++; }
      continue;
    }
    const buf = [], from = i; while (i < L.length && L[i].trim()) { buf.push(clean(L[i].trim().replace(/^!/, ''))); i++; }
    out.push({ t: 'action', x: buf.join('\n'), from, to: i - 1 });
  }
  return out;
}

// The line each page starts on, page 1 first. Same rules as layoutPages().
export function pageStarts(els: El[]): number[] {
  const starts: number[] = []; let line = 0, started = false; const MAX = 54;
  const np = (at: number) => { starts.push(at); line = 0; };
  for (let k = 0; k < els.length;) {
    const group = [els[k]]; if (els[k].t === 'char') { let j = k + 1; while (j < els.length && (els[j].t === 'dial' || els[j].t === 'paren')) group.push(els[j++]); }
    const rows: number[] = []; // the source line of each printed row
    group.forEach((g) => { const Ly = LAY[g.t] || LAY.action; const parts = g.t === 'action' ? g.x.split('\n') : [g.x];
      parts.forEach((p, pi) => { wrapText(ASCII(Ly.up ? p.toUpperCase() : p), Ly.w).forEach(() => rows.push(g.from + pi)); }); });
    if (!started) { starts.push(rows[0] ?? 0); started = true; }
    if (line > 0 && line + rows.length + 1 > MAX && rows.length <= MAX) np(rows[0]);
    if (line > 0) line++;
    rows.forEach((r) => { if (line >= MAX) np(r); line++; });
    k += group.length;
  }
  return starts;
}

export const pageOfLine = (starts: number[], ln: number) => { let p = 1; starts.forEach((s, i) => { if (s <= ln) p = i + 1; }); return p; };

// A speaker's name without extensions: "GARY (V.O.)" → "GARY".
export const speaker = (x: string) => x.replace(/\^$/, '').replace(/\s*\(.*\)\s*$/, '').trim().toUpperCase();

export interface SceneInfo { n: number; heading: string; line: number; end: number; page: number }
export function scenesOf(els: El[], starts: number[], lastLine: number): SceneInfo[] {
  const sc = els.filter((e) => e.t === 'scene');
  return sc.map((e, i) => ({ n: i + 1, heading: e.x, line: e.from, end: i + 1 < sc.length ? sc[i + 1].from - 1 : lastLine, page: pageOfLine(starts, e.from) }));
}

export interface CharInfo { name: string; speeches: number[]; scenes: number }
export function charactersOf(els: El[], scenes: SceneInfo[]): CharInfo[] {
  const m: Record<string, CharInfo> = {}; const inScenes: Record<string, Set<number>> = {};
  els.forEach((e) => { if (e.t !== 'char') return; const n = speaker(e.x); if (!n) return;
    (m[n] = m[n] || { name: n, speeches: [], scenes: 0 }).speeches.push(e.from);
    const s = scenes.filter((x) => x.line <= e.from).pop(); (inScenes[n] = inScenes[n] || new Set()).add(s ? s.n : 0); });
  return Object.values(m).map((c) => ({ ...c, scenes: inScenes[c.name].size })).sort((a, b) => b.speeches.length - a.speeches.length || a.name.localeCompare(b.name));
}

// Every scene with its place in the text, by character (Dec 8, 2026): used to
// revise a script scene by scene.
export function sceneRanges(text: string) {
  const lines = String(text).split('\n'); const off: number[] = []; let p = 0;
  lines.forEach((l) => { off.push(p); p += l.length + 1; });
  const els = parseLines(text); const starts = pageStarts(els);
  return scenesOf(els, starts, lines.length - 1).map((s) => ({ n: s.n, heading: s.heading, page: s.page, from: off[s.line], to: off[s.end] + lines[s.end].length }));
}
