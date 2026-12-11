// Stage 7, Script (Dec 8, 2026: docs/ux-plan.md, step 5). Before the script
// exists: join the pages into one script. After: the script editor with a
// navigator (Scenes, Characters), Go to, Find & replace, and the title page.
import type { Story } from '../story/types';
import { saveDB, cur } from '../story/db';
import { startScript } from '../story/script';
import { titlePageRow, titlePageLine } from './titlePageRow';
import { parseLines, pageStarts, scenesOf, charactersOf, sceneRanges } from '../script/parse';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { findHost, scriptEditor, editorView, jumpToLine, highlight, openFind, currentLine, onRevisionAction, jumpToPos, hasSelection } from './scriptEditor';
import { pending, acceptEdit, rejectEdit, acceptAll, rejectAll, acceptSome, rejectSome, locate } from '../story/revision';
import { focusComposer } from './common';
import { flashSaved } from './topBar';
import { readBar, toggleRead } from './tableRead';

onRevisionAction({ accept: acceptEdit, reject: rejectEdit });

// The changes waiting for a decision (redesigned Dec 9, 2026). A short header
// with the count and Accept all / Reject all; then the changes grouped by the
// plan item they carry out, each group folded to one line with its own Accept
// and Reject; then, folded, what changed scene by scene. The panel itself folds
// to its header to give the script room.
const planNo = (why: string) => { const m = /^\s*(\d+)\s*[:.]\s*/.exec(why || ''); return m ? Number(m[1]) : 0; };
const plainWhy = (why: string) => (why || '').replace(/^\s*\d+\s*[:.]\s*/, '');
function itemsOf(r): { k: number; title: string }[] {
  if (r.items && r.items.length) return r.items;
  // Older revisions keep the plan only in the note: "1. Title; 2. Title".
  const out = []; const re = /(?:^|;\s*)(\d+)\.\s+([^;]+?)(?=;\s*\d+\.\s|$)/g; let m;
  while ((m = re.exec(r.note || ''))) out.push({ k: Number(m[1]), title: m[2].trim() });
  return out;
}
function reviewPanel(st: Story) {
  const r = st.revision; const wait = pending(st); if (!r || !wait.length) return null;
  UI.revGroups = UI.revGroups || {};
  // Open right after the Editor makes the changes; folded to one line when you
  // come back to the story later, so the script gets the room (Dec 9, 2026).
  const open = UI.revOpen === true;
  const scenes = sceneRanges(st.script || '');
  const sceneAt = (e) => { const p = locate(st.script || '', e); const sc = scenes.filter((x) => x.from <= p).pop(); return sc ? sc.n : 0; };
  const items = itemsOf(r);
  const groups = items.map((it) => ({ key: 'p' + it.k, title: it.k + '. ' + it.title, edits: wait.filter((e) => planNo(e.why) === it.k) })).filter((g) => g.edits.length);
  const rest = wait.filter((e) => !groups.some((g) => g.edits.includes(e)));
  if (rest.length) groups.push({ key: 'rest', title: groups.length ? 'Other changes' : 'Changes', edits: rest });
  const nScenes = new Set(wait.map(sceneAt)).size;
  const row = (e) => { const n = sceneAt(e); const k = r.edits.indexOf(e) + 1;
    return h('div', { class: 'revrow' },
      h('button', { type: 'button', class: 'revgo', title: 'Show it in the script', onclick: () => jumpToPos(locate(st.script || '', e)) },
        h('span', { class: 'revscene' }, n ? 'Scene ' + n : 'Change ' + k), h('span', null, plainWhy(e.why) || 'Change ' + k)),
      h('button', { type: 'button', class: 'btn sm', 'aria-label': 'Accept change ' + k + ' (list)', onclick: () => acceptEdit(e.id) }, 'Accept'),
      h('button', { type: 'button', class: 'btn sm', onclick: () => rejectEdit(e.id) }, 'Reject')); };
  const group = (g) => { const isOpen = !!UI.revGroups[g.key] || groups.length === 1; const ids = g.edits.map((e) => e.id);
    return h('div', { class: 'revgroup' + (isOpen ? ' open' : '') },
      h('div', { class: 'revghead' },
        groups.length > 1 ? h('button', { type: 'button', class: 'revgtoggle', 'aria-expanded': isOpen ? 'true' : 'false', onclick: () => { UI.revGroups[g.key] = !isOpen; render(); } },
          h('span', { class: 'tcaret', 'aria-hidden': 'true' }, isOpen ? '▾' : '▸'), h('span', { class: 'revgtitle' }, g.title), h('span', { class: 'revcount' }, g.edits.length + (g.edits.length === 1 ? ' change' : ' changes')))
          : h('span', { class: 'revgtitle' }, g.title),
        groups.length > 1 ? h('span', { class: 'row', style: 'gap:6px;flex-wrap:nowrap' },
          h('button', { type: 'button', class: 'btn sm', disabled: !!UI.busy, onclick: () => acceptSome(ids, g.title) }, 'Accept ' + (ids.length === 1 ? 'it' : 'these ' + ids.length)),
          h('button', { type: 'button', class: 'btn sm', disabled: !!UI.busy, onclick: () => rejectSome(ids) }, 'Reject')) : null),
      isOpen ? h('div', { class: 'revrows' }, g.edits.map(row)) : null); };
  const notes = r.scenes && r.scenes.length ? r.scenes : null;
  return h('section', { class: 'card review' + (open ? '' : ' folded'), 'aria-label': 'Changes to review' },
    h('div', { class: 'revhead' },
      h('button', { type: 'button', class: 'revfold', 'aria-expanded': open ? 'true' : 'false', title: open ? 'Fold this panel' : 'Show the changes', onclick: () => { UI.revOpen = !open; render(); } },
        h('span', { class: 'tcaret', 'aria-hidden': 'true' }, open ? '▾' : '▸'),
        h('span', { class: 'label', style: 'color:#6FC7B8' }, 'Tracked changes'),
        h('span', { class: 'revtotal' }, wait.length + (wait.length === 1 ? ' change' : ' changes') + ' to review' + (nScenes > 1 ? ' · ' + nScenes + ' scenes' : ''))),
      h('span', { style: 'flex:1' }),
      open ? null : h('button', { type: 'button', class: 'btn sm', onclick: () => { UI.revOpen = true; render(); } }, 'Review'),
      h('button', { type: 'button', class: 'btn tealfill sm', disabled: !!UI.busy, onclick: acceptAll }, 'Accept all'),
      h('button', { type: 'button', class: 'btn sm', disabled: !!UI.busy, onclick: rejectAll }, 'Reject all')),
    open ? h('div', { class: 'revbody' },
      h('div', { class: 'small muted' }, 'Each change is marked in the script, struck through and highlighted. ' + (groups.length > 1 ? 'They’re grouped by the plan item they carry out; open one to go through its changes.' : 'Click one to see it in the script.') +
        (r.dropped ? ' ' + r.dropped + (r.dropped === 1 ? ' suggestion didn’t match the script and was left out.' : ' suggestions didn’t match the script and were left out.') : '')),
      groups.map(group),
      notes || r.summary ? h('details', { class: 'revnotes' }, h('summary', null, notes ? 'What changed, scene by scene (' + notes.length + ')' : 'What the Editor says it changed'),
        notes ? h('ul', null, notes.map((x) => h('li', null, h('b', null, x.n ? 'Scene ' + x.n + '. ' : ''), x.text))) : h('p', null, r.summary)) : null) : null);
}

