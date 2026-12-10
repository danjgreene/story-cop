// Voices for the table read (Dec 10, 2026). Inside Claude this is the artifact's
// `tts` capability: four Claude voices that read a list of lines as one reading,
// each line in its own voice and pace. Anywhere else (the dev server, a browser
// without Claude's voices) it falls back to the browser's own speech, which is
// more robotic but lets the feature be tried and tested.
import { use } from './claude';

// The four Claude voices, with the names shown to the writer.
export const VOICES: [string, string][] = [['buttery', 'Buttery'], ['airy', 'Airy'], ['glassy', 'Glassy'], ['rounded', 'Rounded']];

export interface Line { text: string; voice: string; rate?: number; id?: string }
export interface Voice {
  kind: 'claude' | 'browser';
  speak(lines: Line[]): Promise<void>; // starts a new reading (replaces any other)
  add(lines: Line[]): Promise<void>; // appends to the reading (or starts one)
  stop(): void; pause(): void; resume(): void;
  onLine(fn: (id: string) => void): void; // as each line starts
  onState(fn: (state: string, reason?: string) => void): void; // speaking, paused, idle
}

const clampRate = (r?: number) => Math.max(0.7, Math.min(1.5, Number(r) || 1));

function claudeVoice(t: any): Voice {
  let lineFn = (_: string) => {}, stateFn = (_: string, __?: string) => {};
  try { t.onLine(({ id }) => lineFn(id || '')); } catch (e) { /* older runtime */ }
  try { t.onState(({ state, reason }) => stateFn(state, reason)); } catch (e) { /* */ }
  const prep = (lines: Line[]) => lines.map((l) => ({ text: l.text.slice(0, 2000), voice: l.voice, rate: clampRate(l.rate), id: l.id }));
  return {
    kind: 'claude',
    speak: (lines) => t.speak(prep(lines)),
    add: (lines) => (t.add ? t.add(prep(lines)) : t.speak(prep(lines))),
    stop: () => { try { Promise.resolve(t.stop()).catch(() => {}); } catch (e) { /* */ } },
    pause: () => { try { Promise.resolve(t.pause()).catch(() => {}); } catch (e) { /* */ } },
    resume: () => { try { Promise.resolve(t.resume()).catch(() => {}); } catch (e) { /* */ } },
    onLine: (fn) => { lineFn = fn; },
    onState: (fn) => { stateFn = fn; },
  };
}

// The browser's speech, shaped like Claude's: each of the four voice names gets
// one of the system's English voices and its own pitch.
function browserVoice(): Voice | null {
  const ss = typeof window !== 'undefined' ? window.speechSynthesis : null;
  if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return null;
  let lineFn = (_: string) => {}, stateFn = (_: string, __?: string) => {};
  const PITCH = { buttery: 1, airy: 1.3, glassy: 1.15, rounded: 0.8 };
  let queue: { line: Line; done: () => void; fail: (e: any) => void }[] = [];
  let speaking = false, epoch = 0;
  const pick = (name: string) => {
    const vs = ss.getVoices().filter((v) => /^en/i.test(v.lang)); if (!vs.length) return null;
    return vs[Math.max(0, VOICES.findIndex(([k]) => k === name)) % vs.length];
  };
  const next = () => {
    const item = queue.shift();
    if (!item) { speaking = false; stateFn('idle', 'completed'); return; }
    speaking = true; const my = epoch;
    const u = new SpeechSynthesisUtterance(item.line.text);
    const v = pick(item.line.voice); if (v) u.voice = v;
    u.pitch = PITCH[item.line.voice] || 1; u.rate = clampRate(item.line.rate);
    u.onstart = () => { if (my === epoch) { stateFn('speaking'); lineFn(item.line.id || ''); } };
    u.onend = () => { if (my !== epoch) return; item.done(); next(); };
    u.onerror = () => { if (my !== epoch) return; item.done(); next(); };
    ss.speak(u);
  };
  // Each call resolves when its own last line has been spoken.
  const enqueue = (lines: Line[]) => new Promise<void>((resolve, reject) => {
    if (!lines.length) { resolve(); return; }
    lines.forEach((line, i) => queue.push({ line, done: i === lines.length - 1 ? resolve : () => {}, fail: reject }));
    if (!speaking) next();
  });
  const stopAll = () => { epoch++; const q = queue; queue = []; speaking = false; ss.cancel(); q.forEach((x) => x.fail({ code: 'stopped' })); };
  return {
    kind: 'browser',
    speak: (lines) => { stopAll(); return enqueue(lines); },
    add: enqueue,
    stop: () => { stopAll(); stateFn('idle', 'viewer_stopped'); },
    pause: () => { ss.pause(); stateFn('paused'); },
    resume: () => { ss.resume(); stateFn('speaking'); },
    onLine: (fn) => { lineFn = fn; },
    onState: (fn) => { stateFn = fn; },
  };
}

let p: Promise<Voice | null> | null = null;
export function getVoice(): Promise<Voice | null> {
  if (!p) p = use('tts').catch(() => null).then((t) => (t ? claudeVoice(t) : browserVoice()));
  return p;
}
export function resetVoiceForTests() { p = null; }
