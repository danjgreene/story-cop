// The table read (Dec 10, 2026): the script read aloud, a voice for each
// character and a narrator for the rest. A bar docks above the script with
// Play/Pause, Stop, where to start, and the Cast (a voice and pace for each
// part). With "Directed by Claude" on, Claude directs each scene first,
// shaping each line's punctuation and pace; the words never change.
import type { Story } from '../story/types';
import { cur, saveDB } from '../story/db';
import { ask } from '../ai/client';
import { tableReadPrompt, TABLE_READ_LINES } from '../ai/prompts';
import { getVoice, VOICES, type Line, type Voice } from '../platform/voice';
import { readingOf, speakers, autoCast, partOf, applyDirection, voiceRows, voiceScriptText, voiceScriptCSV, NARRATOR, type ReadScene, type ReadLine, type Cast, type Directed } from '../script/tableRead';
import { saveFile } from '../platform/files';
import { showReading, currentLine, onPointerLine } from './scriptEditor';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';

const PACES: [number, string][] = [[0.86, 'Slowest'], [0.92, 'Slower'], [1, 'Normal'], [1.08, 'Faster'], [1.14, 'Fastest']];
const R = () => (UI.read = UI.read || { open: false, state: 'idle', direct: true });

export function castOf(st: Story): Cast {
  const names = speakers(readingOf(st.script || ''));
  const c = autoCast(names, st.cast as Cast);
  if (JSON.stringify(c) !== JSON.stringify(st.cast)) { st.cast = c; saveDB(); }
  return c;
}

// Directions are kept for this visit, so playing a scene again starts at once.
const directed = new Map<string, Promise<{ id: string; text: string; rate: number }[]>>();
function direct(sc: ReadScene, on: boolean) {
  const plain = () => sc.lines.map((l) => ({ id: l.id, text: l.text, rate: 1 }));
  if (!on) return Promise.resolve(plain());
  const key = sc.heading + '\n' + sc.lines.map((l) => l.id + l.who + (l.dir || '') + l.text).join('\n');
  if (!directed.has(key)) {
    const list = sc.lines.map((l) => l.id + ' | ' + l.who + ' | ' + (l.dir || '') + ' | ' + l.text).join('\n');
    directed.set(key, ask(tableReadPrompt(sc.heading, list), TABLE_READ_LINES).then((j) => applyDirection(sc.lines, j))
      .catch((e) => { directed.delete(key); R().msg = e && e.code === 'unavailable' ? 'Claude isn’t available here, so the scenes are read as written.' : 'Claude couldn’t direct scene ' + sc.n + ', so it’s read as written.'; updateBar(); return plain(); }));
  }
  return directed.get(key);
}

let gen = 0; let byId: Record<string, ReadLine & { scene: number; idx: number }> = {}; let total = 0;
let voice: Voice | null = null; let startedAt = 0;

async function ready(): Promise<Voice | null> {
  if (voice) return voice;
  const v = await getVoice(); if (!v) return null;
  voice = v;
  v.onLine((id) => { const l = byId[id]; if (!l) return; const r = R(); r.scene = l.scene; r.who = l.who; r.pos = l.idx; r.line = l.from; r.state = 'speaking'; showReading(l.from, l.to); updateBar(); });
  v.onState((state, reason) => {
    const r = R();
    if (state === 'paused') { r.state = 'paused'; render(); }
    else if (state === 'speaking' && r.state !== 'speaking') { r.state = 'speaking'; updateBar(); }
    // A jump replaces the reading ("replaced"), and the voices go quiet between
    // scenes while the next is being directed ("completed" before the end):
    // neither is the end. Anything else that ends it is (Dec 10, 2026).
    else if (state === 'idle' && r.state !== 'idle' && reason !== 'replaced' && Date.now() - startedAt > 800 && (reason !== 'completed' || r.finished)) {
      finish(reason === 'completed' ? 'The end.' : reason === 'viewer_stopped' || reason === 'stopped' ? 'Stopped.' : reason === 'time_limit' ? 'Paused too long, so the reading ended. Press Play to pick up again.' : reason === 'hidden' ? 'Stopped when the page was hidden. Press Play to pick up again.' : reason === 'interrupted' ? 'Stopped for the microphone. Press Play to pick up again.' : reason === 'rate_limited' ? 'The voices need a short rest. Try again in a minute.' : reason === 'not_granted' ? 'Reading aloud is turned off for this page (Permissions menu).' : 'The voice stopped unexpectedly. Press Play to pick up again.');
    }
  });
  return v;
}

