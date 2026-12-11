// @vitest-environment jsdom
//
// AI revisions in the script, as tracked changes (Dec 8, 2026). The writer talks
// to the Editor (a note, or an attached critique). The Editor gives its take and a
// numbered plan of changes; the writer unticks what they don't want and presses
// "Make these changes". Each scene the plan touches is revised, and the edits come
// back struck through and highlighted; nothing changes until each is accepted;
// Undo takes accepted ones back. In the script, the Editor reads the scene you're
// in, the selection, or the whole script.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';
import { testStory } from './fixtures/story';
import { scriptText } from '../src/export/fountain';
import { makeRevision } from '../src/story/revision';
import { sceneRanges } from '../src/script/parse';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 10; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
function type(id: string, value: string) { const el = document.getElementById(id) as HTMLInputElement; el.value = value; el.dispatchEvent(new Event('input')); }
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const story = () => db().stories[db().current];
const joined = scriptText(testStory());

const OLD1 = 'CHAD\nFolks, I\'m going to be honest with you.';
const NEW1 = 'CHAD\nFolks. Honesty time.';
const OLD2 = 'GARY\n(to Donna)\nHe\'s going to be honest with us.';
let edits: any[] = [
  { find: OLD1, replace: NEW1, why: '1: Shorter, more salesman.' },
  { find: OLD2, replace: '', why: '2: Cut the echo.' },
];
let plan: any[] = [
  { title: 'Make Chad colder', detail: 'He stops pretending to be their friend.', scenes: [1] },
  { title: 'Cut Gary’s echo', detail: 'It repeats Chad.', scenes: [1] },
];
// The first plan for a critique is a draft with a question; once answered, it's ready (Dec 9, 2026).
let questions: string[] = ['Colder how: rude, or just indifferent?'];
let ready = false;
const prompts: string[] = [];
const sample = (prompt: string) => {
  prompts.push(prompt);
  const task = prompt.slice(prompt.indexOf('TASK:\n') + 6);
  if (task.startsWith('Revise one scene of the screenplay')) {
    const passage = task.slice(task.indexOf('PASSAGE:\n') + 9);
    return Promise.resolve({ text: JSON.stringify({ summary: 'Colder Chad.', edits: edits.filter((e) => passage.includes(e.find)) }) });
  }
  if (task.includes('\nSCENES:\n')) return Promise.resolve({ text: JSON.stringify({ reply: 'The critique is right about Chad.', changes: [], affects: '', plan, questions, ready }) });
  return Promise.resolve({ text: respond(prompt) });
};
const last = () => prompts[prompts.length - 1];

describe('turning an answer into edits (pure)', () => {
  it('keeps edits that match, drops ones that don\'t or overlap', () => {
    const text = 'A\n\nB line\n\nC line\n\nD';
    const r = makeRevision(text, 0, text.length, 'n', 'w', { summary: 's', edits: [
      { find: 'C line', replace: 'C2', why: '' }, { find: 'Z', replace: 'q' }, { find: 'B line\n\nC', replace: 'x' }, { find: '\nB line\n', replace: 'B!' }] });
    expect(r.edits.map((e) => e.find)).toEqual(['\nB line\n', 'C line']);
    expect(r.dropped).toBe(2);
  });
  it('only looks inside the passage it was given', () => {
    const text = 'X one\n\nX one';
    const r = makeRevision(text, 7, text.length, 'n', 'w', { edits: [{ find: 'X one', replace: 'Y' }] });
    expect(r.edits[0].at).toBe(7);
  });
  it('finds every scene by character position', () => {
    const t = 'INT. A - DAY\n\nOne.\n\nEXT. B - NIGHT\n\nTwo.';
    expect(sceneRanges(t).map((s) => [s.n, s.heading, t.slice(s.from, s.to)])).toEqual([[1, 'INT. A - DAY', 'INT. A - DAY\n\nOne.\n'], [2, 'EXT. B - NIGHT', 'EXT. B - NIGHT\n\nTwo.']]);
  });
});

