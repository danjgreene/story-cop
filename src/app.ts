// Starting the app. Same order as the prototype: dictation, downloads, first draw.
import { setRenderer, render } from './ui/refresh';
import { renderApp } from './ui/render';
import { initSpeech } from './platform/speech';
import { initDownloads } from './platform/files';
import { UI } from './ui/state';
import { closeSheets } from './ui/sheet';

// Escape closes an open menu or side sheet (Dec 10, 2026). It's marked as
// handled, so it doesn't also stop a table read that's playing.
function onEscape(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (UI.menu) { e.preventDefault(); UI.menu = null; render(); return; }
  if (UI.canonOpen || UI.exportOpen || UI.frameOpen || UI.historyOpen) { e.preventDefault(); closeSheets(); }
}

export function start() {
  setRenderer(renderApp);
  initSpeech();
  initDownloads();
  if (typeof document !== 'undefined') document.addEventListener('keydown', onEscape);
  render();
}
