// Talking to Claude. ask() builds the full prompt (editor brief + story state +
// task + answer shape) and reads the JSON back; run() wraps a job with the busy
// state, progress meter and plain-English errors.
import type { Story } from '../story/types';
import { cur } from '../story/db';
import { frameText } from '../story/frame';
import { UI } from '../ui/state';
import { render } from '../ui/refresh';
import { updateProg } from '../ui/progress';
import { use } from '../platform/claude';
import { EDITOR } from './prompts';

export function compact(st: Story) {
  return { title: st.title, storyFrame: st.frame ? frameText(st.frame) : undefined, logline: st.logline, tone: st.tone, runtimeMinutes: st.runtime, spine: st.spine,
    movements: st.movements.map((m, i) => ({ movement: i + 1, title: m.title, time: m.time, summary: m.summary, feel: m.feel, beats: m.beats })),
    LOCKED: st.locked.map((l) => l.text + (l.by === 'ai' ? ' [rolled by AI, kept by writer]' : '')),
    OPEN: st.open.map((o) => ({ id: o.id, question: o.q, mustAccomplish: o.job })), DEAD: st.dead, audienceLedger: st.ledger,
    recentConversation: (st.chat || []).filter((m) => m.who !== 'system').slice(-8).map((m) => ({ who: m.who, text: m.text + filesNote(m.files) + planNote(m) })) };
}
// The Editor's plan and questions travel with its message, so a reply to a draft
// is read against it (Dec 9, 2026).
function planNote(m: any) {
  let s = '';
  if (m.plan && m.plan.length) s += '\n\n[' + (m.planDone ? 'Plan, carried out' : m.planReady ? 'Plan, ready' : 'Draft plan') + ':]\n' + m.plan.map((x, i) => (i + 1) + '. ' + x.title + (x.detail ? ': ' + x.detail : '') + (x.scenes && x.scenes.length ? ' (scenes ' + x.scenes.join(', ') + ')' : '')).join('\n');
  if (m.questions && m.questions.length) s += '\n\n[Questions for the writer:]\n' + m.questions.map((q, i) => (i + 1) + '. ' + q).join('\n');
  return s;
}
// Reading Claude's JSON answer. Forgiving since Dec 9, 2026: raw line breaks
// inside strings, trailing commas, and an answer cut off part-way (a long reply
// can hit the length limit) are repaired, keeping everything that arrived.
export function repairJSON(x: string): string {
  let out = '', inStr = false, esc = false; const stack: string[] = [];
  for (const ch of x) {
    if (inStr) {
      if (esc) { out += ch; esc = false; continue; }
      if (ch === '\\') { out += ch; esc = true; continue; }
      if (ch === '"') { inStr = false; out += ch; continue; }
      if (ch === '\n') { out += '\\n'; continue; }
      if (ch === '\r') continue;
      if (ch === '\t') { out += '\\t'; continue; }
      if (ch < ' ') continue;
      out += ch; continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']');
    else if (ch === '}' || ch === ']') stack.pop();
    out += ch;
  }
  if (esc) out = out.slice(0, -1);
  if (inStr) out += '"';
  out = out.replace(/,(\s*[}\]])/g, '$1');
  while (stack.length) {
    out = out.replace(/\s+$/, '');
    if (/[,]$/.test(out)) out = out.slice(0, -1);
    else if (/:$/.test(out)) out += 'null';
    else if (stack[stack.length - 1] === '}' && /[{,]\s*"(?:[^"\\]|\\.)*"$/.test(out)) out = out.replace(/,?\s*"(?:[^"\\]|\\.)*"$/, ''); // a key with no value
    out += stack.pop();
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}
export function parseJ(t: any) {
  const x = String(t || '').replace(/```(?:json)?/gi, ''); const a = x.indexOf('{'), b = x.lastIndexOf('}');
  if (a < 0) throw { message: 'The editor answered in a form I couldn\'t read. Try again.' };
  if (b > a) { try { return JSON.parse(x.slice(a, b + 1)); } catch (e) { /* repair below */ } }
  try { return JSON.parse(repairJSON(x.slice(a))); } catch (e) { /* */ }
  try { return JSON.parse(repairJSON(x.slice(a, b + 1))); } catch (e) { throw { message: 'The editor answered in a form I couldn\'t read. Try again.' }; }
}
// A conversation reply that still can't be read is shown as plain text rather
// than lost (Dec 9, 2026).
function replyFrom(t: string) {
  const m = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(t);
  if (m) { try { return JSON.parse('"' + m[1].replace(/\n/g, '\\n') + '"'); } catch (e) { return m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"'); } }
  return t.replace(/```(?:json)?/gi, '').trim();
}
// The exact text sent to Claude for a task.
export function fullPrompt(task: string, schema: string, raw: boolean, st: Story | null) {
  return EDITOR + (st ? '\n\nSTORY STATE (JSON):\n' + JSON.stringify(compact(st)) : '') + '\n\nTASK:\n' + task +
    (raw ? '' : '\n\nReturn ONLY one JSON object, with no code fences and no commentary, in this shape:\n' + schema);
}

let sampleP: Promise<any> | null = null;
// Files the writer attached to a message travel with it in the conversation (Dec 8, 2026).
const filesNote = (files?: { name: string; text: string }[]) => (files && files.length ? files.map((f) => '\n\n[Attached file: ' + f.name + ']\n' + f.text.slice(0, 40000)).join('') : '');

export async function ask(task: string, schema: string, tier?: string, raw?: boolean): Promise<any> {
  if (!sampleP) sampleP = use('sample');
  const s = await sampleP; if (!s) throw { code: 'unavailable' };
  const st = cur();
  const prompt = fullPrompt(task, schema, raw, st);
  const opts: any = { modelTier: tier || 'default', cache: false, onText: ({ text }) => { UI.progText = text || ''; updateProg(); } };
  if (job) opts.signal = job.signal;
  const r = await s(prompt, opts);
  if (raw) return String(r.text || '');
  let j;
  try { j = parseJ(r.text); } catch (e) {
    if (!schema.includes('"reply"') || !String(r.text || '').trim()) throw e;
    j = { reply: replyFrom(String(r.text)) };
  }
  if (r.truncated && j && typeof j === 'object') j.cutOff = true;
  return j;
}

// Stop: cancels the AI job that's running. The story only changes after
// Claude's answer arrives, so a stopped job changes nothing.
let job: AbortController | null = null;
export function stopJob() { if (job) job.abort(); }

let progTimer: any = null;
// onFail runs if the job fails or is stopped (e.g. to reopen the story that was open before).
export async function run(label: string, fn: () => Promise<void>, prog?: any, onFail?: () => void) {
  if (UI.busy) return; UI.busy = label; UI.err = ''; UI.prog = { ...(prog || { minor: true }), start: Date.now() }; UI.progText = ''; job = new AbortController(); render();
  progTimer = setInterval(updateProg, 1000);
  try { await fn(); } catch (e) {
    if (onFail) onFail();
    if (e && e.code === 'cancelled') UI.note = 'Stopped. Your story wasn\'t changed.';
    else UI.err = e && e.code === 'not_granted' ? 'Claude access wasn\'t granted for this page.' : e && e.code === 'rate_limited' ? 'Rate limited. Give it a minute, then try again.' : e && e.code === 'unavailable' ? 'Claude isn\'t available in this view. Open this page inside Claude to use the AI.' : (e && e.message) || 'Something went wrong. Try again.';
  }
  clearInterval(progTimer); job = null; UI.busy = ''; UI.prog = null; render();
}