// After Stop, Play picks up at the line you stopped on; after the end, at the
// scene your cursor is in.
function finish(msg: string) { gen++; const r = R(); const end = msg === 'The end.'; r.from = end ? undefined : r.scene || r.from; r.fromLine = end ? undefined : r.line; r.state = 'idle'; r.finished = false; if (msg) r.msg = msg; showReading(null, null); render(); }

// Where to start: a script line (a click in the script, or where you stopped),
// else a scene (From), else the scene your cursor is in.
export async function play(at: { scene?: number; line?: number } = {}) {
  const st = cur(); if (!st || st.script == null) return;
  const r = R(); r.msg = ''; const v = await ready();
  if (!v) { r.msg = 'Voices aren’t available in this browser. Open Story COP inside Claude on a computer to hear the table read.'; render(); return; }
  const my = ++gen; startedAt = Date.now(); const cast = castOf(st);
  const scenes = readingOf(st.script);
  byId = {}; total = 0; scenes.forEach((s) => s.lines.forEach((l) => { byId[l.id] = { ...l, scene: s.n, idx: total++ }; }));
  const line = at.line ?? (at.scene == null ? r.fromLine : undefined);
  let start: number, skip = 0;
  if (line != null) {
    start = Math.max(0, scenes.findIndex((s, i) => i === scenes.length - 1 || scenes[i + 1].line > line));
    skip = Math.max(0, scenes[start].lines.findIndex((l) => l.to >= line));
  } else {
    const n = at.scene ?? r.from ?? sceneAt(scenes, currentLine());
    start = Math.max(0, scenes.findIndex((s) => s.n >= n));
  }
  r.fromLine = undefined;
  const first = scenes[start] && scenes[start].lines[skip];
  r.state = 'directing'; r.scene = scenes[start] ? scenes[start].n : 1; r.who = ''; r.finished = false; r.pos = first ? byId[first.id].idx : 0; r.total = total; render();
  const toLines = (sc: ReadScene, d: { id: string; text: string; rate: number }[]): Line[] => d.map((x, i) => { const p = partOf(cast, sc.lines[i].who); return { id: x.id, text: x.text, voice: p.voice, rate: Math.max(0.7, Math.min(1.5, p.rate * x.rate)) }; });
  const said: Promise<void>[] = [];
  try {
    let next = direct(scenes[start], !!r.direct);
    for (let k = start; k < scenes.length; k++) {
      const d = await next; if (my !== gen) return;
      if (k + 1 < scenes.length) next = direct(scenes[k + 1], !!r.direct);
      const lines = toLines(scenes[k], d).slice(k === start ? skip : 0);
      // The voices hold at most 100 waiting lines, so a scene goes over in
      // blocks of up to 40, with about one block queued ahead of the one playing.
      for (let b = 0; b < lines.length; b += 40) {
        said.push(said.length === 0 ? v.speak(lines.slice(b, b + 40)) : v.add(lines.slice(b, b + 40)));
        if (said.length === 1 && r.state === 'directing') { r.state = 'speaking'; render(); }
        if (said.length > 1) await said[said.length - 2]; if (my !== gen) return;
      }
    }
    r.finished = true;
    await said[said.length - 1];
    if (my === gen) finish('The end.');
  } catch (e) {
    if (my !== gen) return;
    const code = e && e.code;
    finish(code === 'busy' ? 'Stop dictating first, then press Play.' : code === 'rate_limited' ? 'The voices need a short rest. Try again in a minute.' : code === 'not_granted' ? 'Voices are turned off for this page.' : '');
  }
}
const sceneAt = (scenes: ReadScene[], line: number) => { const s = scenes.filter((x) => x.line <= line).pop(); return s ? s.n : 1; };

// A click in the script while it's being read jumps the reading there; while
// stopped, it sets where Play starts (Dec 10, 2026).
onPointerLine((line) => {
  const r = UI.read; if (!r || !r.open) return;
  if (r.state !== 'idle') { play({ line }); return; }
  r.from = undefined; r.fromLine = line;
  const st = cur(); const sel = document.querySelector('.tr-from') as HTMLSelectElement;
  if (st && sel) sel.value = String(sceneAt(readingOf(st.script || ''), line));
});

