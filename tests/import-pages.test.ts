// @vitest-environment jsdom
//
// Importing and Pages (Dec 8, 2026):
// - a file that isn't a screenplay (a treatment, outline or summary) builds the
//   story, but Pages starts empty, so movement 1 offers "Write pages";
// - a screenplay still lands in Pages, split by movement;
// - "Clear these pages" empties one movement after a check, and Undo brings it back.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }
const text = () => document.getElementById('app').textContent;
const has = (label: string) => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === label);
function click(label: string | RegExp) {
  const b = [...document.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...document.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
function type(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement;
  el.value = value; el.dispatchEvent(new Event('input'));
}
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const story = () => db().stories[db().current];

const SUMMARY = `The Revisionist

Cassian is an archivist who discovers that editing a history book changes history.
At first he fixes small things. Then someone edits him out of existence, and he has to
find the other editor before his name is gone for good.`;

const SCRIPT = `INT. ARCHIVE - NIGHT

Cassian turns a page. The ink moves.

INT. CASSIAN'S APARTMENT - NIGHT

His name is gone from the mailbox.`;

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
});

describe('importing a summary (not a screenplay)', () => {
  it('builds the story but leaves Pages empty', async () => {
    type('impt', 'The Revisionist'); type('impx', SUMMARY);
    click('Analyze and bring it in'); await settle();
    expect(story().movements.length).toBe(2);
    expect(story().pages).toEqual({});
    expect(story().scenes).toEqual([]);
    expect(text()).toContain('step 6 (Pages) starts empty');
  });

  it('movement 1 says Write pages and is not checked', async () => {
    click(/Pages/); await settle();
    expect(has('Write pages')).toBe(true);
    expect(text()).toContain('Write the pages for movement 1');
    expect(text()).not.toContain('Edits ✓');
    expect(text()).toContain('Not written yet');
  });
});

describe('importing a screenplay', () => {
  it('still puts the pages under each movement', async () => {
    click('‹ Stories'); await settle();
    type('impt', 'The Revisionist'); type('impx', SCRIPT);
    click('Analyze and bring it in'); await settle();
    click('Bring it in as a new story'); await settle();
    expect(story().pages[1]).toContain('INT. ARCHIVE - NIGHT');
    expect(story().pages[2]).toContain('INT. CASSIAN\'S APARTMENT - NIGHT');
    expect(story().scenes.length).toBe(2);
  });

  it('Clear these pages asks first, clears one movement, and Undo restores it', async () => {
    click(/Pages/); await settle();
    click('Clear these pages'); await settle();
    expect(text()).toContain('Clear the pages for movement 1?');
    click('Cancel'); await settle();
    expect(story().pages[1]).toBeTruthy();
    click('Clear these pages'); await settle();
    click('Clear pages'); await settle();
    expect(story().pages[1]).toBeUndefined();
    expect(story().pages[2]).toBeTruthy();
    expect(has('Write pages')).toBe(true);
    click('Undo'); await settle();
    expect(story().pages[1]).toContain('INT. ARCHIVE - NIGHT');
  });
});
