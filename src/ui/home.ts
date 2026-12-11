// The Library (home screen): pitch a new idea, bring in a script, open or back up stories.
import { DB, saveDB } from '../story/db';
import { makeStory } from '../story/store';
import { SEED } from '../story/samples';
import { backup, restoreFile } from '../story/backup';
import { startKick, importScript } from '../ai/tasks';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { major, progCard } from './progress';
import { micBtn, status, titleRow } from './common';
import { stepInfo } from './centerPane';
import { readAttachment } from '../import/readFile';
import { titlePageInfo, lastAuthor } from '../story/titlePage';

let confirmDel: string | null = null;
let confirmAll = false;
let confirmNew: 'pitch' | 'import' | null = null;

// Safeguard (added Dec 8, 2026): with a story open, a new pitch or an import
// first says that it makes a NEW story and the open one stays as it is.
// The parity test leaves this box out of its comparison (class "confirmnew").
function guard(kind: 'pitch' | 'import', go: () => void) {
  const open = DB.current && DB.stories[DB.current];
  const empty = kind === 'import' ? !UI.impText.trim() : !UI.pIdea.trim() && !UI.pTitle.trim();
  if (!open || empty) { confirmNew = null; go(); return; }
  confirmNew = kind; render();
}
function confirmBox(kind: 'pitch' | 'import', go: () => void) {
  const name = (DB.stories[DB.current] || {} as any).title || 'your story';
  return h('div', { class: 'confirmnew chg', role: 'alert' },
    h('div', { style: 'font-weight:600' }, '“' + name + '” is open.'),
    h('div', { class: 'small' }, (kind === 'import' ? 'Bringing in this script' : 'Developing this idea') + ' makes a new, separate story. “' + name + '” stays in Your stories exactly as it is. You can stop the job while it runs.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn amber', onclick: () => { confirmNew = null; go(); } }, kind === 'import' ? 'Bring it in as a new story' : 'Start a new story'),
      h('button', { type: 'button', class: 'btn', onclick: () => { confirmNew = null; render(); } }, 'Cancel')));
}

// "Start over": delete every story in this browser and clear the pitch and
// import boxes. Asks first, on the page itself (artifacts can't show confirm()).
// Added Nov 28, 2026; the parity test leaves this block out (class "clearall").
function clearAll(n: number) {
  const word = n === 1 ? '1 story' : 'all ' + n + ' stories';
  if (!confirmAll) return h('div', { class: 'clearall', style: 'border-top:1px solid #2A2A2A;padding-top:10px' },
    h('button', { type: 'button', class: 'link grey small', onclick: () => { confirmAll = true; UI.note = ''; UI.err = ''; render(); } }, 'Start over: delete all stories'));
  return h('div', { class: 'clearall chg', role: 'alert' },
    h('div', { style: 'font-weight:600' }, 'Delete ' + word + '?'),
    h('div', { class: 'small' }, 'They are removed from this browser for good. Undo can\'t bring them back. Back them up first if you might want them again.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn', onclick: () => backup(DB.stories, 'Story-COP-backup-' + new Date().toISOString().slice(0, 10) + '.json') }, 'Back up first'),
      h('button', { type: 'button', class: 'btn amber', onclick: () => {
        Object.keys(DB.stories).forEach((id) => { delete DB.stories[id]; });
        DB.current = null; saveDB();
        UI.pTitle = ''; UI.pIdea = ''; UI.impTitle = ''; UI.impText = ''; UI.kick = null; UI.kAns = {}; UI.kOther = {}; UI.kFrame = null;
        UI.opts = {}; UI.activeQ = null; UI.roll = null; UI.draft = ''; UI.err = '';
        confirmAll = false; confirmDel = null; UI.note = 'Deleted ' + word + '. You\'re starting fresh.'; render();
      } }, 'Delete ' + word),
      h('button', { type: 'button', class: 'btn', onclick: () => { confirmAll = false; render(); } }, 'Cancel')));
}

