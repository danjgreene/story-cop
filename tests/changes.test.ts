// @vitest-environment jsdom
//
// Seeing changes (Dec 8, 2026: docs/ux-plan.md, step 3): a notice after every
// change with Undo and See it; "changed" marks on new or rewritten parts until
// you've looked; History with "go back"; and reply chips that jump to beats.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';
import { diffKeys, affectChips } from '../src/ui/changes';
import { ago } from '../src/ui/historyPanel';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
const story = () => { const db = JSON.parse(localStorage.getItem('storycop.v1')); return db.stories[db.current]; };
let store: typeof import('../src/story/store');

describe('what changed (pure)', () => {
  it('finds new or rewritten spine, movements, beats, scenes and pages', () => {
    const a: any = { logline: 'x', spine: [], movements: [{ title: 'A', beats: [{ n: 1, t: 'one' }, { n: 2, t: 'two' }] }], scenes: [{ n: 1, slug: 'INT. A' }], pages: { 1: 'p' } };
    const b: any = JSON.parse(JSON.stringify(a));
    expect(diffKeys(a, b)).toEqual([]);
    b.movements[0].beats[1].t = 'TWO'; b.movements[0].beats.push({ n: 3, t: 'three' }); b.scenes[0].slug = 'EXT. A'; b.pages[2] = 'q'; b.logline = 'y';
    expect(diffKeys(a, b)).toEqual(['spine', 'beat:2', 'beat:3', 'scene:1', 'page:2']);
  });
  it('turns "Affects beats 3, 9" and ranges into chips', () => {
    expect(affectChips('Affects beats 3, 9')).toEqual([{ label: 'Beats 3, 9', stage: 'beats', keys: ['beat:3', 'beat:9'] }]);
    expect(affectChips('beats 12–14 and scene 5')).toEqual([
      { label: 'Beats 12–14', stage: 'beats', keys: ['beat:12', 'beat:13', 'beat:14'] },
      { label: 'Scene 5', stage: 'scenes', keys: ['scene:5'] }]);
    expect(affectChips('Mostly the tone')).toEqual([]);
  });
  it('says when, in plain words', () => {
    const now = 1_000_000_000_000;
    expect(ago(now - 5000, now)).toBe('just now');
    expect(ago(now - 10 * 60000, now)).toBe('10 min ago');
    expect(ago(now - 3 * 3600000, now)).toBe('3 h ago');
  });
});

describe('seeing changes in the workspace', () => {
  beforeAll(async () => {
    localStorage.clear();
    (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
    document.body.innerHTML = '<div id="app"></div>';
    const { start } = await import('../src/app');
    store = await import('../src/story/store');
    start();
    await settle();
    click('Load Last Resort (sample)'); await settle();
    click('Got it'); await settle();
  });

  it('a change shows a notice with Undo this and See it', async () => {
    click(/^\S*Spine/, $('.rail')); await settle();
    store.mutate('Rewrote beat 2', (s) => { s.movements[0].beats[1].t = 'A rewritten beat.'; });
    await settle();
    expect($('.notice').textContent).toContain('Rewrote beat 2');
    expect($('.notice').textContent).toContain('Undo this');
    expect($('.notice').textContent).toContain('See it');
  });

  it('the rail shows a dot on the stage that changed, and See it goes there and highlights it', async () => {
    const beatsStep = [...document.querySelectorAll<HTMLElement>('.rail .step')].find((b) => b.querySelector('.stepname > span').textContent === 'Beats');
    expect(beatsStep.querySelector('.chgdot')).not.toBeNull();
    click('See it', $('.notice')); await settle();
    expect($('.stage h1').textContent).toBe('Beats');
    expect($('#beat-2').classList.contains('changed')).toBe(true);
    expect($('#beat-2').textContent).toContain('changed');
    expect($('#beat-1').classList.contains('changed')).toBe(false);
  });

  it('leaving the stage counts as seen', async () => {
    click(/^\S*Spine/, $('.rail')); await settle();
    click(/^\S*Beats/, $('.rail')); await settle();
    expect($('#beat-2').classList.contains('changed')).toBe(false);
  });

  it('Undo this in the notice undoes it', async () => {
    store.mutate('Rewrote beat 3', (s) => { s.movements[0].beats[2].t = 'Another rewrite.'; }); await settle();
    const before = story().history.length;
    click('Undo this', $('.notice')); await settle();
    expect(story().history.length).toBe(before - 1);
    expect(story().movements[0].beats[2].t).not.toBe('Another rewrite.');
    expect($('.notice').textContent).toMatch(/^Undid: Rewrote beat 3/);
    expect($('.notice').textContent).not.toContain('Undo this');
  });

  it('History lists every change with when, and can go back (which can itself be undone)', async () => {
    click('History', $('.topbar')); await settle();
    expect($('.sheet').getAttribute('aria-label')).toBe('History');
    const rows = [...document.querySelectorAll('.sheet .hist:not(.now)')];
    expect(rows.length).toBe(story().history.length);
    expect(rows[0].textContent).toContain('Rewrote beat 2');
    expect(rows[0].textContent).toContain('just now');
    expect(story().movements[0].beats[1].t).toBe('A rewritten beat.');
    click('Go back to before this', rows[0] as HTMLElement); await settle();
    expect(story().movements[0].beats[1].t).not.toBe('A rewritten beat.');
    expect(story().history.pop().label).toBe('Went back to before: Rewrote beat 2');
    click('Undo', $('.topbar')); await settle();
    expect(story().movements[0].beats[1].t).toBe('A rewritten beat.');
  });

  it('Saved · vN opens History too', async () => {
    (document.querySelector('.scrim') as HTMLElement)?.click(); await settle();
    click(/^✓ Saved$/); await settle();
    expect($('.sheet').getAttribute('aria-label')).toBe('History');
    ($('.scrim')).click(); await settle();
  });

  it('a reply that names beats carries chips that jump to them', async () => {
    const { cur } = await import('../src/story/db');
    cur().chat.push({ who: 'editor', text: 'Try this.', affects: 'Affects beats 3, 4' });
    click(/^\S*Spine/, $('.rail')); await settle();
    click('Everything', $('.edhead')); await settle();
    click('Beats 3, 4 ›'); await settle();
    expect($('.stage h1').textContent).toBe('Beats');
    expect($('#beat-3').classList.contains('changed')).toBe(true);
    expect($('#beat-4').classList.contains('changed')).toBe(true);
  });
});
