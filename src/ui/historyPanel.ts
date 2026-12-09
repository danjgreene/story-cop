// History (Dec 8, 2026: docs/ux-plan.md, step 3): every change, newest first,
// with when it happened and "Go back to here". Going back is itself a change,
// so it shows up here too and can be undone.
import type { Story } from '../story/types';
import { restoreTo } from '../story/store';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';

export function ago(at?: number, now = Date.now()) {
  if (!at) return '';
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function historyPanel(st: Story) {
  const hist = st.history || [];
  const v = st.version || 1;
  const rows = hist.map((e, i) => ({ e, i })).reverse();
  return h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    h('div', { class: 'row', style: 'justify-content:space-between' }, h('div', { style: 'font-weight:700;font-size:16px' }, 'History'), h('button', { type: 'button', class: 'link grey', onclick: () => { UI.historyOpen = false; render(); } }, 'Close')),
    h('div', { class: 'small muted' }, 'Every change to this story, newest first. Going back is a change too, so you can always undo it. The last ' + 30 + ' changes are kept.'),
    h('div', { class: 'hist now' }, h('div', null, h('b', null, 'Now'), h('span', { class: 'small muted' }, ' · v' + v))),
    !rows.length ? h('div', { class: 'muted' }, 'No changes yet.') : null,
    rows.map(({ e, i }) => h('div', { class: 'hist' },
      h('div', { style: 'flex:1;min-width:0' }, h('div', null, e.label), e.at ? h('div', { class: 'small muted' }, ago(e.at)) : null),
      h('button', { type: 'button', class: 'btn', disabled: !!UI.busy, title: 'Bring back the story as it was before this change', onclick: () => restoreTo(i) }, 'Go back to before this'))));
}