// ---------- the Library (redesigned Dec 8, 2026, to the wireframe in docs/ux-plan.md) ----------
// A top bar like the story workspace; two big actions (New idea, Bring in a
// script or treatment) that open their form below; then your stories as cards
// with how far along each one is.
import { parseLines, pageStarts } from '../script/parse';
import { pending } from '../story/revision';
const STAGES = ['Spine', 'Movements', 'Beats', 'Questions', 'Scenes', 'Pages', 'Script'];
const SAMPLE_INTRO = 'Last Resort is loaded where we left it. The spine, movements and beats are reviewed, so you\'re on step 4: the open questions. Pick one in the middle to work on it, or roll the dice on all of them.';

function progress(s: any): { n: number; label: string } {
  if (s.script != null) return { n: 7, label: 'Stage 7 of 7 · Script' };
  const ids = ['spine', 'movements', 'beats', 'questions', 'scenes', 'pages'];
  const k = ids.findIndex((id) => !stepInfo(s, id).done);
  const at = k < 0 ? 6 : k + 1;
  return { n: at, label: 'Stage ' + at + ' of 7 · ' + STAGES[at - 1] };
}
const lastTouched = (s: any) => { const hist = s.history || []; for (let i = hist.length - 1; i >= 0; i--) if (hist[i].at) return hist[i].at; return s.created || 0; };
function when(at: number) {
  if (!at) return '';
  const d = new Date(at), now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const y = new Date(now); y.setDate(now.getDate() - 1); if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
const openStory = (id: string) => { DB.current = id; saveDB(); UI.view = 'cop'; if (DB.stories[id] && DB.stories[id].script != null) UI.zoom = 'script'; UI.revOpen = undefined; UI.tpOpen = false; UI.checkMsg = ''; UI.opts = {}; UI.activeQ = null; UI.roll = null; UI.libMenu = false; render(); };
const loadSample = () => { makeStory({ ...JSON.parse(JSON.stringify(SEED)), reviewed: { spine: true, movements: true, beats: true } }, 'Last Resort', SAMPLE_INTRO); UI.view = 'cop'; UI.zoom = 'questions'; UI.opts = {}; UI.activeQ = null; UI.libMenu = false; render(); };
// The title and writer come from the script's title page when it has one, unless
// the writer already typed them (Dec 9, 2026).
function fromTitlePage(text: string, fallbackTitle = '') {
  const tp = titlePageInfo(text);
  if (!UI.impTitle) UI.impTitle = tp.title || fallbackTitle;
  if (UI.impAuthor == null && tp.author) UI.impAuthor = tp.author;
}
// Bringing in a file: Fountain, Final Draft, Word, PDF or text, read in the browser.
function loadImport(f: File) {
  UI.err = '';
  readAttachment(f, 220000).then((a) => { UI.impText = a.text; UI.impFile = a.name; fromTitlePage(a.text, a.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')); render(); })
    .catch((e) => { UI.err = (e && e.message) || 'Couldn’t read that file.'; render(); });
}
const dropAttrs = () => ({
  ondragover: (e: DragEvent) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add('dropping'); } },
  ondragleave: (e: DragEvent) => (e.currentTarget as HTMLElement).classList.remove('dropping'),
  ondrop: (e: DragEvent) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); (e.currentTarget as HTMLElement).classList.remove('dropping'); loadImport(f); },
});
const backupAll = () => backup(DB.stories, 'Story-COP-backup-' + new Date().toISOString().slice(0, 10) + '.json');

// What a card says under the bars (Dec 9, 2026): the stage; for a script, its
// length; and anything waiting on you (changes to review, open questions).
function cardMeta(s: any, label: string) {
  const bits: string[] = [label];
  if (s.script != null) { const n = pageStarts(parseLines(s.script || '')).length; bits.push(n + (n === 1 ? ' page' : ' pages')); }
  const wait = s.script != null ? pending(s).length : 0;
  const open = s.open ? s.open.length : 0;
  const flags = [wait ? h('span', { class: 'scard-flag' }, wait + (wait === 1 ? ' change' : ' changes') + ' to review') : null,
    open ? h('span', { class: 'scard-flag', style: 'color:#E8A33D' }, open + ' open ' + (open === 1 ? 'question' : 'questions')) : null].filter(Boolean);
  return h('div', { class: 'small muted scard-meta' }, h('span', null, bits.join(' · ')),
    flags.length ? h('span', { class: 'scard-flags' }, flags) : null);
}
function storyCard(s: any) {
  const p = progress(s);
  return h('div', { class: 'scard' },
    h('button', { type: 'button', class: 'scard-open', 'aria-label': 'Open ' + s.title, onclick: () => openStory(s.id) },
      h('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:nowrap;gap:10px' }, h('span', { class: 'scard-title' }, s.title), h('span', { class: 'small muted' }, when(lastTouched(s)))),
      s.logline ? h('div', { class: 'scard-log' }, s.logline) : null,
      h('div', { class: 'bars', 'aria-hidden': 'true' }, STAGES.map((_, i) => h('span', { class: i < p.n ? 'on' : '' }))),
      cardMeta(s, p.label)),
    h('button', { type: 'button', class: 'link grey small scard-del', onclick: () => { if (confirmDel === s.id) { delete DB.stories[s.id]; if (DB.current === s.id) DB.current = null; saveDB(); confirmDel = null; } else confirmDel = s.id; render(); } }, confirmDel === s.id ? 'Tap again to delete' : 'Delete'));
}

