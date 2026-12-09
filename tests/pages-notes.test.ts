// @vitest-environment jsdom
//
// Notes on pages (Dec 8, 2026):
// - on the Pages step, a message to the editor includes the pages of the movement
//   that's open (and only then);
// - "Revise these pages" sends a note plus those pages, replaces only that
//   movement's pages, and Undo brings the old ones back.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }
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
const prompts: string[] = [];
const REVISED = 'INT. TIMESHARE - DAY\n\nGary says nothing.';
const sample = (prompt: string) => {
  prompts.push(prompt);
  const task = prompt.slice(prompt.indexOf('TASK:\n') + 6);
  return Promise.resolve({ text: task.startsWith('Revise the screenplay pages') ? '```fountain\n' + REVISED + '\n```' : respond(prompt) });
};
const last = () => prompts[prompts.length - 1];

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? sample : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
  click('Load Last Resort (sample)'); await settle();
});

describe('the editor and the pages', () => {
  it('away from Pages, the editor is not sent any pages', async () => {
    type('composer', 'Where does it sag?'); click('Send'); await settle();
    expect(last()).not.toContain('PAGES (movement');
  });

  it('with no pages written, Pages shows no Revise box', async () => {
    click(/Pages/); await settle();
    expect(document.querySelector('.revise')).toBeNull();
  });

  it('after writing movement 1, a note to the editor includes those pages', async () => {
    click('Write pages'); await settle();
    const pages = story().pages[1];
    expect(pages).toBeTruthy();
    type('composer', 'Punch up the dialogue'); click('Send'); await settle();
    expect(last()).toContain('PAGES (movement 1):\n' + pages);
    expect(last()).toContain('Revise these pages');
  });

  it('Revise sends the note and the pages, and replaces only movement 1', async () => {
    const before = story().pages[1];
    expect(document.querySelector('.revise')).not.toBeNull();
    type('revnote', 'Make Gary quieter'); click('Revise'); await settle();
    expect(last()).toContain('WRITER\'S NOTE: Make Gary quieter');
    expect(last()).toContain('CURRENT PAGES:\n' + before);
    expect(story().pages[1]).toBe(REVISED);
    expect(story().pages[2]).toBeUndefined();
    expect((document.getElementById('revnote') as HTMLInputElement).value).toBe('');
    click('Undo'); await settle();
    expect(story().pages[1]).toBe(before);
  });

  it('an empty note does nothing', async () => {
    const n = prompts.length;
    type('revnote', '   '); click('Revise'); await settle();
    expect(prompts.length).toBe(n);
  });
});
