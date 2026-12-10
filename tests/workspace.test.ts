// @vitest-environment jsdom
//
// The story workspace (Dec 8, 2026: docs/ux-plan.md, step 1): top bar, stage
// rail, one stage at a time with its next step at the bottom, the Editor, side
// sheets for Canon / Export / Story frame, and phone tabs.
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

beforeAll(async () => {
  localStorage.clear();
  (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
  click('Load Last Resort (sample)'); await settle();
});

describe('the story workspace', () => {
  it('has a top bar, a stage rail, the stage and the Editor', () => {
    expect($('.topbar')).not.toBeNull();
    expect($('.topbar').textContent).toContain('Last Resort');
    expect($('.topbar').textContent).toMatch(/✓ Saved/);
    // Canon opens from the top bar only; the rail shows a styled label, not a browser tooltip (Dec 9, 2026 polish).
    expect([...document.querySelectorAll<HTMLElement>('.rail .step .stepname > span:first-child')].map((b) => b.textContent)).toEqual(['Spine', 'Movements', 'Beats', 'Questions', 'Scenes', 'Pages', 'Script']);
    expect([...document.querySelectorAll<HTMLElement>('.rail .step')].some((b) => b.title)).toBe(false);
    expect($('.stage h1')).not.toBeNull();
    expect($('.stagefoot .next')).not.toBeNull();
    expect($('.editor #composer')).not.toBeNull();
  });

  it('the rail moves between stages, and the header and next step follow', async () => {
    click(/^5Scenes/, $('.rail')); await settle();
    expect($('.stage h1').textContent).toBe('Scenes');
    expect($('.stage').textContent).toContain('Stage 5 of 7');
    expect($('.stagefoot').textContent).toMatch(/Build the scene list|Do the scenes work\?/);
    click(/^\S*Beats/, $('.rail')); await settle();
    expect($('.stage h1').textContent).toBe('Beats');
  });

  it('Canon, Export and the Story frame open one at a time as side sheets', async () => {
    click('Canon', $('.topbar')); await settle();
    expect($('.sheet').getAttribute('aria-label')).toBe('Canon');
    click('Export', $('.topbar')); await settle();
    expect(document.querySelectorAll('.sheet').length).toBe(1);
    expect($('.sheet').getAttribute('aria-label')).toBe('Export');
    ($('.scrim')).click(); await settle();
    expect($('.sheet')).toBeNull();
    click(/▾$/); await settle();
    ($('[title="Edit the story frame"]')).click(); await settle();
    expect($('.sheet').getAttribute('aria-label')).toBe('Story frame');
    click('Cancel', $('.sheet')); await settle();
    expect($('.sheet')).toBeNull();
  });

  it('the ⋯ menu brings back How this works', async () => {
    const st = () => JSON.parse(localStorage.getItem('storycop.v1')).stories;
    click('Got it'); await settle();
    expect($('.guide')).toBeNull();
    click('⋯'); await settle();
    click('How this works', $('.menu')); await settle();
    expect($('.guide')).not.toBeNull();
    expect(Object.values(st()).every((s: any) => s.seenGuide === false)).toBe(true);
  });

  it('the Editor button shows and hides the Editor (Dec 9, 2026: at every width)', async () => {
    const open = () => $('.ws').classList.contains('ed-open');
    ($('[aria-label="Hide the Editor"]')).click(); await settle();
    expect(open()).toBe(false);
    click('Editor', $('.topbar')); await settle();
    expect(open()).toBe(true);
    ($('[aria-label="Hide the Editor"]')).click(); await settle();
    expect(open()).toBe(false);
  });

  it('phone tabs switch between Story, Questions, Editor and Canon', async () => {
    const tabs = $('.mtabs');
    click(/^Questions/, tabs); await settle();
    expect($('.stage h1').textContent).toBe('Open questions');
    click('Editor', $('.mtabs')); await settle();
    expect($('.ws').classList.contains('m-editor')).toBe(true);
    click('Story', $('.mtabs')); await settle();
    expect($('.ws').classList.contains('m-editor')).toBe(false);
    expect($('.stage h1').textContent).toBe('Beats');
    click('Canon', $('.mtabs')); await settle();
    expect($('.sheet').getAttribute('aria-label')).toBe('Canon');
  });

  it('Library goes back to your stories', async () => {
    ($('.scrim')).click(); await settle();
    click('‹ Library'); await settle();
    expect($('.ws')).toBeNull();
    expect(document.getElementById('app').textContent).toContain('Last Resort');
  });
});
