// Small pieces shared by several screens.
import { UI } from './state';
import { h, svg, MIC } from './dom';
import { render } from './refresh';
import { major } from './progress';
import { speech } from '../platform/speech';
import { stopJob } from '../ai/client';

// The mic is always there (Dec 8, 2026). If dictation can't run in this window,
// pressing it says how to dictate instead of the button silently disappearing.
export const DICTATION_HELP = 'Dictation isn’t available in this window. It works when Story COP is open in Chrome or Edge, or in the Claude app’s main window. On Windows you can also press Windows+H to dictate into any box.';
export function micBtn(id: string) {
  const live = speech.state === 'listening';
  return h('button', { type: 'button', class: 'mic' + (live ? ' on' : '') + (speech.dict ? '' : ' off'), 'aria-label': live ? 'Stop dictation' : 'Dictate', title: speech.dict ? 'Dictate' : 'Dictation isn’t available here: click for other ways', onclick: () => {
    if (!speech.dict) { UI.err = DICTATION_HELP; render(); return; }
    if (live) { speech.dict.stop().catch(() => {}); return; }
    const el = document.getElementById(id) as HTMLInputElement; speech.target = el; speech.base = el ? el.value : '';
    speech.dict.start().catch((e) => { if (e && e.code === 'not_granted') { speech.dict = null; UI.err = 'Microphone access was turned down, so dictation is off. ' + DICTATION_HELP.replace('Dictation isn’t available in this window. ', ''); render(); } });
  } }, svg(MIC));
}
export const status = () => [UI.busy && !major() ? h('div', { class: 'busy', role: 'status', id: 'busyt' }, UI.busy) : null,
  UI.busy && !major() ? h('button', { type: 'button', class: 'link grey small stopjob', onclick: stopJob }, 'Stop') : null, UI.err ? h('div', { class: 'err', role: 'alert' }, UI.err) : null, UI.note ? h('div', { class: 'busy', role: 'status' }, UI.note) : null];
// Bring the Editor into view (it's a slide-over at medium width and a tab on a phone).
export const showEditor = () => { UI.edOpen = true; UI.mtab = 'editor'; try { const k = 'storycop.layout'; const l = JSON.parse(localStorage.getItem(k) || '{}') || {}; l.edOpen = true; localStorage.setItem(k, JSON.stringify(l)); } catch (e) { /* */ } };
export const focusComposer = (text?: string) => { if (text != null) UI.draft = text; showEditor(); render(); setTimeout(() => { const c = document.getElementById('composer') as HTMLInputElement; if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }, 0); };

// A text box that grows as you type or paste, up to a point (Dec 8, 2026).
export const grow = (el: HTMLTextAreaElement) => { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, Math.max(220, Math.round(window.innerHeight * 0.45))) + 'px'; };

// Title and Written by, side by side (Dec 9, 2026).
export function titleRow(tid: string, tLabel: string, tVal: string, tPh: string, onT: (v: string) => void, aid: string, aVal: string, onA: (v: string) => void) {
  const field = (id: string, label: string, val: string, ph: string, on: (v: string) => void) => h('div', { class: 'tp-field' },
    h('label', { for: id, class: 'small muted' }, label),
    h('input', { id, value: val, placeholder: ph, autocomplete: 'off', oninput: (e) => on(e.target.value) }));
  return h('div', { class: 'tp-row' }, field(tid, tLabel, tVal, tPh, onT), field(aid, 'Written by', aVal, 'Your name', onA));
}
