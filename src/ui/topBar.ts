// The top bar of the story workspace, always visible: Library, the title menu
// (Rename, Story frame), save status, Undo, Canon, Export, Editor (at medium and
// narrow widths) and More. (Dec 8, 2026: docs/ux-plan.md, step 1.)
import type { Story } from '../story/types';
import { cur, saveDB, saveState } from '../story/db';
import { backup } from '../story/backup';
import { fileBase } from '../export/fountain';
import { undo, mutate } from '../story/store';
import { frameText } from '../story/frame';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { setEditor } from './layout';
import { openSheet } from './sheet';
import { saveNow } from './scriptEditor';
import { newVersion } from '../story/script';
import { stopRead } from './tableRead';

// Rename: the title becomes a text box with Save and Cancel.
// Enter saves, Escape cancels; Undo brings the old title back.
function renameBox() {
  const save = () => { const t = (UI.rename || '').trim(); UI.rename = null; const st = cur(); if (t && st && t !== st.title) mutate('Renamed: ' + t, (s) => { s.title = t; }); else render(); };
  const cancel = () => { UI.rename = null; render(); };
  return h('span', { class: 'row rename', style: 'gap:6px;flex-wrap:nowrap' },
    h('input', { id: 'rnt', 'aria-label': 'Story title', value: UI.rename, style: 'width:240px', oninput: (e) => { UI.rename = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); } }),
    h('button', { type: 'button', class: 'btn amber', onclick: save }, 'Save'),
    h('button', { type: 'button', class: 'btn', onclick: cancel }, 'Cancel'));
}
const startRename = (st: Story) => { UI.menu = null; UI.rename = st.title; render(); const i = document.getElementById('rnt') as HTMLInputElement; if (i) { i.focus(); i.select(); } };
const toggleMenu = (name: string) => { UI.menu = UI.menu === name ? null : name; render(); };
const item = (label: string, onclick: () => void, attrs: any = {}) => h('button', { type: 'button', role: 'menuitem', class: 'mitem', onclick, ...attrs }, label);

// "Saved" brightens for a moment after each change, so you can see it happen
// (Dec 9, 2026). The version number moved into the tooltip.
let lastCount = -1, lastId = '';
export function flashSaved() {
  const el = document.querySelector('.tb-saved'); if (!el) return;
  el.classList.remove('flash'); void (el as HTMLElement).offsetWidth; el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1200);
}
function savedLabel(st: Story) {
  const n = (st.history || []).length; const changed = st.id === lastId && n !== lastCount; lastCount = n; lastId = st.id;
  if (changed) setTimeout(flashSaved, 0);
  if (!saveState.ok) return h('button', { type: 'button', class: 'link tb-saved tb-unsaved small', title: 'This browser’s storage is full, so recent changes aren’t saved. Click to back up this story to a file.', onclick: () => backup({ [st.id]: st }, fileBase(st.title) + '-storycop.json') }, '⚠ Not saved · Back up');
  return h('button', { type: 'button', class: 'link grey tb-saved small', title: 'Every change is saved in this browser (version ' + (st.version || 1) + '). Open History.', onclick: () => openSheet('history') }, '✓ Saved');
}

export function topBar(st: Story) {
  const titleMenu = UI.menu === 'title' ? h('div', { class: 'menu', role: 'menu', style: 'left:0' },
    item('Rename', () => startRename(st), { class: 'mitem rename' }),
    item('Story frame…', () => openSheet('frame', st), { title: 'Edit the story frame' }),
    item('Start a new version from this story', () => { saveNow(); UI.menu = null; stopRead(); newVersion(); UI.zoom = 'spine'; UI.changed = []; UI.notice = null; render(); }, { title: 'A copy with stages 1–6 open for development again. This story and its script stay as they are.' }),
    h('div', { class: 'small muted', style: 'padding:6px 12px 8px;max-width:280px' }, st.frame ? frameText(st.frame) : 'No story frame set yet.')) : null;
  const moreMenu = UI.menu === 'more' ? h('div', { class: 'menu', role: 'menu', style: 'right:0' },
    item('History', () => openSheet('history'), { class: 'mitem narrow-only' }),
    item('Canon', () => openSheet('canon'), { class: 'mitem narrow-only' }),
    item('Export', () => openSheet('export'), { class: 'mitem narrow-only' }),
    item('How this works', () => { st.seenGuide = false; saveDB(); UI.menu = null; UI.mtab = 'editor'; setEditor(true); })) : null;
  return h('header', { class: 'topbar' },
    h('button', { type: 'button', class: 'link grey tb-lib', onclick: () => { saveNow(); stopRead(); UI.view = 'home'; UI.rename = null; UI.menu = null; UI.canonOpen = UI.exportOpen = UI.frameOpen = UI.historyOpen = false; UI.changed = []; UI.flash = null; UI.notice = null; render(); } }, '‹ ', h('span', { class: 'wide-only' }, 'Library')),
    h('span', { class: 'tb-div' }),
    UI.rename != null ? renameBox() : h('span', { class: 'tb-titlewrap' },
      h('button', { type: 'button', class: 'tb-title', 'aria-haspopup': 'menu', 'aria-expanded': UI.menu === 'title' ? 'true' : 'false', title: 'Rename, story frame', onclick: () => toggleMenu('title') }, h('span', { class: 'title' }, st.title), ' ▾'),
      titleMenu),
    h('span', { class: 'tb-frame small muted' }, st.frame ? frameText(st.frame) : ''),
    h('span', { style: 'flex:1' }),
    savedLabel(st),
    h('button', { type: 'button', class: 'btn', disabled: !(st.history && st.history.length) || !!UI.busy, onclick: () => { saveNow(); undo(); } }, 'Undo'),
    h('button', { type: 'button', class: 'btn wide-only' + (UI.historyOpen ? ' amber' : ''), onclick: () => openSheet('history') }, 'History'),
    h('button', { type: 'button', class: 'btn wide-only' + (UI.canonOpen ? ' amber' : ''), onclick: () => openSheet('canon') }, 'Canon'),
    h('button', { type: 'button', class: 'btn wide-only' + (UI.exportOpen ? ' amber' : ''), onclick: () => openSheet('export') }, 'Export'),
    h('button', { type: 'button', class: 'btn tb-editor' + (UI.edOpen ? ' amber' : ''), 'aria-expanded': UI.edOpen ? 'true' : 'false', title: UI.edOpen ? 'Hide the Editor' : 'Show the Editor', onclick: () => setEditor(!UI.edOpen) }, 'Editor'),
    h('span', { class: 'tb-titlewrap' }, h('button', { type: 'button', class: 'btn', 'aria-label': 'More', 'aria-haspopup': 'menu', 'aria-expanded': UI.menu === 'more' ? 'true' : 'false', onclick: () => toggleMenu('more') }, '⋯'), moreMenu));
}
