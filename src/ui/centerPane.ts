// The stage rail (Spine → … → Pages) and the stage area: the current stage's
// header, its content, and the "Yes, on to…" bar fixed at the bottom.
// (Layout redesigned Dec 8, 2026: see docs/ux-plan.md, step 1.)
import type { Story } from '../story/types';
import { mutate } from '../story/store';
import { startRoll, zoomOut, buildScenes, writePages, revisePages, askTake } from '../ai/tasks';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { major, progCard } from './progress';
import { focusComposer, micBtn } from './common';
import { structPanel } from './structPanel';
import { screenplayView } from './screenplay';
import { openSheet } from './sheet';
import { questionsStage } from './questions';
import { attachBtn, attachChips, dropAttrs } from './attach';
import { setRailMin } from './layout';
import { scriptStage } from './scriptStage';
import { stopRead } from './tableRead';
import { checkPanel } from './storyCheckPanel';
import { pendingUpdates } from '../story/storyCheck';
import { checkStory } from '../ai/storyCheck';
import { jumpToLine } from './scriptEditor';
import { parseLines, pageStarts, scenesOf } from '../script/parse';
import { isChanged, stageHasChanges, seen } from './changes';

const NEW = () => h('span', { class: 'chgtag' }, 'changed');
const mk = (key: string, base: string) => base + (isChanged(key) ? ' changed' : '');

