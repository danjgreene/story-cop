// @vitest-environment jsdom
//
// Keeping the story in step with the script (Dec 10, 2026). Once the script
// exists, Scenes lists the script's scenes and Pages points to the script. The
// story (logline, spine, movements, beats) gets suggested updates from Claude's
// check against the script, as cards the writer accepts or rejects; locked
// decisions are never rewritten, only flagged.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';
import { testStory } from './fixtures/story';
import { scriptText } from '../src/export/fountain';
import { readCheck, applyUpdate } from '../src/story/storyCheck';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle(n = 10) { for (let i = 0; i < n; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const $$ = (sel: string) => [...document.querySelectorAll(sel)] as HTMLElement[];
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const story = () => db().stories[db().current];
let n = 0; const id = () => 'u' + (++n);

describe('reading and applying updates (pure)', () => {
  it('keeps only updates that point at something and change it', () => {
    const st = testStory();
    const k = st.spine[0].k; const b1 = st.movements[0].beats[0];
    const c = readCheck(st, { summary: 'Moved.', updates: [
      { kind: 'logline', text: 'A new logline.' },
      { kind: 'logline', text: st.logline }, // no change
      { kind: 'spine', key: k.toLowerCase(), text: 'Something else.' },
      { kind: 'spine', key: 'NOBODY WANTS', text: 'x' }, // no such line
      { kind: 'beat', n: b1.n, text: 'Beat one, rewritten.' },
      { kind: 'beat', n: 999, text: 'x' }, // no such beat
      { kind: 'movement', n: 1, field: 'summary', text: 'New summary.' },
      { kind: 'beat-cut', n: 2 },
      { kind: 'beat-add', n: 1, text: 'A new beat.' },
    ], conflicts: [{ text: 'The ending no longer pays off the theme.' }] }, id);
    expect(c.items.map((u) => u.kind)).toEqual(['logline', 'spine', 'beat', 'movement', 'beat-cut', 'beat-add']);
    expect(c.items[1].key).toBe(k);
    expect(c.items[2].now).toBe(b1.t);
    expect(c.conflicts).toEqual(['The ending no longer pays off the theme.']);
  });

  it('adds and cuts beats, numbering them again', () => {
    const st = testStory(); const count = st.movements.flatMap((m) => m.beats).length;
    const b2 = st.movements[0].beats[1].t;
    const c = readCheck(st, { updates: [{ kind: 'beat-add', n: 1, text: 'Inserted.' }, { kind: 'beat-cut', n: 2 }] }, id);
    expect(applyUpdate(st, c.items[0])).toBe(true);
    expect(st.movements[0].beats[1]).toEqual({ n: 2, t: 'Inserted.' });
    // the cut still finds the old beat 2 by its text, now that it's beat 3
    expect(applyUpdate(st, c.items[1])).toBe(true);
    const all = st.movements.flatMap((m) => m.beats);
    expect(all.length).toBe(count);
    expect(all.some((b) => b.t === b2)).toBe(false);
    expect(all.map((b) => b.n)).toEqual(all.map((_, i) => i + 1));
  });
});

describe('the story check in the app', () => {
  let answer: any = null; const prompts: string[] = [];
  const sample = (p: string) => {
    prompts.push(p);
    if (p.includes('is the master copy of this story')) return Promise.resolve({ text: JSON.stringify(answer) });
    return Promise.resolve({ text: respond(p) });
  };

  beforeAll(async () => {
    (Range.prototype as any).getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
    (Range.prototype as any).getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
    localStorage.clear();
    const st = testStory(); st.seenGuide = true; st.script = scriptText(testStory());
    localStorage.setItem('storycop.v1', JSON.stringify({ stories: { [st.id]: st }, current: st.id }));
    (window as any).claude = { use: (k: string) => Promise.resolve(k === 'sample' ? sample : null) };
    document.body.innerHTML = '<div id="app"></div>';
    const { start } = await import('../src/app');
    start(); await settle();
  });

  it('Scenes lists the script’s own scenes; Pages points to the script', async () => {
    click(/Scenes/, $('.rail')); await settle();
    const links = $$('.scenelink');
    expect(links.length).toBeGreaterThan(1);
    expect(links[0].textContent).toContain('INT. BRANSON TIMESHARE RESORT - SALES FLOOR - DAY');
    expect($('.rail').textContent).toContain(links.length + ' scenes in the script');
    links[0].click(); await settle();
    expect($('.stage h1').textContent).toBe('Script');
    click(/Pages/, $('.rail')); await settle();
    expect($('.stage').textContent).toContain('Your pages are now the script');
  });

  it('Spine offers to check the story; the check leaves cards on the stages', async () => {
    const st = story(); const k = st.spine[0].k; const b1 = st.movements[0].beats[0];
    answer = { summary: 'The script moved.', updates: [
      { kind: 'logline', text: 'Two freebie hunters become accidental mob bosses.', why: 'Scene 12 makes them owners.' },
      { kind: 'spine', key: k, text: 'A free TV, and then their freedom.', why: 'Scene 30.' },
      { kind: 'beat', n: b1.n, text: 'Gary and Donna sit through the pitch for the TV.', why: 'Scene 1.' },
      { kind: 'beat-add', n: b1.n, text: 'Donna signs without reading.', why: 'Scene 2.' },
    ], conflicts: [{ text: 'The ending no longer has them pay full price.' }] };
    click(/Spine/, $('.rail')); await settle();
    expect($('.sc-panel').textContent).toContain('See whether this still matches the script');
    click('Check the story against the script', $('.sc-panel')); await settle(20);
    expect(prompts.some((p) => p.includes('is the master copy of this story') && p.includes('SCREENPLAY:\nINT. BRANSON'))).toBe(true);
    // two cards here (logline, spine), two on Beats; the rail marks both stages
    expect($$('.sc-card').length).toBe(2);
    expect($('.sc-conflicts').textContent).toContain('pay full price');
    expect($('.rail').textContent).toContain('2 updates from the script');
    expect($$('.rail .chgdot.drift').length).toBe(2);
    expect(story().chat.some((m) => /^Checked the story against the script: 4 suggested updates/.test(m.text))).toBe(true);
  });

  it('Accept changes the story (and Undo takes it back); Reject leaves it', async () => {
    const before = story().logline;
    click('Accept', $$('.sc-card')[0]); await settle();
    expect(story().logline).toBe('Two freebie hunters become accidental mob bosses.');
    click('Undo', $('.topbar')); await settle();
    expect(story().logline).toBe(before);
    click('Accept', $$('.sc-card')[0]); await settle();
    const spine0 = story().spine[0].v;
    click('Reject', $$('.sc-card')[0]); await settle();
    expect(story().spine[0].v).toBe(spine0);
    expect($$('.sc-card').length).toBe(0);
    expect(story().storyCheck.items.map((u) => u.state)).toEqual(['accepted', 'rejected', 'pending', 'pending']);
  });

  it('Beats: Accept all applies the stage’s updates', async () => {
    click(/Beats/, $('.rail')); await settle();
    expect($$('.sc-card').length).toBe(2);
    click('Accept all 2'); await settle();
    const beats = story().movements[0].beats;
    expect(beats[0].t).toBe('Gary and Donna sit through the pitch for the TV.');
    expect(beats[1]).toEqual({ n: 2, t: 'Donna signs without reading.' });
    expect($$('.rail .chgdot.drift').length).toBe(0);
  });

  it('typing in the script marks it changed, and the Script stage offers the check', async () => {
    const scr = await import('../src/story/script');
    click(/Script/, $('.rail')); await settle();
    scr.saveScriptEdit(story().script + '\n\nNew action line.', Date.now()); // as the editor does after a pause
    const { render } = await import('../src/ui/refresh'); render(); await settle();
    expect(story().scriptChanged).toBe(true);
    expect($('.stagefoot').textContent).toContain('changed since the story was last checked');
    answer = { summary: 'Still matches.', updates: [], conflicts: [] };
    click('Check the story', $('.stagefoot')); await settle(20);
    expect(story().scriptChanged).toBe(false);
    expect($('.stagefoot').textContent).toContain('The story still matches the script.');
  });
});
