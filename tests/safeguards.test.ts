// @vitest-environment jsdom
//
// Safeguards (Dec 8, 2026):
// - with a story open, an import or a new pitch first says it makes a NEW story
//   and the open one stays as it is (Cancel does nothing);
// - Stop cancels a running AI job, and the story that was open stays open and unchanged.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }
const text = () => document.getElementById('app').textContent;
const has = (label: string) => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === label);
function click(label: string) {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === label) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...document.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
function type(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement;
  el.value = value; el.dispatchEvent(new Event('input'));
}
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));

// A fake Claude that waits: "hold" keeps the next answer until Stop (abort) or release().
let hold = false;
let release: () => void = () => {};
const prompts: string[] = [];
const sample = (prompt: string, opts: any) => new Promise((resolve, reject) => {
  prompts.push(prompt);
  const answer = () => resolve({ text: respond(prompt) });
  if (!hold) return setTimeout(answer, 0);
  release = answer;
  opts.signal?.addEventListener('abort', () => reject({ code: 'cancelled', message: 'stopped' }));
});

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? sample : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
  click('Load Last Resort (sample)'); await settle();
  click('‹ Library'); await settle();
});

describe('with a story open', () => {
  it('importing asks first, and Cancel does nothing', async () => {
    type('impt', 'The Revisionist'); type('impx', 'INT. ARCHIVE - NIGHT\n\nCassian edits a book.');
    click('Analyze and bring it in'); await settle();
    expect(text()).toContain('“Last Resort” is open.');
    expect(text()).toContain('makes a new, separate story. “Last Resort” stays in Your stories exactly as it is.');
    expect(prompts.length).toBe(0);
    click('Cancel'); await settle();
    expect(prompts.length).toBe(0);
    expect(document.querySelector('.confirmnew')).toBeNull();
    expect((document.getElementById('impx') as HTMLTextAreaElement).value).toContain('Cassian'); // the pasted script is kept
  });

  it('Stop cancels the import: nothing new, and Last Resort is still open and unchanged', async () => {
    const before = JSON.stringify(db().stories);
    const openId = db().current;
    hold = true;
    click('Analyze and bring it in'); await settle();
    click('Bring it in as a new story'); await settle();
    expect(prompts.length).toBe(1);
    expect(prompts[0]).not.toContain('STORY STATE'); // the open story isn't sent with the import
    expect(text()).toContain('Working on it');
    click('Stop'); await settle();
    expect(text()).toContain('Stopped. Your story wasn\'t changed.');
    expect(JSON.stringify(db().stories)).toBe(before);
    expect(db().current).toBe(openId);
    hold = false;
  });

  it('confirmed, the import makes a new story and keeps the old one', async () => {
    click('Analyze and bring it in'); await settle();
    click('Bring it in as a new story'); await settle();
    const titles = Object.values(db().stories).map((s: any) => s.title).sort();
    expect(titles).toEqual(['Last Resort', 'The Revisionist']);
  });

  it('a new pitch asks the same way', async () => {
    click('‹ Library'); await settle();
    type('pt', 'Another idea'); type('pi', 'Something new.');
    click('Start developing'); await settle();
    expect(text()).toContain('Developing this idea makes a new, separate story.');
    expect(has('Start a new story')).toBe(true);
    click('Cancel'); await settle();
    expect(document.querySelector('.confirmnew')).toBeNull();
  });
});

describe('Stop during a conversation', () => {
  it('stops the reply without changing the story', async () => {
    (document.querySelector('[aria-label="Open Last Resort"]') as HTMLElement).click(); await settle(); // its card in the Library
    const lockedBefore = db().stories[db().current].locked.length;
    hold = true;
    type('composer', 'Make Polly funnier.'); click('Send'); await settle();
    click('Stop'); await settle();
    expect(text()).toContain('Stopped. Your story wasn\'t changed.');
    expect(db().stories[db().current].locked.length).toBe(lockedBefore);
    hold = false;
    release();
  });
});
