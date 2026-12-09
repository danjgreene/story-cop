// @vitest-environment jsdom
//
// The workspace layout (Dec 9, 2026): the Stages rail shrinks to numbers; the
// Editor is shown or hidden and sized (⅓, ½, ⅔), remembered on this device; the
// conversation folds into exchanges, the latest open, each saying when and what
// came of it; the message box is big.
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
const layout = () => JSON.parse(localStorage.getItem('storycop.layout') || '{}');
function say(text: string) { const c = document.getElementById('composer') as HTMLTextAreaElement; c.value = text; c.dispatchEvent(new Event('input')); click('Send'); }

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start(); await settle();
  click('Load Last Resort (sample)'); await settle();
});

describe('the Stages rail', () => {
  it('shrinks to numbers and back, and remembers it', async () => {
    ($('[aria-label="Shrink the stages to numbers"]')).click(); await settle();
    expect($('.rail').classList.contains('min')).toBe(true);
    expect(layout().railMin).toBe(true);
    // each number still carries its stage name, shown on hover
    expect($('.rail .step .stepname').textContent).toContain('Spine');
    ($('[aria-label="Show stage names"]')).click(); await settle();
    expect($('.rail').classList.contains('min')).toBe(false);
  });
});

describe('the Editor', () => {
  it('is shown or hidden from the top bar, and remembers it', async () => {
    const open = () => $('.ws').classList.contains('ed-open');
    if (!open()) { click('Editor', $('.topbar')); await settle(); }
    expect(open()).toBe(true);
    ($('[aria-label="Hide the Editor"]')).click(); await settle();
    expect(open()).toBe(false);
    expect(layout().edOpen).toBe(false);
    click('Editor', $('.topbar')); await settle();
    expect(open()).toBe(true);
  });

  it('can be a third, half or two thirds of the screen', async () => {
    ($('[aria-label="Half the screen"]')).click(); await settle();
    expect($('.editor').getAttribute('style')).toMatch(/--edw: ?50.0vw/);
    expect(layout().edW).toBe(0.5);
    expect($('[aria-label="Half the screen"]').classList.contains('on')).toBe(true);
  });

  it('has a big message box with the buttons underneath', () => {
    expect($('#composer').tagName).toBe('TEXTAREA');
    expect($('#composer').classList.contains('composer')).toBe(true);
  });

  it('folds the conversation into exchanges: the latest open, older ones a line each', async () => {
    say('First question about the spine?'); await settle();
    say('Second question?'); await settle();
    const heads = [...document.querySelectorAll('.thead')];
    expect(heads.map((h) => h.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'true']);
    expect(heads[1].textContent).toContain('First question about the spine?');
    expect(heads[1].querySelector('.tmeta').textContent).toMatch(/\d:\d\d/); // when it was asked
    (heads[1] as HTMLElement).click(); await settle();
    expect([...document.querySelectorAll('.thead')][1].getAttribute('aria-expanded')).toBe('true');
    click('Fold all'); await settle();
    expect([...document.querySelectorAll('.thead')].every((h) => h.getAttribute('aria-expanded') === 'false')).toBe(true);
  });
});
