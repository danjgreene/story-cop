// The Stories screen: pitch a new idea, import a script, open or back up stories.
import { DB, saveDB } from '../story/db';
import { makeStory } from '../story/store';
import { SEED } from '../story/samples';
import { backup, restoreFile } from '../story/backup';
import { startKick, importScript } from '../ai/tasks';
import { loadScriptFile } from '../import/loadScript';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { major, progCard } from './progress';
import { micBtn, status } from './common';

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

export function home() {
  const stories = Object.values(DB.stories);
  return h('div', { class: 'home' },
    h('div', null, h('div', { class: 'title', style: 'font-size:22px' }, 'Story COP'), h('div', { class: 'muted' }, 'From a one-line idea to pages, with a story editor beside you.')),
    h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:10px' },
      h('div', { class: 'label' }, 'New idea'),
      h('label', { for: 'pt', class: 'small muted' }, 'Working title'),
      h('input', { id: 'pt', value: UI.pTitle, placeholder: 'e.g. Last Resort', oninput: (e) => { UI.pTitle = e.target.value; } }),
      h('label', { for: 'pi', class: 'small muted' }, 'The idea: as rough or as detailed as you have it'),
      h('div', { class: 'row', style: 'align-items:flex-start;flex-wrap:nowrap' }, h('textarea', { id: 'pi', placeholder: 'Pitch it like you would across a table…', oninput: (e) => { UI.pIdea = e.target.value; } }, UI.pIdea), micBtn('pi')),
      h('div', { class: 'muted small' }, 'Next: I\'ll ask you about four questions that shape the movie, then draft the spine, movements and beats.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: () => guard('pitch', startKick) }, 'Start developing'), status()),
      confirmNew === 'pitch' ? confirmBox('pitch', startKick) : null),
    major() ? progCard() : null,
    h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:10px' },
      h('div', { class: 'label' }, 'Bring in an existing script'),
      h('div', { class: 'small muted' }, 'Upload a Fountain, Final Draft (.fdx) or text file, or paste the script. I\'ll read it, map its spine, movements and beats, flag the biggest problems as open questions, and split your pages so you can keep developing it here. For a PDF, copy its text and paste it in.'),
      h('label', { for: 'impfile', class: 'small muted' }, 'Script file'),
      h('input', { id: 'impfile', type: 'file', accept: '.fountain,.fdx,.txt,.md,.spmd', onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) loadScriptFile(f); } }),
      h('label', { for: 'impt', class: 'small muted' }, 'Title'),
      h('input', { id: 'impt', value: UI.impTitle, placeholder: 'Script title', oninput: (e) => { UI.impTitle = e.target.value; } }),
      h('label', { for: 'impx', class: 'small muted' }, 'Or paste the script' + (UI.impText ? ' (' + Math.round(UI.impText.length / 1000) + 'k characters loaded)' : '')),
      h('textarea', { id: 'impx', placeholder: 'INT. SOMEWHERE - NIGHT…', style: 'min-height:120px;font-family:Courier Prime,Courier,monospace', oninput: (e) => { UI.impText = e.target.value; } }, UI.impText),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: () => guard('import', importScript) }, 'Analyze and bring it in'), h('span', { class: 'small muted' }, 'A feature script takes a couple of minutes.')),
      confirmNew === 'import' ? confirmBox('import', importScript) : null),
    h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:8px' },
      h('div', { class: 'label' }, 'Your stories'),
      stories.length ? stories.map((s) => h('div', { class: 'row li', style: 'justify-content:space-between' },
        h('button', { type: 'button', class: 'link', style: 'color:#ECE6DA;font-weight:600', onclick: () => { DB.current = s.id; saveDB(); UI.view = 'cop'; UI.opts = {}; UI.activeQ = null; UI.roll = null; render(); } }, s.title),
        h('span', { class: 'small muted' }, 'v' + (s.version || 1) + ' · ' + s.open.length + ' open'),
        h('button', { type: 'button', class: 'link grey small', onclick: () => { if (confirmDel === s.id) { delete DB.stories[s.id]; if (DB.current === s.id) DB.current = null; saveDB(); confirmDel = null; } else confirmDel = s.id; render(); } }, confirmDel === s.id ? 'Tap again to delete' : 'Delete'))) : h('div', { class: 'muted' }, 'None yet.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', disabled: !stories.length, onclick: () => backup(DB.stories, 'Story-COP-backup-' + new Date().toISOString().slice(0, 10) + '.json') }, 'Back up all stories'),
        h('label', { class: 'btn', style: 'display:inline-flex;align-items:center;cursor:pointer;position:relative' }, 'Restore from a backup', h('input', { type: 'file', accept: '.json', style: 'position:absolute;inset:0;opacity:0;cursor:pointer', onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) restoreFile(f); } }))),
      status(),
      stories.length ? clearAll(stories.length) : null,
      h('div', null, h('button', { type: 'button', class: 'btn', onclick: () => { makeStory({ ...JSON.parse(JSON.stringify(SEED)), reviewed: { spine: true, movements: true, beats: true } }, 'Last Resort', 'Last Resort is loaded where we left it. The spine, movements and beats are reviewed, so you\'re on step 4: the open questions. Pick one in the middle to work on it, or roll the dice on all of them.'); UI.view = 'cop'; UI.zoom = 'questions'; UI.opts = {}; UI.activeQ = null; render(); } }, 'Load Last Resort (sample)'))));
}