export const STEPS = [['spine', 'Spine'], ['movements', 'Movements'], ['beats', 'Beats'], ['questions', 'Questions'], ['scenes', 'Scenes'], ['pages', 'Pages'], ['script', 'Script']];
export function stepInfo(st: Story, id: string) {
  const rv = st.reviewed || {};
  // Once the script exists the earlier stages are finished reference (Dec 9, 2026);
  // only open questions still count, since answers you lock steer the script.
  if (st.script != null && id === 'script') return { done: true, s: 'The master copy' };
  if (st.script != null && id === 'scenes') { const n = scenesOf(parseLines(st.script), [], 0).length; return { done: true, s: n + (n === 1 ? ' scene' : ' scenes') + ' in the script' }; }
  if (st.script != null && id === 'pages') return { done: true, s: 'In the script' };
  if (st.script != null && ['spine', 'movements', 'beats'].includes(id)) { const n = pendingUpdates(st, id).length; return n ? { done: false, s: n + (n === 1 ? ' update' : ' updates') + ' from the script' } : { done: true, s: st.scriptChanged ? 'Reference · script changed' : 'Reference' }; }
  if (st.script != null && id !== 'questions') return { done: true, s: 'Reference' };
  if (['spine', 'movements', 'beats'].includes(id)) return rv[id] ? { done: true, s: 'Reviewed' } : { done: false, s: st.stale ? 'Draft · needs a refresh' : 'Draft ready to review' };
  if (id === 'questions') return st.open.length ? { done: false, s: st.open.length + ' open' } : { done: true, s: 'All answered' };
  if (id === 'scenes') return !st.scenes.length ? { done: false, s: 'Not built yet' } : st.scenesStale ? { done: false, s: 'Needs a rebuild' } : rv.scenes ? { done: true, s: st.scenes.length + ' scenes · reviewed' } : { done: false, s: st.scenes.length + ' scenes to review' };
  if (id === 'script') return st.script != null ? { done: false, s: 'The master copy' } : { done: false, s: 'Not started' };
  const n = Object.keys(st.pages || {}).length, t = st.movements.length;
  return { done: n >= t && t > 0, s: n ? n + ' of ' + t + ' movements written' : 'Not written yet' };
}
export function go(id: string) { if (id !== 'script') stopRead(); if (id !== UI.zoom) seen(UI.zoom); if (UI.zoom !== 'questions') UI.lastZoom = UI.zoom; UI.zoom = id; UI.mtab = 'story'; UI.menu = null; render(); const c = document.querySelector('.stagescroll'); if (c) c.scrollTop = 0; }
function approve(id: string, next: string) { mutate('Reviewed: ' + id, (st) => { st.reviewed = st.reviewed || {}; st.reviewed[id] = true; }); go(next); }
function nextCard(st: Story) {
  const B2 = (label, onclick, cls?) => h('button', { type: 'button', class: 'btn ' + (cls || ''), disabled: !!UI.busy, onclick }, label);
  const card = (q, ...btns) => h('div', { class: 'next' }, h('div', { style: 'font-weight:600' }, q), h('div', { class: 'row' }, btns));
  const z = UI.zoom, n = st.open.length;
  // Stage 7 (Dec 8, 2026): once the script exists, stages 1–6 are reference only.
  if (z === 'script') {
    if (st.script == null) return null;
    // The story check, from the script stage too (Dec 10, 2026).
    const n = pendingUpdates(st).length;
    const msg = UI.checking === st.id ? 'Checking the story against the script…' : st.scriptChanged ? 'The script saves as you type. It has changed since the story was last checked against it.' : n ? n + (n === 1 ? ' suggested story update' : ' suggested story updates') + ' from the script ' + (n === 1 ? 'is' : 'are') + ' waiting on the stages marked in the rail.' : UI.checkMsg ? UI.checkMsg : 'The script saves as you type. Undo and History keep each editing session.';
    return card(msg, st.scriptChanged && UI.checking !== st.id ? B2('Check the story', () => checkStory()) : null, B2('Export →', () => openSheet('export'), 'amber'));
  }
  if (st.script != null && z === 'questions') return card('Answers you lock become canon, which the Editor follows in the script.', B2('Back to the script →', () => go('script'), 'amber'));
  if (st.script != null) return card(h('span', null, ['scenes', 'pages'].includes(z) ? 'Reference only: the script is now the master copy, and this follows it. ' : 'Reference only: the script is now the master copy. This changes only through updates from the script that you accept. ', h('span', { class: 'small muted', style: 'font-weight:400' }, 'To rework the story itself, start a new version from the title menu.')), B2('Back to the script →', () => go('script'), 'amber'));
  if (z === 'spine') return card('Does the spine feel right?', B2('Change something', () => focusComposer('About the spine: ')), B2('Yes, on to Movements →', () => approve('spine', 'movements'), 'amber'));
  if (z === 'movements') return card('Do the movements hold up?', B2('Change something', () => focusComposer('About the movements: ')), B2('Yes, on to Beats →', () => approve('movements', 'beats'), 'amber'));
  if (z === 'beats') return card('Do the beats work?', B2('Change something', () => focusComposer('About the beats: ')), n ? B2('Yes, on to the open questions (' + n + ') →', () => approve('beats', 'questions'), 'amber') : B2('Yes, on to Scenes →', () => approve('beats', 'scenes'), 'amber'));
  if (z === 'questions') {
    if (st.stale) return card('You\'ve made decisions since the story was drafted. Fold them in before building scenes.', n ? B2('Roll the dice on the rest (' + n + ')', () => { go('questions'); startRoll(st.open.map((o) => o.id)); }, 'teal') : null, B2('Zoom out: update the story', zoomOut, 'amber'));
    if (n) return card('Answer what you can. Anything still open stays flagged in the scenes.', B2('Roll the dice on all ' + n, () => { go('questions'); startRoll(st.open.map((o) => o.id)); }, 'teal'), B2('Skip to Scenes →', () => go('scenes')));
    return card('Every question is answered.', B2('On to Scenes →', () => go('scenes'), 'amber'));
  }
  if (z === 'scenes') {
    if (!st.scenes.length || st.scenesStale) return card(st.scenesStale ? 'The story changed since these scenes were built.' : 'Ready to break the beats into about ' + Math.round(st.runtime / 1.8) + ' scenes?', B2(st.scenesStale ? 'Rebuild the scene list' : 'Build the scene list', buildScenes, 'amber'));
    return card('Do the scenes work?', B2('Rebuild', buildScenes), B2('Yes, on to Pages →', () => approve('scenes', 'pages'), 'amber'));
  }
  const m = UI.pageM, t = st.movements.length;
  if (!st.pages[m]) return card('Write the pages for movement ' + m + ', "' + ((st.movements[m - 1] || {} as any).title || '') + '"?', B2('Write pages', () => writePages(m), 'amber'));
  if (m < t) return card('Movement ' + m + ' is written.', B2('Rewrite', () => writePages(m)), B2('Next: movement ' + (m + 1) + ' →', () => { UI.pageM = m + 1; go('pages'); }, 'amber'));
  return card('That\'s the whole draft. Next, bring it together as one script you can edit, or keep giving notes here.', B2('Rewrite this movement', () => writePages(m)), B2('On to the script →', () => go('script'), 'amber'));
}
// "Clear these pages" (Dec 8, 2026): empties one movement's pages after a check.
// Undo brings them back.
function clearPagesRow(m: number) {
  if (UI.clearPages !== m) return h('div', { class: 'row clearpages' }, h('button', { type: 'button', class: 'link grey small', disabled: !!UI.busy, onclick: () => { UI.clearPages = m; render(); } }, 'Clear these pages'));
  return h('div', { class: 'card clearpages', style: 'display:flex;flex-direction:column;gap:8px' }, h('div', null, 'Clear the pages for movement ' + m + '? The movement goes back to "Write pages". You can Undo this.'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', onclick: () => { UI.clearPages = undefined; mutate('Cleared pages: movement ' + m, (s) => { delete s.pages[m]; }); } }, 'Clear pages'),
      h('button', { type: 'button', class: 'btn', onclick: () => { UI.clearPages = undefined; render(); } }, 'Cancel')));
}
// "Revise these pages" (Dec 8, 2026): a note in, the movement's pages rewritten
// to follow it, everything else kept. Undo brings the previous pages back.
function reviseBox(st: Story) {
  const m = UI.pageM; if (UI.zoom !== 'pages' || !st.pages[m] || major()) return null;
  const run = () => revisePages(m, UI.revNote || '');
  return h('div', { class: 'card revise', style: 'display:flex;flex-direction:column;gap:8px', ...dropAttrs('pages') },
    h('label', { for: 'revnote', style: 'font-weight:600' }, 'Revise these pages'),
    h('div', { class: 'small muted' }, 'Give a note, or attach one. “What do you think?” gets the Editor’s take first and changes nothing. “Revise” rewrites movement ' + m + ' to follow the note, keeping everything else; Undo brings the old pages back.'),
    attachChips('pages'),
    h('div', { class: 'row', style: 'flex-wrap:nowrap' }, micBtn('revnote'), attachBtn('pages'),
      h('input', { id: 'revnote', value: UI.revNote || '', placeholder: 'e.g. Make Gary\'s first speech shorter and drier', oninput: (e) => { UI.revNote = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } } }),
      // "What do you think?" asks the Editor first; nothing changes (Dec 8, 2026).
      h('button', { type: 'button', class: 'btn', disabled: !!UI.busy, title: 'Hear the Editor’s take first. Nothing changes.', onclick: () => askTake('pages') }, 'What do you think?'),
      h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: run }, 'Revise')));
}
const HINT = {
  spine: ['Spine', 'The core of your movie: what your hero wants, what they really need, and what the story is arguing. Everything else is built from this, so get it right first.'],
  movements: ['Movements', 'The movie in big blocks, with run times and what the audience should feel in each one.'],
  beats: ['Beats', 'Every story event, in order. Each one should be caused by something that came before it.'],
  questions: ['Open questions', 'Decisions the story still needs. Pick one to work on: choose an option, write your own, or roll the dice and let me decide. When you\'ve answered some, zoom out to fold them into the story.'],
  scenes: ['Scenes', 'The beats broken into actual scenes, with a location and what happens in each, sized to your run time.'],
  pages: ['Pages', 'Screenplay pages, written one movement at a time from the scenes.'],
  script: ['Script', 'The whole screenplay in one place. Edit it like Final Draft; jump by scene, page or character.']
};

