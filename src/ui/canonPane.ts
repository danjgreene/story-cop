// Canon (Locked, Open, Audience, Dead), shown in a side sheet.
import type { Story } from '../story/types';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';

// Open questions live only in the Questions stage since Dec 8, 2026 (step 4).
export function canonPane(st: Story) {
  if (!['locked', 'audience', 'dead'].includes(UI.tab)) UI.tab = 'locked';
  const T = [['locked', 'Locked (' + st.locked.length + ')'], ['audience', 'Audience'], ['dead', 'Dead']];
  let body;
  if (UI.tab === 'locked') body = st.locked.map((l) => h('div', { class: 'li' }, h('span', { class: 'tag ' + l.by }, l.by === 'ai' ? 'ROLLED' : 'YOU'), l.text));
  else if (UI.tab === 'audience') body = [h('div', { class: 'small muted' }, 'Who knows what, and when.'), st.ledger.map((r) => h('div', { class: 'card', style: 'padding:10px 12px' }, h('b', { class: 'small' }, r.at), h('div', { class: 'small' }, h('span', { style: 'color:#E8A33D' }, 'Audience: '), r.aud), h('div', { class: 'small' }, h('span', { style: 'color:#7FB2E5' }, 'Characters: '), r.them)))];
  else body = st.dead.length ? st.dead.map((d) => h('div', { class: 'li muted', style: 'text-decoration:line-through' }, d)) : h('div', { class: 'muted' }, 'Nothing killed yet.');
  return h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    h('div', { class: 'row', style: 'justify-content:space-between' }, h('div', { style: 'font-weight:700;font-size:16px' }, 'Canon'), h('button', { type: 'button', class: 'link grey', onclick: () => { UI.canonOpen = false; render(); } }, 'Close')),
    h('div', { class: 'small muted' }, 'What\'s decided. The editor treats it as fact.'),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Canon section' }, T.map(([id, l]) => h('button', { type: 'button', class: UI.tab === id ? 'on' : '', 'aria-pressed': UI.tab === id ? 'true' : 'false', onclick: () => { UI.tab = id; render(); } }, l))), body);
}
