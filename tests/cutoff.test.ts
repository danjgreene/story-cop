// @vitest-environment jsdom
//
// A reply cut off at the length limit (Dec 9, 2026) still shows what arrived,
// with a note to say "go on"; a reply that isn't JSON at all shows as plain text.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 10; i++) await tick(); }
function click(label: string) { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === label) as HTMLElement; b.click(); }
function say(text: string) { const c = document.getElementById('composer') as HTMLTextAreaElement; c.value = text; c.dispatchEvent(new Event('input')); click('Send'); }
const story = () => { const db = JSON.parse(localStorage.getItem('storycop.v1')); return db.stories[db.current]; };
let next: { text: string; truncated?: boolean } | null = null;

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => { const r = next || { text: respond(p) }; next = null; return Promise.resolve(r); } : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start(); await settle();
  click('Load Last Resort (sample)'); await settle();
});

describe('replies that come back damaged', () => {
  it('a cut-off reply keeps what arrived and says so', async () => {
    next = { text: '{"reply":"v5 nails the water logic.\nBut delete the duplicated scenes', truncated: true };
    say('What do you think of this critique?'); await settle();
    const last = story().chat.pop();
    expect(last.who).toBe('editor');
    expect(last.text).toContain('v5 nails the water logic.\nBut delete the duplicated scenes');
    expect(last.text).toContain('cut off');
    expect(document.body.textContent).not.toContain('couldn\'t read');
  });

  it('a reply that isn\'t in the expected form shows as plain text', async () => {
    next = { text: 'Sorry, here is my take in plain words.' };
    say('Another question'); await settle();
    expect(story().chat.pop().text).toBe('Sorry, here is my take in plain words.');
  });
});