function outline(text: string) {
  const els = parseLines(text); const starts = pageStarts(els); const last = text.split('\n').length - 1;
  const scenes = scenesOf(els, starts, last);
  return { els, starts, scenes, chars: charactersOf(els, scenes) };
}

function navigator(st: Story) {
  const o = outline(st.script || '');
  const tab = UI.navTab || 'scenes';
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Navigator' },
    [['scenes', 'Scenes (' + o.scenes.length + ')'], ['chars', 'Characters (' + o.chars.length + ')']].map(([id, l]) =>
      h('button', { type: 'button', class: tab === id ? 'on' : '', 'aria-pressed': tab === id ? 'true' : 'false', onclick: () => { UI.navTab = id; render(); } }, l)));
  let body;
  if (tab === 'scenes') {
    const here = currentLine();
    body = o.scenes.length ? o.scenes.map((s) => h('button', { type: 'button', class: 'navitem' + (here >= s.line && here <= s.end ? ' on' : ''), onclick: () => jumpToLine(s.line) },
      h('span', { class: 'n' }, s.n), h('span', { class: 'navtext' }, s.heading), h('span', { class: 'small muted' }, 'p. ' + s.page)))
      : h('div', { class: 'small muted' }, 'No scene headings yet. A scene heading starts with INT. or EXT.');
  } else {
    const sel = UI.charSel;
    const c = sel && o.chars.find((x) => x.name === sel);
    const step = (d: number) => { if (!c) return; const i = ((UI.charIdx || 0) + d + c.speeches.length) % c.speeches.length; UI.charIdx = i; jumpToLine(c.speeches[i]); render(); };
    body = [
      c ? h('div', { class: 'charstep' }, h('b', null, c.name),
        h('div', { class: 'row', style: 'gap:6px' },
          h('button', { type: 'button', class: 'btn', onclick: () => step(-1) }, '‹ Previous'),
          h('span', { class: 'small muted' }, ((UI.charIdx || 0) + 1) + ' of ' + c.speeches.length),
          h('button', { type: 'button', class: 'btn', onclick: () => step(1) }, 'Next ›')),
        h('button', { type: 'button', class: 'link grey small', onclick: () => { UI.charSel = null; highlight(null); render(); } }, 'Stop highlighting')) : null,
      o.chars.length ? o.chars.map((x) => h('button', { type: 'button', class: 'navitem' + (sel === x.name ? ' on' : ''), title: 'Highlight ' + x.name + '\'s lines', onclick: () => { UI.charSel = x.name; UI.charIdx = 0; highlight(x.name); jumpToLine(x.speeches[0]); render(); } },
        h('span', { class: 'navtext' }, x.name), h('span', { class: 'small muted' }, x.speeches.length + (x.speeches.length === 1 ? ' speech' : ' speeches') + ' · ' + x.scenes + (x.scenes === 1 ? ' scene' : ' scenes'))))
        : h('div', { class: 'small muted' }, 'No one speaks yet.')];
  }
  return h('aside', { class: 'scriptnav', 'aria-label': 'Script navigator' }, tabs, h('div', { class: 'navlist' }, body));
}

