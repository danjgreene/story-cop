// @vitest-environment jsdom
//
// The Library (Dec 8, 2026: the home screen redesigned to the wireframe) and
// attaching files in the Editor: the mic is always there; a file attached to a
// message travels with it to Claude and stays with it in the conversation.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 10; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const story = () => db().stories[db().current];
const prompts: string[] = [];
const sample = (p: string) => { prompts.push(p); return Promise.resolve({ text: respond(p) }); };

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? sample : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start(); await settle();
});

describe('the Library', () => {
  it('has the top bar, the two actions, and an empty state', () => {
    expect($('.lib .topbar').textContent).toContain('Story COP');
    expect([...document.querySelectorAll('.lib-action')].map((b) => b.querySelector('.lib-action-t').textContent)).toEqual(['New idea', 'Bring in a script or treatment']);
    expect($('.lib-empty').textContent).toContain('No stories yet.');
    // with no stories, the New idea form starts open
    expect($('#pt').closest('.lib-form').classList.contains('hidden')).toBe(false);
    expect($('#impx').closest('.lib-form').classList.contains('hidden')).toBe(true);
  });

  it('the actions open one form at a time', async () => {
    click(/^Bring in a script/); await settle();
    expect($('#impx').closest('.lib-form').classList.contains('hidden')).toBe(false);
    expect($('#pt').closest('.lib-form').classList.contains('hidden')).toBe(true);
    click(/^Bring in a script/); await settle();
    expect($('#impx').closest('.lib-form').classList.contains('hidden')).toBe(true);
  });

  it('stories show as cards with how far along they are', async () => {
    click('Load Last Resort (sample)'); await settle();
    click('‹ Library'); await settle();
    const card = $('.scard');
    expect(card.querySelector('.scard-title').textContent).toBe('Last Resort');
    expect(card.textContent).toContain('Today');
    expect(card.textContent).toContain('Stage 4 of 7 · Questions');
    expect(card.querySelectorAll('.bars span.on').length).toBe(4);
    expect(card.querySelector('.scard-meta').textContent).toMatch(/\d+ open questions?/); // what's waiting on you (Dec 9, 2026)
  });

  it('the ⋯ menu opens the sample and Start over', async () => {
    click('⋯'); await settle();
    expect($('.menu').textContent).toContain('Open the sample story');
    click('Start over…'); await settle();
    expect($('.clearall').textContent).toContain('Delete');
    click('Cancel', $('.clearall')); await settle();
  });

  it('Find a story filters the cards', async () => {
    click('Load Last Resort (sample)'); await settle();
    const { cur, saveDB } = await import('../src/story/db');
    cur().title = 'Lighthouse'; cur().logline = 'A keeper and the one ship that never arrives.'; saveDB();
    click('‹ Library'); await settle();
    expect(document.querySelectorAll('.scard').length).toBe(2);
    const f = $('#libfind') as HTMLInputElement; f.value = 'keeper'; f.dispatchEvent(new Event('input')); await settle();
    expect([...document.querySelectorAll('.scard-title')].map((x) => x.textContent)).toEqual(['Lighthouse']);
    const g = $('#libfind') as HTMLInputElement; g.value = ''; g.dispatchEvent(new Event('input')); await settle();
  });
});

describe('the Editor box: mic and attachments', () => {
  it('the mic is there even when dictation is not, and says what to do', async () => {
    ($('[aria-label="Open Lighthouse"]')).click(); await settle();
    const mic = $('.ecompose [aria-label="Dictate"]');
    expect(mic).not.toBeNull();
    mic.click(); await settle();
    expect(document.body.textContent).toContain('Windows+H');
  });

  it('an attached critique goes to Claude with the message and stays with it', async () => {
    const { addFiles } = await import('../src/ui/attach');
    await addFiles('chat', [new File(['Act two sags. Polly needs a want.'], 'gemini-notes.md')]);
    await settle();
    expect($('.ecompose .attchip').textContent).toContain('gemini-notes.md');
    click('Send'); await settle();
    const p = prompts[prompts.length - 1];
    expect(p).toContain('[Attached file: gemini-notes.md]');
    expect(p).toContain('Act two sags. Polly needs a want.');
    const mine = story().chat.filter((m) => m.who === 'you').pop();
    expect(mine.files).toEqual([{ name: 'gemini-notes.md', text: 'Act two sags. Polly needs a want.' }]);
    expect(mine.text).toContain('gemini-notes.md');
    expect($('.ecompose .attchip')).toBeNull();
    expect($('.elog').textContent).toContain('Attached: gemini-notes.md');
  });
});
