// @vitest-environment jsdom
//
// The Editor tied to stages (Dec 8, 2026: docs/ux-plan.md, step 2): each message
// records the stage it was sent from; "This stage" shows that stage's messages
// (plus older untagged ones), "Everything" shows all of them with stage labels.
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
function send(text: string) {
  const el = document.getElementById('composer') as HTMLInputElement;
  el.value = text; el.dispatchEvent(new Event('input'));
  click('Send');
}
const chat = () => { const db = JSON.parse(localStorage.getItem('storycop.v1')); return db.stories[db.current].chat; };
const log = () => $('.elog').textContent;

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
  click('Load Last Resort (sample)'); await settle();
  click('Got it'); await settle();
});

describe('Editor messages by stage', () => {
  it('a message and its reply are tagged with the stage they were sent from', async () => {
    click(/^\S*Spine/, $('.rail')); await settle();
    send('Sharpen Gary\'s flaw.'); await settle();
    const last2 = chat().slice(-2);
    expect(last2.map((m) => m.who)).toEqual(['you', 'editor']);
    expect(last2.map((m) => m.stage)).toEqual(['spine', 'spine']);
  });

  it('on another stage, "This stage" hides them and says how many are hidden', async () => {
    click(/^\S*Beats/, $('.rail')); await settle();
    expect(log()).not.toContain('Sharpen Gary\'s flaw.');
    expect(log()).toMatch(/2 messages from other stages · Show everything/);
    send('Which beat feels unearned?'); await settle();
    expect(log()).toContain('Which beat feels unearned?');
  });

  it('"Everything" shows them all, labelled with their stage', async () => {
    click('Everything', $('.edhead')); await settle();
    click('Open all'); await settle(); // older exchanges are folded (Dec 9, 2026)
    expect(log()).toContain('Sharpen Gary\'s flaw.');
    expect(log()).toContain('You · Spine');
    expect(log()).toContain('Editor · Beats');
    click('This stage', $('.edhead')); await settle();
    expect(log()).not.toContain('Sharpen Gary\'s flaw.');
  });

  it('older messages with no stage show on every stage', async () => {
    const first = chat()[0];
    expect(first.stage).toBeUndefined();
    expect(log()).toContain('Getting started'); // its exchange, folded (Dec 9, 2026)
    const head = [...document.querySelectorAll('.thead')].find((b) => b.textContent.includes('Getting started')) as HTMLElement;
    if (head.getAttribute('aria-expanded') !== 'true') { head.click(); await settle(); }
    expect(log()).toContain(first.text.slice(0, 40));
  });

  it('notices added by a change (here, the Zoom out summary) are tagged too', async () => {
    click('Zoom out', $('.stagehead')); await settle();
    const last = chat().pop();
    expect(last.text).toMatch(/^Zoomed out/);
    expect(last.stage).toBe('beats');
  });
});
