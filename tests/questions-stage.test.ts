// @vitest-environment jsdom
//
// Questions in one place (Dec 8, 2026: docs/ux-plan.md, step 4): working an open
// question (options, Other, "What would you do?", Roll the dice) happens in the
// Questions stage, not under the conversation; Canon no longer lists them.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
const story = () => { const db = JSON.parse(localStorage.getItem('storycop.v1')); return db.stories[db.current]; };

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
  click('Load Last Resort (sample)'); await settle();
  click('Got it'); await settle();
  click(/^\S*Questions/, $('.rail')); await settle();
});

describe('the Questions stage', () => {
  it('Work on this opens the question, with its options, in the stage', async () => {
    const q = story().open[0].q;
    click('Work on this'); await settle();
    expect($('.stage .qfocus').textContent).toContain(q);
    expect($('.stage .opt')).not.toBeNull();
    expect($('.stage #other')).not.toBeNull();
    expect($('.editor .qa')).toBeNull();
    expect($('.stagefoot')).toBeNull();
  });

  it('‹ All questions goes back to the list', async () => {
    click('‹ All questions'); await settle();
    expect($('.qfocus')).toBeNull();
    expect(document.querySelectorAll('.stage .card').length).toBe(story().open.length);
  });

  it('picking an option locks it and returns to the list', async () => {
    const n = story().open.length;
    click('Work on this'); await settle();
    (document.querySelector('.stage .opt') as HTMLElement).click(); await settle();
    expect(story().open.length).toBe(n - 1);
    expect($('.qfocus')).toBeNull();
  });

  it('Roll the dice shows the result in the stage, and Keep it locks the answers', async () => {
    const n = story().open.length;
    click('Roll the dice', $('.stagehead')); await settle();
    expect($('.stage .roll')).not.toBeNull();
    expect($('.editor .roll')).toBeNull();
    click('Keep it'); await settle();
    expect(story().open.length).toBeLessThan(n);
  });

  it('Canon has no Open tab any more', async () => {
    click('Canon', $('.topbar')); await settle();
    const tabs = [...document.querySelectorAll('.sheet .seg button')].map((b) => b.textContent);
    expect(tabs.some((t) => t.startsWith('Open'))).toBe(false);
    expect(tabs[0]).toMatch(/^Locked/);
  });
});
