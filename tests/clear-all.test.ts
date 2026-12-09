// @vitest-environment jsdom
//
// "Start over: delete all stories" on the home screen.
import { describe, it, expect, beforeAll } from 'vitest';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 6; i++) await tick(); }
const text = () => document.getElementById('app').textContent;
const has = (label: string) => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === label);
function click(label: string) {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === label) as HTMLElement;
  if (!b) throw new Error('no button ' + label);
  b.click();
}
function type(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement;
  el.value = value; el.dispatchEvent(new Event('input'));
}
const stored = () => JSON.parse(localStorage.getItem('storycop.v1')).stories;

beforeAll(async () => {
  localStorage.clear();
  delete (window as any).claude;
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
});

describe('Start over', () => {
  it('only appears when there are stories', () => {
    expect(has('Start over: delete all stories')).toBe(false);
  });

  it('asks first, and Cancel keeps everything', async () => {
    click('Load Last Resort (sample)'); await settle();
    click('‹ Library'); await settle();
    click('Load Last Resort (sample)'); await settle();
    click('‹ Library'); await settle();
    expect(Object.keys(stored()).length).toBe(2);
    click('Start over: delete all stories'); await settle();
    expect(text()).toContain('Delete all 2 stories?');
    expect(text()).toContain('Back them up first');
    click('Cancel'); await settle();
    expect(Object.keys(stored()).length).toBe(2);
    expect(has('Start over: delete all stories')).toBe(true);
  });

  it('deletes every story and clears the pitch and import boxes', async () => {
    type('pt', 'Half-typed title'); type('pi', 'Half-typed idea'); type('impt', 'Some script');
    click('Start over: delete all stories'); await settle();
    click('Delete all 2 stories'); await settle();
    expect(stored()).toEqual({});
    expect(text()).toContain('No stories yet.');
    expect(text()).toContain('Deleted all 2 stories. You\'re starting fresh.');
    expect((document.getElementById('pt') as HTMLInputElement).value).toBe('');
    expect((document.getElementById('pi') as HTMLTextAreaElement).value).toBe('');
    expect((document.getElementById('impt') as HTMLInputElement).value).toBe('');
    expect(has('Start over: delete all stories')).toBe(false);
  });
});
