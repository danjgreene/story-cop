// Side sheets that slide in from the right over the workspace: Canon, Export,
// and the Story frame. One at a time. (Dec 8, 2026: docs/ux-plan.md, step 1.)
import type { Story } from '../story/types';
import { normFrame } from '../story/frame';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { canonPane } from './canonPane';
import { exportPanel } from './exportPanel';
import { framePanel } from './framePanel';
import { historyPanel } from './historyPanel';

export function openSheet(name: 'canon' | 'export' | 'frame' | 'history', st?: Story) {
  const was = name === 'canon' ? UI.canonOpen : name === 'export' ? UI.exportOpen : name === 'history' ? UI.historyOpen : UI.frameOpen;
  UI.canonOpen = false; UI.exportOpen = false; UI.frameOpen = false; UI.historyOpen = false; UI.menu = null;
  if (!was) {
    if (name === 'canon') UI.canonOpen = true;
    if (name === 'history') UI.historyOpen = true;
    if (name === 'export') { UI.exportOpen = true; UI.note = ''; UI.err = ''; }
    if (name === 'frame') { UI.frameOpen = true; UI.fDraft = normFrame(st && st.frame, st); }
  }
  render();
}
export function closeSheets() { UI.canonOpen = false; UI.exportOpen = false; UI.frameOpen = false; UI.historyOpen = false; render(); }

export function sheet(st: Story) {
  if (!UI.canonOpen && !UI.exportOpen && !UI.frameOpen && !UI.historyOpen) return null;
  const body = UI.canonOpen ? canonPane(st) : UI.exportOpen ? exportPanel(st) : UI.historyOpen ? historyPanel(st) : framePanel(st);
  return h('div', { class: 'sheetwrap' },
    h('div', { class: 'scrim', onclick: closeSheets }),
    h('aside', { class: 'sheet', 'aria-label': UI.canonOpen ? 'Canon' : UI.exportOpen ? 'Export' : UI.historyOpen ? 'History' : 'Story frame' }, body));
}