// The stage rail: always visible on wide screens, numbers only at medium width.
export function rail(st: Story) {
  // The rail shrinks to numbers (Dec 9, 2026); hover a number for the stage's name
  // (a styled label beside it, not the browser's tooltip as well).
  return h('nav', { class: 'rail' + (UI.railMin ? ' min' : ''), 'aria-label': 'Stages' },
    h('div', { class: 'railtop' }, h('span', { class: 'label railhead' }, 'Stages'),
      h('button', { type: 'button', class: 'railtoggle', 'aria-label': UI.railMin ? 'Show stage names' : 'Shrink the stages to numbers', title: UI.railMin ? 'Show stage names' : 'Shrink to numbers', onclick: () => setRailMin(!UI.railMin) }, UI.railMin ? '»' : '«')),
    STEPS.map(([id, l], i) => { const inf = stepInfo(st, id);
      return h('button', { type: 'button', class: 'step' + (UI.zoom === id ? ' on' : ''), 'aria-current': UI.zoom === id ? 'step' : null, onclick: () => go(id) },
        h('span', { class: 'dot' + (inf.done ? ' done' : '') }, inf.done ? '✓' : String(i + 1)), h('span', { class: 'stepname' }, h('span', { style: 'font-weight:600;display:block' }, l), h('span', { class: 's' }, inf.s)), pendingUpdates(st, id).length ? h('span', { class: 'chgdot drift', title: 'Suggested updates from the script' }) : UI.zoom !== id && stageHasChanges(id) ? h('span', { class: 'chgdot', title: 'Changed since you last looked' }) : null); }),
    // Canon opens from the top bar (and the phone tabs), not here too (Dec 9, 2026).
  );
}

