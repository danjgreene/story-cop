// @vitest-environment jsdom
//
// Stage 7, the script (Dec 8, 2026: docs/ux-plan.md, step 5): join the pages
// into one script; edit it (saved as you type, one History entry per session);
// navigate by scene, page and character; stages 1–6 become reference only; the
// exports use the script; "Start a new version" reopens development.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';
import { testStory } from './fixtures/story';
import { scriptText } from '../src/export/fountain';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const story = () => db().stories[db().current];
let ed: typeof import('../src/ui/scriptEditor');
let scriptMod: typeof import('../src/story/script');
const joined = scriptText(testStory());

beforeAll(async () => {
  // jsdom doesn't measure text; CodeMirror asks, so give it empty answers.
  (Range.prototype as any).getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
  (Range.prototype as any).getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
  localStorage.clear();
  const st = testStory(); st.seenGuide = true;
  localStorage.setItem('storycop.v1', JSON.stringify({ stories: { [st.id]: st }, current: st.id }));
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  ed = await import('../src/ui/scriptEditor');
  scriptMod = await import('../src/story/script');
  start();
  await settle();
});

describe('stage 7: the script', () => {
  it('Script is stage 7 in the rail, and offers to join the pages', async () => {
    click(/Script/, $('.rail')); await settle();
    expect($('.stage').textContent).toContain('Stage 7 of 7');
    expect(story().script).toBeUndefined();
    click('Join the pages into one script'); await settle();
    expect(story().script).toBe(joined);
    expect(story().history.pop().label).toBe('Joined the pages into one script');
  });

  it('shows the script formatted, with page breaks where the PDF puts them', async () => {
    expect($('.scriptpaper .cm-editor')).not.toBeNull();
    expect(document.querySelector('.cm-line.sc-scene')).not.toBeNull();
    expect(document.querySelector('.cm-line.sc-char')).not.toBeNull();
    expect(document.querySelector('.cm-line.sc-dial')).not.toBeNull();
    expect($('.scriptstats').textContent).toMatch(/^\d+ pages · \d+ scenes$/);
  });

  it('the navigator lists scenes and jumps to one', async () => {
    const items = [...document.querySelectorAll('.scriptnav .navitem')];
    expect(items.length).toBeGreaterThan(1);
    expect(items[0].textContent).toContain('INT. BRANSON TIMESHARE RESORT');
    (items[1] as HTMLElement).click(); await settle();
    const v = ed.editorView();
    const line = v.state.doc.lineAt(v.state.selection.main.head).text;
    expect(line).toBe(items[1].querySelector('.navtext').textContent.replace(/^\./, ''));
  });

  it('Characters highlights one speaker\'s lines and steps through them', async () => {
    click(/^Characters/); await settle();
    click(/^CHAD/, $('.scriptnav')); await settle();
    expect(document.querySelectorAll('.cm-line.sc-hl').length).toBeGreaterThan(0);
    const v = ed.editorView();
    const at = () => v.state.doc.lineAt(v.state.selection.main.head).text.trim();
    expect(at()).toMatch(/^CHAD/);
    click('Next ›'); await settle();
    expect(at()).toMatch(/^CHAD/);
    click('Stop highlighting'); await settle();
    expect(document.querySelectorAll('.cm-line.sc-hl').length).toBe(0);
    click(/^Scenes/); await settle();
  });

  it('typing is saved, with one History entry per editing session', async () => {
    const v = ed.editorView(); const n = story().history.length;
    v.dispatch({ changes: { from: 0, insert: 'FADE IN:\n\n' } }); ed.saveNow();
    expect(story().script.startsWith('FADE IN:')).toBe(true);
    expect(story().history.length).toBe(n + 1);
    v.dispatch({ changes: { from: v.state.doc.length, insert: '\n\nTHE END' } }); ed.saveNow();
    expect(story().script.endsWith('THE END')).toBe(true);
    expect(story().history.length).toBe(n + 1); // same session
    // after a long pause, a new session gets its own entry
    expect(scriptMod.saveScriptEdit(story().script + '\n', Date.now() + 10 * 60000)).toBe(true);
  });

  it('Undo brings back the script as it was, and the editor shows it', async () => {
    await settle();
    click('Undo', $('.topbar')); await settle();
    click('Undo', $('.topbar')); await settle();
    expect(story().script).toBe(joined);
    expect(ed.editorView().state.doc.toString()).toBe(joined);
  });

  it('Find & replace opens the search panel', async () => {
    click('Find & replace'); await settle();
    expect(document.querySelector('.cm-search')).not.toBeNull();
    // It sits above the page, not inside it, so zoom can't push it out of view,
    // and Close dismisses it (Dec 9, 2026).
    expect(document.querySelector('.scriptmain > .findhost .cm-search')).not.toBeNull();
    expect(document.querySelector('.scriptpaper .cm-search')).toBeNull();
    (document.querySelector('.cm-search button[name=close]') as HTMLElement).click(); await settle();
    expect(document.querySelector('.cm-search')).toBeNull();
  });

  it('exports use the script once it exists', async () => {
    const { cur } = await import('../src/story/db');
    expect(scriptText(cur())).toBe(cur().script.trim());
  });

  it('stages 1–6 are reference only', async () => {
    click(/Beats/, $('.rail')); await settle();
    // Said once, in the bar at the bottom (Dec 9, 2026 polish).
    expect($('.robar')).toBeNull();
    expect($('.stagefoot').textContent).toContain('the script is now the master copy');
    // With the script written, the finished stages show as done in the rail, and
    // the Editor points script notes to the Script stage (Dec 9, 2026 polish).
    const dots = [...document.querySelectorAll('.rail .step .dot')];
    expect(dots.filter((d, i) => i !== 3).every((d) => d.classList.contains('done'))).toBe(true);
    expect($('.editor .edref').textContent).toContain('Beats is reference now');
    expect($('.editor').textContent).toContain('Where does the script drag?');
    expect([...document.querySelectorAll('.stage button')].map((b) => b.textContent.trim())).not.toContain('Zoom out');
    expect($('.stagefoot').textContent).toContain('Back to the script');
    click(/Pages/, $('.rail')); await settle();
    expect($('.revise')).toBeNull();
    expect($('.clearpages')).toBeNull();
    click(/^Back to the script/); await settle();
    expect($('.stage h1').textContent).toBe('Script');
  });

  it('Start a new version makes a copy with stages 1–6 open and no script', async () => {
    const old = story();
    click(/▾$/); await settle();
    click('Start a new version from this story'); await settle();
    const nw = story();
    expect(nw.id).not.toBe(old.id);
    expect(nw.title).toBe(old.title + ' (new version)');
    expect(nw.script).toBeUndefined();
    expect(db().stories[old.id].script).toBe(old.script);
    expect($('.stagefoot').textContent).not.toContain('Reference only');
  });
});
