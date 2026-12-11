// The story workspace: the top bar, then the stage rail, the current stage and
// the Editor; side sheets over it; and on a phone, tabs along the bottom.
// (Dec 8, 2026: docs/ux-plan.md, step 1.)
import { cur, saveState } from '../story/db';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { topBar } from './topBar';
import { rail, stageMain, go } from './centerPane';
import { editorPane } from './editorPane';
import { sheet, openSheet } from './sheet';
import { undo } from '../story/store';
import { stageOf, showKeys } from './changes';
import { loadLayout } from './layout';

// Said once when storage filled up and old Undo steps were cleared (Dec 10, 2026).
function storageNote() {
  if (!saveState.trimmed || saveState.told) return null;
  return h('div', { class: 'notice storage', role: 'status' },
    h('span', { class: 'notice-t' }, saveState.ok ? 'This browser’s storage was full, so the oldest Undo steps were cleared to make room. Your stories are saved. Back up from the Library to keep a copy elsewhere.' : 'This browser’s storage is full, and recent changes couldn’t be saved. Back up this story now (the “Not saved” button at the top).'),
    h('button', { type: 'button', class: 'link grey', 'aria-label': 'Dismiss', onclick: () => { saveState.told = true; render(); } }, '×'));
}

// The notice after each change: what happened, Undo, and See it. (Dec 8, 2026)
function notice() {
  const n = UI.notice; if (!n) return null;
  const first = n.keys.find((k) => stageOf(k));
  return h('div', { class: 'notice', role: 'status', 'aria-live': 'polite' },
    h('span', { class: 'notice-t' }, n.label),
    n.canUndo ? h('button', { type: 'button', class: 'link amber', disabled: !!UI.busy, onclick: () => { UI.notice = null; undo(); } }, 'Undo this') : null,
    first ? h('button', { type: 'button', class: 'link', onclick: () => { UI.notice = null; showKeys(stageOf(first), n.keys.filter((k) => stageOf(k) === stageOf(first)), go); } }, 'See it') : null,
    h('button', { type: 'button', class: 'link grey', 'aria-label': 'Dismiss', onclick: () => { UI.notice = null; render(); } }, '×'));
}

function phoneTabs(n: number) {
  const tab = (label: string, on: boolean, onclick: () => void) => h('button', { type: 'button', class: 'mtab' + (on ? ' on' : ''), 'aria-current': on ? 'page' : null, onclick }, label);
  const ed = UI.mtab === 'editor', sh = UI.canonOpen;
  return h('nav', { class: 'mtabs', 'aria-label': 'Sections' },
    tab('Story', !ed && !sh && UI.zoom !== 'questions', () => { UI.mtab = 'story'; UI.canonOpen = false; go(UI.zoom === 'questions' ? (UI.lastZoom || 'spine') : UI.zoom); }),
    tab('Questions' + (n ? ' (' + n + ')' : ''), !ed && !sh && UI.zoom === 'questions', () => { UI.canonOpen = false; go('questions'); }),
    tab('Editor', ed && !sh, () => { UI.mtab = 'editor'; UI.canonOpen = false; render(); }),
    tab('Canon', sh, () => { if (!UI.canonOpen) openSheet('canon'); }));
}

export function cop() {
  const st = cur(); loadLayout();
  const edOpen = UI.edOpen || UI.mtab === 'editor';
  return h('div', { class: 'ws' + (edOpen ? ' ed-open' : '') + (UI.mtab === 'editor' ? ' m-editor' : '') + (UI.railMin ? ' rail-min' : '') },
    topBar(st),
    h('div', { class: 'wsbody' }, rail(st), stageMain(st), editorPane(st)),
    sheet(st),
    storageNote() || notice(),
    phoneTabs(st.open.length));
}
