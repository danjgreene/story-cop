// @vitest-environment jsdom
//
// Rename (Dec 8, 2026): on the story screen, Rename next to the title opens a
// text box. Save (or Enter) renames the story everywhere; Cancel, Escape or a
// blank title change nothing; Undo brings the old title back.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }
const text = () => document.getElementById('app').textContent;
function click(label: string) {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === label) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...document.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
const box = () => document.getElementById('rnt') as HTMLInputElement;
function typeTitle(value: string) { box().value = value; box().dispatchEvent(new Event('input')); }
function key(k: string) { box().dispatchEvent(new KeyboardEvent('keydown', { key: k })); }
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const title = () => db().stories[db().current].title;

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
  click('Load Last Resort (sample)'); await settle();
});

describe('renaming a story', () => {
  it('Rename opens a box with the current title', async () => {
    click('Rename'); await settle();
    expect(box().value).toBe('Last Resort');
  });

  it('Cancel and Escape change nothing', async () => {
    typeTitle('Nope'); click('Cancel'); await settle();
    expect(title()).toBe('Last Resort');
    click('Rename'); await settle(); typeTitle('Nope'); key('Escape'); await settle();
    expect(box()).toBeNull();
    expect(title()).toBe('Last Resort');
  });

  it('a blank title is ignored', async () => {
    click('Rename'); await settle(); typeTitle('   '); click('Save'); await settle();
    expect(title()).toBe('Last Resort');
  });

  it('Save renames it, on this screen and in the story list', async () => {
    click('Rename'); await settle(); typeTitle('  Final Resort '); click('Save'); await settle();
    expect(title()).toBe('Final Resort');
    expect(document.querySelector('header .title').textContent).toBe('Final Resort');
    click('‹ Stories'); await settle();
    expect(text()).toContain('Final Resort');
    click('Final Resort'); await settle();
  });

  it('Enter saves too, and Undo restores the old title', async () => {
    click('Rename'); await settle(); typeTitle('Third Resort'); key('Enter'); await settle();
    expect(title()).toBe('Third Resort');
    click('Undo'); await settle();
    expect(title()).toBe('Final Resort');
  });
});
