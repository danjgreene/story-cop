// The workspace layout the writer chose (Dec 9, 2026): the Stages rail full or
// shrunk to numbers, the Editor shown or hidden, and how wide it is. Remembered
// on this device, apart from the stories.
import { UI } from './state';
import { render } from './refresh';
import { editorView } from './scriptEditor';

const KEY = 'storycop.layout';
export const ED_SIZES: [string, number, string][] = [['⅓', 0.32, 'Narrow'], ['½', 0.5, 'Half the screen'], ['⅔', 0.66, 'Wide']];

export function loadLayout() {
  if (UI.layoutLoaded) return; UI.layoutLoaded = true;
  let l: any = {}; try { l = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* */ }
  UI.railMin = !!l.railMin;
  UI.edOpen = typeof l.edOpen === 'boolean' ? l.edOpen : (typeof window !== 'undefined' && window.innerWidth >= 1200);
  UI.edW = typeof l.edW === 'number' ? l.edW : 0.32;
}
export function saveLayout() {
  try { localStorage.setItem(KEY, JSON.stringify({ railMin: !!UI.railMin, edOpen: !!UI.edOpen, edW: UI.edW })); } catch (e) { /* private mode */ }
}
const remeasure = () => setTimeout(() => { const v = editorView(); if (v) v.requestMeasure(); }, 0);

export function setEditor(open: boolean) { UI.edOpen = open; if (!open && UI.mtab === 'editor') UI.mtab = 'story'; saveLayout(); render(); remeasure(); }
export function setEdWidth(w: number) { UI.edW = Math.max(0.22, Math.min(0.75, w)); saveLayout(); render(); remeasure(); }
export function setRailMin(min: boolean) { UI.railMin = min; saveLayout(); render(); remeasure(); }

// Dragging the Editor's left edge sets its width.
export function startDrag(e: PointerEvent) {
  const pane = (e.currentTarget as HTMLElement).closest('.editor') as HTMLElement; if (!pane) return;
  e.preventDefault(); document.body.classList.add('dragging');
  let w = UI.edW || 0.32;
  const move = (ev: PointerEvent) => { w = Math.max(0.22, Math.min(0.75, (window.innerWidth - ev.clientX) / window.innerWidth)); pane.style.setProperty('--edw', (w * 100).toFixed(1) + 'vw'); };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); setEdWidth(w); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
