// The title page: Title and Written by, each its own field (Dec 9, 2026). The same
// row appears on the script stage and in Export, and both edit the same story, so
// a name typed in one shows in the other. A new title is saved when you leave the
// field or press Enter, as an undoable change.
import type { Story } from '../story/types';
import { saveDB } from '../story/db';
import { mutate } from '../story/store';
import { h } from './dom';
import { UI } from './state';
import { render } from './refresh';

// where: 'st' on the script stage, 'exp' in Export (Export keeps the id "author"
// that the prototype comparison types into).
export function titlePageRow(st: Story, where: 'st' | 'exp') {
  const tid = where + 'title', aid = where === 'exp' ? 'author' : 'stauthor';
  const saveTitle = (e) => { const t = e.target.value.trim(); if (t && t !== st.title) mutate('Renamed: ' + t, (s) => { s.title = t; }); else if (!t) e.target.value = st.title; };
  const done = where === 'st' ? h('button', { type: 'button', class: 'btn sm tp-done', onclick: () => { UI.tpOpen = false; render(); } }, 'Done') : null;
  return h('div', { class: 'tp-row titlepage' },
    h('span', { class: 'small muted tp-head' }, 'Title page'),
    h('div', { class: 'tp-field' }, h('label', { for: tid, class: 'small muted' }, 'Title'),
      h('input', { id: tid, value: st.title, autocomplete: 'off', onchange: saveTitle, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } })),
    h('div', { class: 'tp-field' }, h('label', { for: aid, class: 'small muted' }, 'Written by'),
      h('input', { id: aid, value: st.author || '', placeholder: 'Your name', autocomplete: 'off', oninput: (e) => { st.author = e.target.value; saveDB(); } })),
    done);
}

// On the script stage the title page folds to one line in the tools row, so the
// script gets the room; Edit opens the two fields (Dec 9, 2026).
export function titlePageLine(st: Story) {
  return h('button', { type: 'button', class: 'link grey small tp-line', title: 'Edit the title page', onclick: () => { UI.tpOpen = true; render(); const i = document.getElementById('sttitle') as HTMLInputElement; if (i) i.focus(); } },
    h('span', { class: 'tp-linelabel' }, 'Title page:'), h('span', { class: 'tp-linetext' }, st.title + (st.author ? ', by ' + st.author : '')), st.author ? null : h('span', { class: 'tp-lineadd' }, '· add who it’s by'), h('span', { 'aria-hidden': 'true' }, '✎'));
}