// Clicking the progress bar jumps to that point in the script.
function seek(e: MouseEvent) {
  const st = cur(); if (!st) return; const el = e.currentTarget as HTMLElement; const box = el.getBoundingClientRect();
  const f = Math.max(0, Math.min(0.999, (e.clientX - box.left) / (box.width || 1)));
  const all = readingOf(st.script || '').flatMap((s) => s.lines); const l = all[Math.floor(f * all.length)]; if (!l) return;
  play({ line: l.from });
}

export function stopRead() { if (R().state === 'idle') return; if (voice) voice.stop(); finish('Stopped.'); }
function pauseRead() { if (!voice) return; voice.pause(); R().state = 'paused'; render(); }
function resumeRead() { if (!voice) return; voice.resume(); R().state = 'speaking'; render(); }

export function toggleRead() { const r = R(); if (r.open) { stopRead(); r.open = false; } else r.open = true; render(); }

// Updates the "Now reading" line without redrawing the page.
function updateBar() {
  const el = document.querySelector('.tr-now'); if (el) el.textContent = nowText();
  const m = document.querySelector('.tr-msg'); if (m) m.textContent = R().msg || '';
  const f = document.querySelector('.tr-fill') as HTMLElement; const t = document.querySelector('.tr-where');
  if (f || t) { const st = cur(); const g = st ? gauge(st) : null; if (g && f) f.style.width = g.pct + '%'; if (g && t) t.textContent = g.text; }
}