function goTo(st: Story) {
  const go = () => {
    const n = parseInt(UI.gotoN || '', 10); if (!n) return;
    const o = outline(st.script || '');
    if ((UI.gotoKind || 'page') === 'page') { const s = o.starts[Math.min(n, o.starts.length) - 1]; if (s != null) jumpToLine(s); }
    else { const s = o.scenes[Math.min(n, o.scenes.length) - 1]; if (s) jumpToLine(s.line); }
  };
  const kind = h('select', { 'aria-label': 'Go to', onchange: (e) => { UI.gotoKind = e.target.value; } },
    ['page', 'scene'].map((k) => { const op = h('option', { value: k }, k === 'page' ? 'Page' : 'Scene') as HTMLOptionElement; if ((UI.gotoKind || 'page') === k) op.selected = true; return op; }));
  return h('div', { class: 'row goto', style: 'gap:6px;flex-wrap:nowrap' }, h('span', { class: 'small muted' }, 'Go to'), kind,
    h('input', { id: 'gotoN', 'aria-label': 'Number', inputmode: 'numeric', value: UI.gotoN || '', style: 'width:64px', oninput: (e) => { UI.gotoN = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') go(); } }),
    h('button', { type: 'button', class: 'btn', onclick: go }, 'Go'));
}

// Zoom (Dec 8, 2026): Fit sizes the page to the width; − and + step through
// fixed sizes (100% = 12-point Courier at normal screen size). Remembered.
const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
function setZoom(z: number | null) {
  UI.scriptZoom = z; try { localStorage.setItem('storycop.zoom', z ? String(z) : ''); } catch (e) { /* private mode */ }
  render(); const v = editorView(); if (v) v.requestMeasure();
}
function zoomCtl() {
  if (UI.scriptZoom === undefined) { let z = null; try { z = parseFloat(localStorage.getItem('storycop.zoom') || '') || null; } catch (e) { /* */ } UI.scriptZoom = z; }
  const z = UI.scriptZoom;
  const now = () => { if (z) return z; const p = document.querySelector('.scriptpaper'); return p ? parseFloat(getComputedStyle(p).fontSize) / 14 : 1; };
  const step = (d: number) => { const c = now(); const n = d > 0 ? ZOOMS.find((x) => x > c + 0.01) : [...ZOOMS].reverse().find((x) => x < c - 0.01); if (n) setZoom(n); };
  return h('div', { class: 'seg zoomctl', role: 'group', 'aria-label': 'Zoom' },
    h('button', { type: 'button', 'aria-label': 'Zoom out', title: 'Zoom out', disabled: !!z && z <= ZOOMS[0], onclick: () => step(-1) }, '−'),
    h('button', { type: 'button', class: z ? '' : 'on', 'aria-pressed': z ? 'false' : 'true', title: 'Fit the page to the width', onclick: () => setZoom(null) }, z ? Math.round(z * 100) + '%' : 'Fit'),
    h('button', { type: 'button', 'aria-label': 'Zoom in', title: 'Zoom in', disabled: !!z && z >= ZOOMS[ZOOMS.length - 1], onclick: () => step(1) }, '+'));
}

function stats(text: string) { const o = outline(text); return o.starts.length + (o.starts.length === 1 ? ' page' : ' pages') + ' · ' + o.scenes.length + (o.scenes.length === 1 ? ' scene' : ' scenes'); }

// After the editor saves (a pause in typing): refresh the save label, the page
// count and the navigator without redrawing the editor.
function afterSave() {
  const st = cur(); if (!st) return;
  flashSaved();
  const s = document.querySelector('.scriptstats'); if (s) s.textContent = stats(st.script || '');
  const nav = document.querySelector('.scriptnav'); if (nav) nav.replaceWith(navigator(st));
}

export function scriptStage(st: Story) {
  if (st.script == null) {
    const n = Object.keys(st.pages || {}).filter((k) => (st.pages[k] || '').trim()).length;
    return h('div', { class: 'card', style: 'max-width:720px;display:flex;flex-direction:column;gap:10px' },
      h('b', null, 'Bring it all together'),
      h('div', null, 'This joins the pages of every movement into one screenplay you can read, edit, search and move around in, like Final Draft. From then on the script is the master copy: stages 1–6 stay open as reference, but you edit only the script.'),
      h('div', { class: 'small muted' }, n ? n + ' of ' + st.movements.length + ' movements have pages.' + (n < st.movements.length ? ' Movements without pages are left out; you can write them in the script.' : '') : 'No pages yet. Write pages in stage 6 first, or start an empty script and write it here.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: startScript }, n ? 'Join the pages into one script' : 'Start an empty script')));
  }
  // Tools and the note box across the top; below them the navigator beside the
  // page, which scrolls in its own box (Dec 8, 2026).
  return [
    h('div', { class: 'row scripttools' },
      h('span', { class: 'small muted scriptstats' }, stats(st.script)),
      zoomCtl(),
      UI.tpOpen ? null : titlePageLine(st),
      h('span', { style: 'flex:1' }),
      goTo(st),
      h('button', { type: 'button', class: 'btn', title: 'Find and replace (Ctrl+F)', onclick: openFind }, 'Find & replace'),
      h('button', { type: 'button', class: 'btn' + (UI.read && UI.read.open ? ' on' : ''), title: 'Hear the script read aloud, a voice for each character', onclick: toggleRead }, '▶ Table read'),
      // Revising happens in the conversation with the Editor (Dec 8, 2026).
      // Shown when the Editor is hidden; with it open, its message box is right there (Dec 10, 2026).
      UI.edOpen ? null : h('button', { type: 'button', class: 'btn amber', title: 'Talk it through, attach a critique, and get a plan of changes', onclick: () => focusComposer() }, 'Revise with the Editor')),
    UI.tpOpen ? titlePageRow(st, 'st') : null,
    reviewPanel(st),
    h('div', { class: 'scriptwrap' },
      navigator(st),
      h('div', { class: 'scriptmain' }, findHost, readBar(st),
        h('div', { class: 'paperwrap' }, h('div', { class: 'paper scriptpaper', style: UI.scriptZoom ? 'font-size:' + (14 * UI.scriptZoom) + 'px' : '' }, scriptEditor(st.script, st.id, afterSave, pending(st))))))];
}