describe('revising the script with the Editor', () => {
  beforeAll(async () => {
    (Range.prototype as any).getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
    (Range.prototype as any).getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
    localStorage.clear();
    const st: any = testStory(); st.seenGuide = true; st.script = joined;
    localStorage.setItem('storycop.v1', JSON.stringify({ stories: { [st.id]: st }, current: st.id }));
    (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? sample : null) };
    // The store was already loaded (empty) by the pure tests above, so load the story into it.
    const dbm = await import('../src/story/db'); Object.assign(dbm.DB, JSON.parse(localStorage.getItem('storycop.v1')));
    (await import('../src/ui/state')).UI.view = 'cop';
    document.body.innerHTML = '<div id="app"></div>';
    const { start } = await import('../src/app');
    start(); await settle();
    click(/Script/, $('.rail')); await settle();
  });

  it('there is one place to revise: the Editor (no separate note box)', () => {
    expect($('#scriptNote')).toBeNull();
    expect(document.body.textContent).toContain('Revise with the Editor');
  });

  it('in the script, a message to the Editor includes the scene you are in, and the scene list', async () => {
    type('composer', 'Is Chad funny enough?'); click('Send'); await settle();
    expect(last()).toContain('SCRIPT (scene 1, INT. BRANSON TIMESHARE RESORT - SALES FLOOR - DAY (page 1)):');
    expect(last()).toContain(OLD1);
    expect(last()).toContain('SCENES:\n1. INT. BRANSON TIMESHARE RESORT');
  });

  it('a critique gets a take and a numbered plan, and nothing changes yet', async () => {
    const before = story().script;
    const { addFiles } = await import('../src/ui/attach');
    await addFiles('chat', [new File(['Chad is too nice. Gary repeats himself.'], 'critique.md')]); await settle();
    expect(($('#edscope') as HTMLSelectElement).value).toBe('all'); // a critique reads the whole script
    type('composer', 'What do you think of this critique?'); click('Send'); await settle();
    expect(last()).toContain('SCRIPT (the whole script):');
    expect(last()).toContain('[Attached file: critique.md]');
    expect(story().script).toBe(before);
    expect(story().revision).toBeUndefined();
    const latest = [...document.querySelectorAll('.plan')].pop();
    expect([...latest.querySelectorAll('li b')].map((b) => b.textContent)).toEqual(['1. Make Chad colder', '2. Cut Gary’s echo']);
    expect(latest.textContent).toContain('Scene 1');
  });

  it('the first plan is a draft: no checkboxes, the Editor’s questions under it, and it needs you', () => {
    const latest = [...document.querySelectorAll('.plan')].pop();
    expect(latest.classList.contains('draft')).toBe(true);
    expect(latest.textContent).toContain('Proposed plan · draft');
    expect(latest.querySelectorAll('input[type=checkbox]').length).toBe(0);
    expect(document.body.textContent).not.toContain('Make these changes');
    expect([...document.querySelectorAll('.planq li')].pop().textContent).toBe('Colder how: rude, or just indifferent?');
    expect([...document.querySelectorAll('.thread')].pop().textContent).toContain('Needs you');
    expect(last()).toContain('"questions"');
  });

  it('answering sends the draft and its questions back, and a settled plan becomes the checklist', async () => {
    questions = []; ready = true;
    type('composer', 'Indifferent. Go ahead.'); click('Send'); await settle();
    const sent = (s: string) => JSON.stringify(s).slice(1, -1); // the conversation goes as JSON
    expect(last()).toContain(sent('[Draft plan:]\n1. Make Chad colder: He stops pretending to be their friend. (scenes 1)'));
    expect(last()).toContain(sent('[Questions for the writer:]\n1. Colder how: rude, or just indifferent?'));
    const plans = [...document.querySelectorAll('.plan')];
    expect(plans.pop().querySelectorAll('input[type=checkbox]').length).toBe(2);
    expect(document.body.textContent).toContain('Make these changes');
    // the earlier draft says it was replaced
    expect(document.body.textContent).toContain('Plan replaced');
  });

  it('"Use this plan" turns a draft into the checklist without asking Claude', async () => {
    questions = ['Anything else?']; ready = false;
    type('composer', 'Another pass.'); click('Send'); await settle();
    expect(document.body.textContent).not.toContain('Make these changes');
    const n = prompts.length;
    click('Use this plan'); await settle();
    expect(prompts.length).toBe(n);
    expect(story().chat.filter((m) => m.plan).pop().planReady).toBe(true);
    expect(document.body.textContent).toContain('Make these changes');
    expect(document.querySelector('.planq')).toBeNull();
    questions = []; ready = true;
  });

  it('only the checked changes are made, scene by scene, as tracked changes', async () => {
    const box = [...document.querySelectorAll('[aria-label="Include change 2"]')].pop() as HTMLInputElement;
    box.checked = false; box.dispatchEvent(new Event('change')); await settle();
    click('Make the 1 checked change'); await settle();
    expect(last()).toContain('Revise one scene of the screenplay');
    expect(last()).toContain('DO IN THIS SCENE (scene 1, INT. BRANSON TIMESHARE RESORT - SALES FLOOR - DAY (page 1)):\n1. Make Chad colder');
    expect(last()).toContain('2. Cut Gary’s echo: It repeats Chad. [the writer left this one out]');
    expect(story().script).toBe(joined); // nothing changed yet
    expect(story().revision.edits.length).toBe(2);
    expect($('.review').textContent).toContain('2 changes to review');
    expect(document.querySelectorAll('.rv-ins').length).toBe(2);
    expect($('.rv-ins').textContent).toContain('Folks. Honesty time.');
    expect([...document.querySelectorAll('.plan')].pop().textContent).toContain('sent to the script');
  });

  it('accepting one change applies only that one', async () => {
    ($('[aria-label="Accept change 1"]')).click(); await settle(); // the button inside the script
    expect(story().script).toContain(NEW1);
    expect(story().script).toContain(OLD2);
    expect(story().history.pop().label).toBe('Accepted a script change: 1: Shorter, more salesman.');
    expect($('.review').textContent).toContain('1 change to review');
  });

  it('rejecting the last one puts the revision away and notes it', async () => {
    click('Reject', $('.review .revrow')); await settle();
    expect(story().revision).toBeUndefined();
    expect(story().script).toContain(OLD2);
    expect($('.review')).toBeNull();
    expect(story().chat.some((m) => /accepted 1 of 2 changes/.test(m.text))).toBe(true);
    // A round with an accepted change marks the script changed and checks the story against it (Dec 10, 2026).
    expect(story().chat.some((m) => /^Checked the story against the script/.test(m.text))).toBe(true);
  });

  // The review panel (Dec 9, 2026): changes grouped by plan item, one line each,
  // with Accept / Reject for the whole group; what changed per scene folded away.
  it('groups the changes by plan item, and a group can be accepted at once', async () => {
    const COLD = 'CHAD\nFolks.'; // the line was already changed once above
    edits = [{ find: NEW1, replace: COLD, why: '1: Colder.' }, { find: OLD2, replace: '', why: '2: Cut the echo.' }];
    plan = [{ title: 'Make Chad colder', detail: '', scenes: [1] }, { title: 'Cut Gary’s echo', detail: '', scenes: [1] }];
    const before = story().script;
    type('composer', 'Two things'); click('Send'); await settle();
    click('Make these changes'); await settle();
    const heads = [...document.querySelectorAll('.review .revgtoggle')].map((b) => b.textContent);
    expect(heads).toEqual(['▸1. Make Chad colder1 change', '▸2. Cut Gary’s echo1 change']);
    expect($('.review .revhead').textContent).toContain('2 changes to review');
    expect($('.revnotes summary').textContent).toBe('What changed, scene by scene (1)');
    click('Accept it', $('.review .revgroup')); await settle();
    expect(story().script).toContain(COLD);
    expect(story().script).toContain(OLD2);
    expect(story().history.pop().label).toBe('Accepted script changes: 1. Make Chad colder');
    click('Reject', $('.review .revrow')); await settle(); // one group left: its changes show directly
    expect(story().revision).toBeUndefined();
    click('Undo', $('.topbar')); await settle();
    expect(story().script).toBe(before);
  });

  it('the panel folds to its header', async () => {
    edits = [{ find: OLD2, replace: 'GARY\nNo.', why: '1: Drier.' }];
    plan = [{ title: 'Make Gary drier', detail: '', scenes: [1] }];
    type('composer', 'Drier Gary'); click('Send'); await settle();
    click('Make these changes'); await settle();
    ($('.revfold')).click(); await settle();
    expect($('.review').classList.contains('folded')).toBe(true);
    expect($('.review .revrow')).toBeNull();
    ($('.revfold')).click(); await settle();
    click('Reject all'); await settle();
  });

  it('Accept all applies everything at once, and Undo takes it all back', async () => {
    edits = [{ find: OLD2, replace: 'GARY\nUh huh.', why: '1: Drier.' }];
    plan = [{ title: 'Make Gary drier', detail: '', scenes: [1] }];
    const before = story().script;
    type('composer', 'Make Gary drier'); click('Send'); await settle();
    click('Make these changes'); await settle();
    expect(story().revision.edits.length).toBe(1);
    click('Accept all'); await settle();
    expect(story().script).toContain('GARY\nUh huh.');
    click('Undo', $('.topbar')); await settle();
    expect(story().script).toBe(before);
  });
});
