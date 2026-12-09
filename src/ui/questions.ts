// Working the open questions, all in the Questions stage (Dec 8, 2026:
// docs/ux-plan.md, step 4). The list; one question at a time with its options,
// Other, "What would you do?" and Roll the dice; and the roll-the-dice result.
// The panels are the ones that used to sit under the conversation, unchanged.
import type { Story } from '../story/types';
import { selectQ, resolveQ, startRoll, spin, keepRoll } from '../ai/tasks';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { micBtn, status } from './common';

const back = (label = '‹ All questions') => h('button', { type: 'button', class: 'link grey qback', onclick: () => { UI.activeQ = null; UI.roll = null; UI.showPick = false; render(); } }, label);

export function questionsStage(st: Story) {
  const R = UI.roll;
  if (R) return h('div', { class: 'qfocus' }, back(), rollPanel(st) || h('div', { class: 'roll' }, h('div', { class: 'label', style: 'color:#6FC7B8' }, 'Roll the dice'), status() || h('div', { class: 'small muted' }, 'Rolling…')));
  const o = UI.activeQ && st.open.find((x) => x.id === UI.activeQ);
  if (o) return h('div', { class: 'qfocus' }, back(), questionPanel(st), status());
  if (!st.open.length) return h('div', { class: 'muted' }, 'No open questions right now.');
  return h('div', { style: 'display:flex;flex-direction:column;gap:8px;max-width:780px' }, st.open.map((q) => h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:6px' },
    h('b', null, q.q), q.job ? h('div', { class: 'small muted' }, 'It must: ' + q.job) : null, q.affects ? h('div', { class: 'small muted' }, q.affects) : null,
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', disabled: !!UI.busy, onclick: () => selectQ(q.id) }, 'Work on this'), h('button', { type: 'button', class: 'link teal', disabled: !!UI.busy, onclick: () => startRoll([q.id]) }, 'Roll the dice on it')))));
}

export function questionPanel(st: Story) {
  const o = st.open.find((x) => x.id === UI.activeQ); if (!o || (UI.roll && UI.roll.spins.length)) return null;
  const op = UI.opts[o.id];
  return h('div', { class: 'qa' },
    h('div', { class: 'label', style: 'color:#7FB2E5' }, 'Open question'),
    h('div', { style: 'font-weight:600;font-size:18px;line-height:1.4' }, o.q), o.affects ? h('div', { class: 'small muted' }, o.affects) : null,
    op ? [h('div', { class: 'small muted' }, 'Must: ' + (op.job || o.job)),
      (op.options || []).map((x) => h('button', { type: 'button', class: 'opt', onclick: () => resolveQ(o.id, x.label + ': ' + x.text, 'you') }, h('b', null, x.label), h('span', null, x.text), h('span', { class: 'small muted', style: 'display:block;margin-top:4px' }, 'Gains: ' + x.gain + ' · Costs: ' + x.cost))),
      h('label', { for: 'other', class: 'small muted' }, 'Other: your own idea'),
      h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('input', { id: 'other', value: UI.other, placeholder: 'Type or dictate it…', oninput: (e) => { UI.other = e.target.value; } }), micBtn('other'), h('button', { type: 'button', class: 'btn', onclick: () => { if (UI.other.trim()) resolveQ(o.id, UI.other.trim(), 'you'); } }, 'Use mine')),
      h('div', { class: 'row', style: 'gap:18px' },
        h('button', { type: 'button', class: 'link', onclick: () => { UI.showPick = true; render(); } }, 'What would you do?'),
        h('button', { type: 'button', class: 'link teal', disabled: !!UI.busy, onclick: () => startRoll([o.id]) }, 'I don\'t know. Roll the dice on this one')),
      UI.showPick && op.pick && op.options && op.options[op.pick.index] ? h('div', { class: 'small', style: 'border-top:1px solid #2A2A2A;padding-top:8px' }, 'I\'d go with ' + op.options[op.pick.index].label + '. ' + (op.pick.why || '')) : null,
      h('button', { type: 'button', class: 'link grey small', disabled: !!UI.busy, onclick: () => { delete UI.opts[o.id]; selectQ(o.id); } }, 'New options')]
      : h('div', { class: 'small muted' }, UI.busy ? 'Working…' : ''));
}
export function rollPanel(st: Story) {
  const R = UI.roll; if (!R || !R.spins.length) return null; const s = R.spins[R.spins.length - 1];
  const qOf = (id) => (st.open.find((o) => o.id === id) || {} as any).q || '';
  return h('div', { class: 'roll' },
    h('div', { class: 'label', style: 'color:#6FC7B8' }, 'Roll the dice · spin ' + R.spins.length),
    h('div', { class: 'small', style: 'color:#C9D6D3' }, (s.fills.length > 1 ? 'I filled in all ' + s.fills.length + ' open questions.' : 'I filled this one in.') + ' Nothing is locked until you keep it.'),
    s.note ? h('div', { class: 'small', style: 'color:#6FC7B8' }, 'Steered by your note: “' + s.note + '”') : null,
    s.fills.map((f) => h('div', { style: 'border-top:1px solid #24403C;padding-top:8px' }, h('div', { class: 'small muted' }, qOf(f.id)), h('div', null, f.text))),
    s.connection ? h('div', { class: 'small', style: 'color:#C9D6D3;border-top:1px solid #24403C;padding-top:8px' }, 'How it connects: ' + s.connection) : null,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn tealfill', disabled: !!UI.busy, onclick: keepRoll }, 'Keep it'),
      h('button', { type: 'button', class: 'btn teal', disabled: !!UI.busy, onclick: () => spin('') }, 'Spin again'),
      h('button', { type: 'button', class: 'btn', onclick: () => { UI.butOpen = !UI.butOpen; render(); } }, 'I like it, but…')),
    UI.butOpen ? [h('label', { for: 'steer', class: 'small muted' }, 'What should the next spin keep or change?'),
      h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('input', { id: 'steer', value: UI.steer, placeholder: 'e.g. keep the hitman, but make him Canadian', oninput: (e) => { UI.steer = e.target.value; } }), micBtn('steer'),
        h('button', { type: 'button', class: 'btn teal', disabled: !!UI.busy, onclick: () => { const n = UI.steer.trim(); if (!n) return; UI.steer = ''; UI.butOpen = false; spin(n); } }, 'Spin with this'))] : null,
    R.ids.length === 1 ? h('button', { type: 'button', class: 'link grey small', onclick: () => { UI.roll = null; render(); } }, 'Back to choosing myself') : null);
}
