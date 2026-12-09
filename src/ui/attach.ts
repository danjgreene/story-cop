// Attaching files to what you send (Dec 8, 2026): a paperclip button beside the
// mic, or drop files on the box. Each box keeps its own list until it's sent.
import { readAttachment, ACCEPT, type Attachment } from '../import/readFile';
import { UI } from './state';
import { h, svg } from './dom';
import { render } from './refresh';

const CLIP = '<path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"></path>';

export const attached = (key: string): Attachment[] => (UI.files && UI.files[key]) || [];
export function clearAttached(key: string) { if (UI.files) delete UI.files[key]; }

export async function addFiles(key: string, list: FileList | File[]) {
  UI.files = UI.files || {}; UI.err = '';
  for (const f of Array.from(list || [])) {
    try { const a = await readAttachment(f); UI.files[key] = [...attached(key).filter((x) => x.name !== a.name), a]; }
    catch (e) { UI.err = (e && e.message) || 'Couldn’t read “' + f.name + '”.'; }
  }
  // A critique is usually about the whole script, so the Editor reads all of it (Dec 8, 2026).
  if (key === 'chat' && UI.zoom === 'script' && attached('chat').length) UI.edScope = 'all';
  render();
}

export function attachBtn(key: string) {
  const input = h('input', { type: 'file', multiple: true, accept: ACCEPT, class: 'sr', tabindex: '-1', 'aria-hidden': 'true', onchange: (e) => { const t = e.target as HTMLInputElement; addFiles(key, t.files); t.value = ''; } }) as HTMLInputElement;
  return h('span', { class: 'attachwrap' }, input,
    h('button', { type: 'button', class: 'mic attach', 'aria-label': 'Attach a file', title: 'Attach a file: notes or a critique (.txt, .md, .docx, .pdf, .fdx, .fountain)', onclick: () => input.click() }, svg(CLIP)));
}

export function attachChips(key: string) {
  const list = attached(key); if (!list.length) return null;
  return h('div', { class: 'row attchips', style: 'gap:6px' }, list.map((a) => h('span', { class: 'attchip', title: a.text.slice(0, 300) },
    h('span', null, a.name), h('span', { class: 'small muted' }, ' · ' + (a.text.length < 1000 ? a.text.length + ' characters' : Math.round(a.text.length / 1000) + 'k characters')),
    h('button', { type: 'button', class: 'link grey', 'aria-label': 'Remove ' + a.name, onclick: () => { UI.files[key] = attached(key).filter((x) => x !== a); render(); } }, '×'))));
}

// Lets files be dropped onto a box.
export const dropAttrs = (key: string) => ({
  ondragover: (e: DragEvent) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add('dropping'); } },
  ondragleave: (e: DragEvent) => (e.currentTarget as HTMLElement).classList.remove('dropping'),
  ondrop: (e: DragEvent) => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); (e.currentTarget as HTMLElement).classList.remove('dropping'); addFiles(key, e.dataTransfer.files); },
});

// For a note sent to a revision: the note plus the attached files.
export const noteWithFiles = (note: string, key: string) => note + attached(key).map((a) => '\n\nATTACHED FILE (' + a.name + '):\n' + a.text).join('');
