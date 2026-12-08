// The main workspace: header, then the three panes (editor, story, canon).
import { cur, saveDB } from '../story/db';
import { undo, mutate } from '../story/store';
import { normFrame, frameText } from '../story/frame';
import { zoomOut, startRoll } from '../ai/tasks';
import { UI } from './state';
import { h, svg, DICE } from './dom';
import { render } from './refresh';
import { editorPane } from './editorPane';
import { centerPane } from './centerPane';
import { canonPane } from './canonPane';

// Rename (Dec 8, 2026): the title becomes a text box with Save and Cancel.
// Enter saves, Escape cancels; Undo brings the old title back.
function renameBox() {
  const save = () => { const t = (UI.rename || '').trim(); UI.rename = null; const st = cur(); if (t && st && t !== st.title) mutate('Renamed: ' + t, (s) => { s.title = t; }); else render(); };
  const cancel = () => { UI.rename = null; render(); };
  return h('span', { class: 'row rename', style: 'gap:6px' },
    h('input', { id: 'rnt', 'aria-label': 'Story title', value: UI.rename, style: 'width:260px', oninput: (e) => { UI.rename = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); } }),
    h('button', { type: 'button', class: 'btn amber', onclick: save }, 'Save'),
    h('button', { type: 'button', class: 'btn', onclick: cancel }, 'Cancel'));
}
export function cop() {
  const st = cur(); const openIds = st.open.map((o) => o.id);
  return h('div', { class: 'app' },
    h('header', null,
      h('button', { type: 'button', class: 'link grey', onclick: () => { UI.view = 'home'; UI.rename = null; render(); } }, '‹ Stories'),
      UI.rename != null ? renameBox() : [h('span', { class: 'title' }, st.title), h('button', { type: 'button', class: 'link small rename', style: 'color:#A39E94', title: 'Rename this story', disabled: !!UI.busy, onclick: () => { UI.rename = st.title; render(); const i = document.getElementById('rnt') as HTMLInputElement; if (i) { i.focus(); i.select(); } } }, 'Rename')], h('button', { type: 'button', class: 'link small', style: 'color:#A39E94', title: 'Edit the story frame', onclick: () => { UI.frameOpen = !UI.frameOpen; UI.fDraft = normFrame(st.frame, st); render(); const c = document.querySelector('.center'); if (c) c.scrollTop = 0; } }, (st.frame ? frameText(st.frame) : 'Set the story frame') + '  ✎'),
      h('span', { style: 'flex:1' }),
      h('span', { class: 'muted small' }, 'v' + (st.version || 1)),
      h('button', { type: 'button', class: 'btn', onclick: () => { st.seenGuide = false; saveDB(); render(); } }, 'How this works'),
      h('button', { type: 'button', class: 'btn', onclick: () => { UI.exportOpen = !UI.exportOpen; UI.note = ''; UI.err = ''; render(); const c = document.querySelector('.center'); if (c) c.scrollTop = 0; } }, 'Export & save'),
      h('button', { type: 'button', class: 'btn', disabled: !(st.history && st.history.length) || !!UI.busy, onclick: undo }, 'Undo'),
      h('button', { type: 'button', class: 'btn' + (st.stale ? ' amber' : ''), disabled: !!UI.busy, onclick: zoomOut }, st.stale ? 'Zoom out (canon changed)' : 'Zoom out'),
      h('button', { type: 'button', class: 'btn teal', disabled: !!UI.busy || !openIds.length, onclick: () => startRoll(openIds), style: 'display:flex;gap:8px;align-items:center' }, svg(DICE), 'Roll the dice')),
    h('div', { class: 'body' }, editorPane(st), centerPane(st), canonPane(st)));
}
