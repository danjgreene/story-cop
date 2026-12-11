// @vitest-environment jsdom
//
// Fixes from the Dec 10, 2026 audit: saving when browser storage is full,
// exporting a story whose script has no pages, Escape closing sheets, and a
// story with a script opening on the Script stage.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { respond } from './fixtures/responses';
import { testStory } from './fixtures/story';
import { scriptText } from '../src/export/fountain';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle(n = 10) { for (let i = 0; i < n; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}

// A browser storage that holds only `limit` characters.
const realSet = Storage.prototype.setItem;
let limit = Infinity;
function quota(on: number) { limit = on; }

describe('audit fixes', () => {
  let db: typeof import('../src/story/db');
  beforeAll(async () => {
    (Range.prototype as any).getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
    (Range.prototype as any).getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
    Storage.prototype.setItem = function (k: string, v: string) { if (String(v).length > limit) { const e: any = new Error('full'); e.name = 'QuotaExceededError'; throw e; } return realSet.call(this, k, v); };
    localStorage.clear();
    // A story whose script was written in the Script stage: no pages at all.
    const st = testStory(); st.seenGuide = true; st.script = scriptText(testStory()); st.pages = {};
    localStorage.setItem('storycop.v1', JSON.stringify({ stories: { [st.id]: st }, current: st.id }));
    (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : n === 'downloads' ? { save: () => Promise.resolve() } : null) };
    document.body.innerHTML = '<div id="app"></div>';
    const { start } = await import('../src/app');
    db = await import('../src/story/db');
    start(); await settle();
  });
  afterAll(() => { Storage.prototype.setItem = realSet; });

  it('a story with a script opens on the Script stage', () => {
    expect($('.stage h1').textContent).toBe('Script');
  });

  it('Export works from the script even with no pages', async () => {
    click('Export', $('.topbar')); await settle();
    const pdf = [...document.querySelectorAll('.sheet button')].find((b) => b.textContent === 'PDF') as HTMLButtonElement;
    expect(pdf.disabled).toBe(false);
    expect($('.sheet').textContent).toContain('Exports use the script, the master copy.');
  });

  it('Escape closes a side sheet', async () => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(e); await settle();
    expect($('.sheet')).toBeNull();
    expect(e.defaultPrevented).toBe(true); // so a table read isn't stopped too
  });

  it('when storage is full, the oldest Undo steps are cleared so the save fits, and you’re told', async () => {
    const st = db.cur();
    // Twenty Undo steps, each a full copy of the story.
    for (let i = 0; i < 20; i++) { const copy = JSON.parse(JSON.stringify(st)); delete copy.history; st.history.push({ label: 'Step ' + i, data: copy, at: 1000 + i }); }
    const full = JSON.stringify(db.DB).length;
    quota(Math.round(full * 0.6));
    expect(db.saveDB()).toBe(true);
    expect(st.history.length).toBeLessThan(20);
    expect(st.history[st.history.length - 1].label).toBe('Step 19'); // the newest steps are kept
    expect(JSON.parse(localStorage.getItem('storycop.v1')).stories[st.id].history.length).toBe(st.history.length);
    const { render } = await import('../src/ui/refresh'); render(); await settle();
    expect($('.notice.storage').textContent).toContain('the oldest Undo steps were cleared');
    expect($('.tb-saved').textContent).toBe('✓ Saved');
  });

  it('when even that isn’t enough, the top bar says Not saved and offers a backup', async () => {
    quota(100);
    expect(db.saveDB()).toBe(false);
    const { render } = await import('../src/ui/refresh'); render(); await settle();
    expect($('.tb-saved').textContent).toBe('⚠ Not saved · Back up');
    quota(Infinity);
    expect(db.saveDB()).toBe(true);
    render(); await settle();
    expect($('.tb-saved').textContent).toBe('✓ Saved');
  });
});