// Overall progress (Dec 10, 2026): how far through the whole script, which
// scene of how many, and about how long is left (at about 150 words a minute).
let gaugeKey = '', gaugeData: { lines: ReadLine[]; cum: number[]; scenes: number } | null = null;
function gauge(st: Story) {
  const key = st.id + ':' + (st.script || '').length;
  if (key !== gaugeKey || !gaugeData) {
    const sc = readingOf(st.script || ''); const lines = sc.flatMap((x) => x.lines); const cum: number[] = []; let w = 0;
    lines.forEach((l) => { cum.push(w); w += l.text.split(/\s+/).length; }); cum.push(w);
    gaugeKey = key; gaugeData = { lines, cum, scenes: sc.filter((x) => x.n > 0).length };
  }
  const r = R(); const d = gaugeData; const n = d.lines.length || 1;
  let i = r.pos;
  if (i == null) { const ln = r.fromLine ?? (r.from != null ? (readingOf(st.script || '').find((x) => x.n >= r.from) || { line: 0 }).line : null); i = ln == null ? 0 : Math.max(0, d.lines.findIndex((l) => l.to >= ln)); }
  const total = d.cum[d.cum.length - 1] || 1; const left = Math.max(0, total - d.cum[Math.min(i, n)]);
  const mins = Math.round(left / 150);
  const pct = Math.round((d.cum[Math.min(i, n)] / total) * 1000) / 10;
  const scene = r.scene || (d.lines[i] ? (Object.values(byId).find((x) => x.id === d.lines[i].id) || { scene: 0 }).scene : 0);
  return { pct, text: (scene ? 'Scene ' + scene + ' of ' + d.scenes + ' · ' : '') + Math.round(pct) + '% · ' + (mins >= 60 ? Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min' : Math.max(1, mins) + ' min') + ' left' };
}
function nowText() {
  const r = R();
  if (r.state === 'directing') return 'Directing scene ' + r.scene + '…';
  if (r.state === 'speaking' || r.state === 'paused') return (r.state === 'paused' ? 'Paused · ' : '') + 'Scene ' + r.scene + (r.who ? ' · ' + (r.who === NARRATOR ? 'Narrator' : r.who) : '');
  return '';
}

function sel(label: string, value: string, opts: [string, string][], onchange: (v: string) => void, attrs: any = {}) {
  return h('select', { 'aria-label': label, onchange: (e) => onchange(e.target.value), ...attrs }, opts.map(([v, l]) => { const o = h('option', { value: v }, l) as HTMLOptionElement; if (v === value) o.selected = true; return o; }));
}

function castPanel(st: Story) {
  const cast = castOf(st); const names = Object.keys(cast.chars);
  const r = R(); const reading = r.state !== 'idle';
  const first = (who: string) => { for (const s of readingOf(st.script || '')) for (const l of s.lines) if (l.who === who) return l.text; return ''; };
  const set = (who: string, k: 'voice' | 'rate', v: any) => { const p: any = who === NARRATOR ? cast.narrator : cast.chars[who]; p[k] = v; st.cast = cast; saveDB(); render(); };
  const tryIt = async (who: string) => { const v = await ready(); if (!v) { R().msg = 'Voices aren’t available in this browser.'; render(); return; } const p = partOf(cast, who); const t = (first(who) || 'This is how I sound.').slice(0, 240); v.speak([{ text: t, voice: p.voice, rate: p.rate }]).catch(() => {}); };
  const row = (who: string) => { const p = partOf(cast, who);
    return h('div', { class: 'tr-castrow' },
      h('span', { class: 'tr-name' }, who === NARRATOR ? 'Narrator' : who),
      sel('Voice for ' + who, p.voice, VOICES, (v) => set(who, 'voice', v)),
      sel('Pace for ' + who, String(PACES.reduce((a, b) => (Math.abs(b[0] - p.rate) < Math.abs(a[0] - p.rate) ? b : a))[0]), PACES.map(([v, l]) => [String(v), l]), (v) => set(who, 'rate', Number(v))),
      h('button', { type: 'button', class: 'btn sm', disabled: reading, title: reading ? 'Stop the reading to try a voice' : 'Hear a line in this voice', onclick: () => tryIt(who) }, 'Try')); };
  return h('div', { class: 'tr-cast' },
    h('div', { class: 'row', style: 'justify-content:space-between' },
      h('span', { class: 'small muted' }, 'Each part’s voice and pace. ' + (voice && voice.kind === 'browser' ? 'This browser has no Claude voices, so it uses its own (they sound robotic).' : 'There are four voices, so some parts share one; give them different paces.')),
      h('button', { type: 'button', class: 'link grey small', onclick: () => { st.cast = autoCast(names, null, true); saveDB(); render(); } }, 'Recast automatically')),
    h('div', { class: 'tr-castlist' }, [NARRATOR, ...names].map(row)));
}

// Export a voice script (Dec 10, 2026): the whole reading as a text file or a
// spreadsheet, for an outside AI voice service to turn into an MP3. With
// "Directed by Claude" on, every scene is directed first (three at a time).
let expGen = 0;
async function exportVoice(kind: 'txt' | 'csv') {
  const st = cur(); if (!st || st.script == null) return;
  const r = R(); const my = ++expGen; const scenes = readingOf(st.script); const got: Record<string, Directed> = {};
  if (r.direct) {
    r.exporting = true; let done = 0; render();
    const say = () => { r.msg = 'Directing the voice script: ' + done + ' of ' + scenes.length + ' scenes…'; updateBar(); };
    say();
    let i = 0;
    const worker = async () => { while (i < scenes.length && my === expGen) { const sc = scenes[i++]; (await direct(sc, true)).forEach((d) => { got[d.id] = d; }); done++; say(); } };
    await Promise.all([worker(), worker(), worker()]);
    r.exporting = false;
    if (my !== expGen) { r.msg = 'Export cancelled.'; render(); return; }
  }
  const rows = voiceRows(scenes, got);
  const name = (st.title || 'Script').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '-voice-script.' + kind;
  const date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  r.msg = '';
  await saveFile(name, kind === 'csv' ? voiceScriptCSV(rows) : voiceScriptText({ title: st.title, author: st.author, rows, notes: r.notes !== false, directed: !!r.direct, date }));
  r.msg = 'Saved ' + name + '. Upload it to the AI voice service you use to make an MP3.'; render();
}
function exportPanel() {
  const r = R(); const n = readingOf((cur() || {} as any).script || '').length;
  return h('div', { class: 'tr-exp' },
    h('div', { class: 'small muted' }, 'A file for an AI voice service to turn into an MP3: every line with its speaker, plus delivery notes. Story COP doesn’t send it anywhere; you upload it yourself.' +
      (r.direct ? ' “Directed by Claude” is on, so Claude directs all ' + n + ' scenes first (about ' + Math.max(1, Math.round(n * 12 / 3 / 60)) + ' min).' : '')),
    h('div', { class: 'row', style: 'gap:10px' },
      h('label', { class: 'small row', style: 'gap:6px;flex-wrap:nowrap' }, h('input', { type: 'checkbox', checked: r.notes !== false, disabled: !!r.exporting, onchange: (e) => { r.notes = e.target.checked; } }), 'Delivery notes in [brackets]'),
      h('span', { style: 'flex:1' }),
      r.exporting ? h('button', { type: 'button', class: 'btn', onclick: () => { expGen++; r.exporting = false; render(); } }, 'Cancel') : [
        h('button', { type: 'button', class: 'btn amber', onclick: () => exportVoice('txt') }, 'Voice script (.txt)'),
        h('button', { type: 'button', class: 'btn', title: 'Scene, speaker, line, delivery and pace in columns', onclick: () => exportVoice('csv') }, 'Spreadsheet (.csv)')]));
}

// The bar above the script.
export function readBar(st: Story) {
  const r = R(); if (!r.open || st.script == null) return null;
  const scenes = readingOf(st.script); const reading = r.state !== 'idle';
  const from = r.from ?? sceneAt(scenes, currentLine());
  return h('div', { class: 'tr-bar', role: 'region', 'aria-label': 'Table read' },
    h('div', { class: 'tr-row' },
      h('span', { class: 'label', style: 'color:#7FB2E5' }, 'Table read'),
      r.state === 'speaking' ? h('button', { type: 'button', class: 'btn amber', onclick: pauseRead }, '❚❚ Pause')
        : r.state === 'paused' ? h('button', { type: 'button', class: 'btn amber', onclick: resumeRead }, '▶ Resume')
        : h('button', { type: 'button', class: 'btn amber', disabled: r.state === 'directing', onclick: () => play() }, '▶ Play'),
      reading ? h('button', { type: 'button', class: 'btn', onclick: stopRead }, '■ Stop') : null,
      reading ? h('span', { class: 'small tr-now', 'aria-live': 'polite' }, nowText())
        : h('label', { class: 'small muted row', style: 'gap:6px;flex-wrap:nowrap' }, 'From',
          sel('Start from scene', String(from), scenes.filter((s) => s.n > 0).map((s) => [String(s.n), s.n + '. ' + s.heading.slice(0, 48)]), (v) => { r.from = Number(v); r.fromLine = undefined; }, { class: 'tr-from' })),
      h('span', { style: 'flex:1' }),
      h('label', { class: 'small row tr-direct', style: 'gap:6px;flex-wrap:nowrap', title: 'Claude directs each scene first: pauses, beats and pace from the parentheticals and the situation. The words never change.' },
        h('input', { type: 'checkbox', checked: !!r.direct, disabled: reading || !!r.exporting, onchange: (e) => { r.direct = e.target.checked; render(); } }), 'Directed by Claude'),
      h('button', { type: 'button', class: 'btn' + (r.castOpen ? ' on' : ''), 'aria-expanded': r.castOpen ? 'true' : 'false', onclick: () => { r.castOpen = !r.castOpen; render(); } }, 'Cast'),
      h('button', { type: 'button', class: 'btn' + (r.expOpen ? ' on' : ''), 'aria-expanded': r.expOpen ? 'true' : 'false', title: 'Export the table read as a voice script, to make an MP3 with an AI voice service', onclick: () => { r.expOpen = !r.expOpen; render(); } }, 'Voice script'),
      h('button', { type: 'button', class: 'link grey', 'aria-label': 'Close the table read', title: 'Close', onclick: toggleRead }, '×')),
    (() => { const g = gauge(st); return h('div', { class: 'tr-gauge' },
      h('div', { class: 'tr-track', role: 'slider', 'aria-label': 'Position in the script', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(g.pct)), title: 'Click to jump to that point in the script', onclick: seek },
        h('div', { class: 'tr-fill', style: 'width:' + g.pct + '%' })),
      h('span', { class: 'small muted tr-where' }, g.text)); })(),
    h('div', { class: 'small muted tr-msg', 'aria-live': 'polite' }, r.msg || ''),
    r.expOpen ? exportPanel() : null,
    r.castOpen ? castPanel(st) : null);
}