export function home() {
  const all = Object.values(DB.stories) as any[];
  const q = (UI.libFind || '').trim().toLowerCase();
  const stories = all.filter((s) => !q || (s.title + ' ' + (s.logline || '')).toLowerCase().includes(q)).sort((a, b) => lastTouched(b) - lastTouched(a));
  const open = UI.libOpen === undefined ? (all.length ? null : 'pitch') : UI.libOpen;
  const toggle = (k: string) => { UI.libOpen = open === k ? null : k; render(); const f = document.getElementById(k === 'pitch' ? 'pt' : 'impx'); if (f && UI.libOpen) f.focus(); };
  const action = (k: string, title: string, text: string) => h('button', { type: 'button', class: 'lib-action' + (open === k ? ' on' : ''), 'aria-expanded': open === k ? 'true' : 'false', onclick: () => toggle(k) }, h('span', { class: 'lib-action-t' }, title), h('span', { class: 'small muted' }, text));
  const menu = UI.libMenu ? h('div', { class: 'menu', role: 'menu', style: 'right:0' },
    h('button', { type: 'button', role: 'menuitem', class: 'mitem', onclick: loadSample }, 'Open the sample story'),
    h('button', { type: 'button', role: 'menuitem', class: 'mitem', onclick: () => { UI.libMenu = false; confirmAll = true; render(); } }, 'Start over…')) : null;

  const pitchForm = h('div', { class: 'card lib-form' + (open === 'pitch' ? '' : ' hidden'), style: 'display:flex;flex-direction:column;gap:10px' },
    titleRow('pt', 'Working title', UI.pTitle, 'e.g. Last Resort', (v) => { UI.pTitle = v; }, 'pa', UI.pAuthor ?? lastAuthor(), (v) => { UI.pAuthor = v; }),
    h('label', { for: 'pi', class: 'small muted' }, 'The idea, as rough or as detailed as you have it'),
    h('div', { class: 'row', style: 'align-items:flex-start;flex-wrap:nowrap' }, h('textarea', { id: 'pi', placeholder: 'Pitch it like you would across a table…', oninput: (e) => { UI.pIdea = e.target.value; } }, UI.pIdea), micBtn('pi')),
    h('div', { class: 'muted small' }, 'Next: I\'ll ask you about four questions that shape the movie, then draft the spine, movements and beats.'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: () => guard('pitch', startKick) }, 'Start developing')),
    confirmNew === 'pitch' ? confirmBox('pitch', startKick) : null);

  const importForm = h('div', { class: 'card lib-form' + (open === 'import' ? '' : ' hidden'), style: 'display:flex;flex-direction:column;gap:10px', ...dropAttrs() },
    h('div', { class: 'small muted' }, 'Upload a Fountain, Final Draft (.fdx), Word (.docx), PDF or text file, or paste it below. I\'ll read it, map its spine, movements and beats, and flag the biggest problems as open questions. A screenplay\'s pages come in too. This makes a new, separate story; the one you have open isn\'t touched.'),
    h('label', { class: 'dropzone', for: 'impfile' }, h('b', null, 'Drop a file here, or choose one'), h('span', { class: 'small muted' }, UI.impFile ? 'Loaded: ' + UI.impFile : '.fountain, .fdx, .docx, .pdf, .txt, .md'),
      h('input', { id: 'impfile', type: 'file', class: 'sr', accept: '.fountain,.fdx,.txt,.md,.spmd,.docx,.pdf,.rtf', onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) loadImport(f); } })),
    titleRow('impt', 'Title', UI.impTitle, 'Script title', (v) => { UI.impTitle = v; }, 'impa', UI.impAuthor ?? lastAuthor(), (v) => { UI.impAuthor = v; }),
    h('label', { for: 'impx', class: 'small muted' }, 'Or paste it' + (UI.impText ? ' (' + Math.round(UI.impText.length / 1000) + 'k characters loaded)' : '')),
    h('textarea', { id: 'impx', placeholder: 'INT. SOMEWHERE - NIGHT…', style: 'min-height:140px;font-family:Courier Prime,Courier,monospace', oninput: (e) => { UI.impText = e.target.value; }, onblur: () => { const t0 = UI.impTitle, a0 = UI.impAuthor; fromTitlePage(UI.impText); if (t0 !== UI.impTitle || a0 !== UI.impAuthor) render(); } }, UI.impText),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: () => guard('import', importScript) }, 'Analyze and bring it in'), h('span', { class: 'small muted' }, 'A feature script takes a couple of minutes.')),
    confirmNew === 'import' ? confirmBox('import', importScript) : null);

  return h('div', { class: 'lib' },
    h('header', { class: 'topbar' },
      h('span', { class: 'lib-brand' }, 'Story COP'),
      h('span', { style: 'flex:1' }),
      h('button', { type: 'button', class: 'btn wide-only', disabled: !all.length, onclick: backupAll }, 'Back up all'),
      h('label', { class: 'btn wide-only', style: 'display:inline-flex;align-items:center;cursor:pointer;position:relative' }, 'Restore', h('input', { type: 'file', accept: '.json', 'aria-label': 'Restore from a backup', style: 'position:absolute;inset:0;opacity:0;cursor:pointer', onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) restoreFile(f); } })),
      h('span', { class: 'tb-titlewrap' }, h('button', { type: 'button', class: 'btn', 'aria-label': 'More', 'aria-haspopup': 'menu', 'aria-expanded': UI.libMenu ? 'true' : 'false', onclick: () => { UI.libMenu = !UI.libMenu; render(); } }, '⋯'), menu)),
    h('main', { class: 'lib-main' },
      h('div', { class: 'lib-actions' },
        action('pitch', 'New idea', 'Pitch it, typed or spoken. I\'ll ask four questions, then draft the spine, movements and beats.'),
        action('import', 'Bring in a script or treatment', 'Upload or paste a Fountain, Final Draft, Word, PDF or text file. I\'ll map it into stages so you can keep developing it.')),
      UI.kick && !major() ? h('div', { class: 'card row', style: 'justify-content:space-between' }, h('span', null, 'You were answering the opening questions for “' + (UI.kick.title || 'Untitled') + '”.'), h('button', { type: 'button', class: 'btn amber', onclick: () => { UI.view = 'kick'; render(); } }, 'Back to the questions')) : null,
      pitchForm, importForm,
      major() ? progCard() : null,
      status(),
      h('div', { class: 'row lib-head' }, h('h2', null, 'Your stories'), h('span', { style: 'flex:1' }),
        all.length > 1 ? h('input', { id: 'libfind', type: 'search', 'aria-label': 'Find a story', placeholder: 'Find a story', value: UI.libFind || '', style: 'max-width:240px', oninput: (e) => { UI.libFind = e.target.value; render(); const f = document.getElementById('libfind') as HTMLInputElement; if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } } }) : null),
      stories.length ? h('div', { class: 'lib-grid' }, stories.map(storyCard))
        : h('div', { class: 'card lib-empty' }, all.length ? 'No story matches “' + UI.libFind + '”.' : h('div', null, h('div', { style: 'font-weight:600;margin-bottom:4px' }, 'No stories yet.'), h('div', { class: 'small muted' }, 'Start with a new idea above, bring in a script, or open the sample to see how it works.'))),
      h('div', { class: 'row lib-foot' },
        h('button', { type: 'button', class: 'btn', onclick: loadSample }, 'Load Last Resort (sample)'),
        h('button', { type: 'button', class: 'btn narrow-only', disabled: !all.length, onclick: backupAll }, 'Back up all stories')),
      all.length || confirmAll ? clearAll(all.length) : null));
}