// The script's scenes, read from its scene headings; click one to go there.
function scriptScenes(st: Story) {
  const els = parseLines(st.script || ''); const starts = pageStarts(els);
  const sc = scenesOf(els, starts, (st.script || '').split('\n').length - 1);
  if (!sc.length) return h('div', { class: 'small muted' }, 'The script has no scene headings yet.');
  return [h('div', { class: 'small muted' }, sc.length + (sc.length === 1 ? ' scene' : ' scenes') + ' in the script, from its scene headings. Click one to go there.'),
    h('div', null, sc.map((x) => h('button', { type: 'button', class: 'beat scenelink', onclick: () => { go('script'); setTimeout(() => jumpToLine(x.line), 0); } },
      h('span', { class: 'n' }, x.n), h('span', null, h('b', { style: 'font-weight:600' }, x.heading), h('span', { class: 'small muted' }, ' · p. ' + x.page)))))];
}

// The current stage.
export function stageMain(st: Story) {
  const idx = STEPS.findIndex(([id]) => id === UI.zoom), hint = HINT[UI.zoom];
  const pick = h('label', { class: 'stagepick' }, h('span', { class: 'sr' }, 'Stage'),
    h('select', { onchange: (e) => go(e.target.value) }, STEPS.map(([id, l], i) => { const o = h('option', { value: id }, 'Stage ' + (i + 1) + ' of ' + STEPS.length + ' · ' + l + ' (' + stepInfo(st, id).s + ')') as HTMLOptionElement; if (id === UI.zoom) o.selected = true; return o; })));
  const ro = st.script != null && UI.zoom !== 'script' && UI.zoom !== 'questions'; // reference only once the script exists (Dec 8, 2026)
  // Reference only: said once, in the bar at the bottom (Dec 9, 2026). Spine,
  // Movements and Beats show suggested updates from the script (Dec 10, 2026).
  const roBar = ro && ['spine', 'movements', 'beats'].includes(UI.zoom) ? checkPanel(st, UI.zoom) : null;
  const staleBar = !ro && st.stale && ['spine', 'movements', 'beats'].includes(UI.zoom) ? h('div', { class: 'stale' }, h('span', null, 'You\'ve made decisions since this was drafted, so it may be out of date.'), h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: zoomOut }, 'Zoom out to update')) : null;
  const actions = ro ? null : h('div', { class: 'row' },
    ['spine', 'movements', 'beats', 'questions'].includes(UI.zoom) && st.script == null ? h('button', { type: 'button', class: 'btn' + (st.stale ? ' amber' : ''), disabled: !!UI.busy, onclick: zoomOut }, st.stale ? 'Zoom out (canon changed)' : 'Zoom out') : null,
    UI.zoom === 'questions' && st.open.length && !UI.activeQ && !UI.roll ? h('button', { type: 'button', class: 'btn teal', disabled: !!UI.busy, onclick: () => { go('questions'); startRoll(st.open.map((o) => o.id)); } }, 'Roll the dice') : null);
  const header = h('div', { class: 'stagehead' },
    h('div', { style: 'flex:1;min-width:240px' }, h('div', { class: 'label', style: 'color:#E8A33D' }, 'Stage ' + (idx + 1) + ' of ' + STEPS.length), h('h1', null, hint[0]), h('div', { class: 'hint' }, hint[1])), actions);
  let body;
  if (UI.zoom === 'spine') body = [h('div', { class: mk('spine', 'card') }, h('div', { class: 'label', style: 'color:#E8A33D' }, 'Logline', isChanged('spine') ? NEW() : null), h('div', { style: 'font-size:18px;line-height:1.5' }, st.logline)), h('div', { class: 'grid' }, st.spine.map((s) => h('div', { class: 'card' }, h('div', { class: 'label', style: 'color:#E8A33D' }, s.k), h('div', null, s.v))))];
  else if (UI.zoom === 'movements') body = h('div', { class: 'grid' }, st.movements.map((m, i) => h('div', { class: mk('mv:' + (i + 1), 'card'), id: 'mv-' + (i + 1), style: 'display:flex;flex-direction:column;gap:6px' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', null, (i + 1) + '. ' + m.title, isChanged('mv:' + (i + 1)) ? NEW() : null), h('span', { class: 'small muted' }, m.time + ' min')), h('div', null, m.summary), h('div', { class: 'small muted' }, 'Audience feels: ' + m.feel))));
  else if (UI.zoom === 'beats') { const tags = {}; (st.structCheck && !st.structCheck.stale ? st.structCheck.items : []).forEach((it) => { if (it.n) (tags[it.n] = tags[it.n] || []).push(it); });
    body = [structPanel(st), st.movements.map((m, i) => h('div', null, h('div', { style: 'font-weight:600;margin:6px 0' }, (i + 1) + '. ' + m.title + ' ', h('span', { class: 'small muted' }, m.time + ' min')), (m.beats || []).map((b) => h('div', { class: mk('beat:' + b.n, 'beat'), id: 'beat-' + b.n }, h('span', { class: 'n' }, b.n), h('span', null, b.t, isChanged('beat:' + b.n) ? NEW() : null, (tags[b.n] || []).map((it) => h('span', { class: 'stat stat-' + it.status, style: 'margin-left:8px;display:inline-block' }, it.beat)))))))]; }
  else if (UI.zoom === 'questions') body = questionsStage(st);
  // Once the script exists, Scenes lists the script's own scenes and Pages points
  // to the script: no AI, always current (Dec 10, 2026).
  else if (UI.zoom === 'scenes' && st.script != null) body = scriptScenes(st);
  else if (UI.zoom === 'pages' && st.script != null) body = h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:10px;max-width:720px' },
    h('b', null, 'Your pages are now the script'), h('div', null, 'The pages from each movement were joined into the script, and that’s where they live and change now.'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', onclick: () => go('script') }, 'Open the script')));
  else if (UI.zoom === 'scenes') body = st.scenes.length ? st.movements.map((m, i) => h('div', null, h('div', { style: 'font-weight:600;margin:8px 0 4px' }, (i + 1) + '. ' + m.title), st.scenes.filter((s) => Number(s.m) === i + 1).map((s) => h('div', { class: mk('scene:' + s.n, 'beat'), id: 'scene-' + s.n }, h('span', { class: 'n' }, s.n), h('span', null, h('b', { style: 'font-weight:600' }, s.slug), s.does ? ' · ' + s.does : '', isChanged('scene:' + s.n) ? NEW() : null)))))
    : null;
  else if (UI.zoom === 'script') body = scriptStage(st);
  else body = [h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Movement:'), st.movements.map((m, i) => h('button', { type: 'button', class: 'btn' + (UI.pageM === i + 1 ? ' amber' : ''), onclick: () => { UI.pageM = i + 1; render(); } }, (i + 1) + '. ' + m.title + (st.pages[i + 1] ? ' ✓' : ''), isChanged('page:' + (i + 1)) ? h('span', { class: 'chgdot', title: 'Changed since you last looked' }) : null))),
    st.pages[UI.pageM] ? [ro ? null : clearPagesRow(UI.pageM), screenplayView(st.pages[UI.pageM])] : (st.scenes.length ? null : h('div', { class: 'small muted' }, 'Tip: build the scene list (step 5) first for tighter pages. You can also write straight from the beats.'))];
  return h('main', { class: 'stage' },
    h('div', { class: 'stagescroll' + (UI.zoom === 'script' && st.script != null ? ' scriptmode' : '') }, pick, major() ? progCard() : null, header, roBar, staleBar, body, ro ? null : reviseBox(st)),
    major() || (UI.zoom === 'questions' && (UI.activeQ || UI.roll)) ? null : (UI.zoom === 'script' && st.script == null ? null : h('div', { class: 'stagefoot' }, nextCard(st))));
}
