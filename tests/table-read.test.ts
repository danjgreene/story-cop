// @vitest-environment jsdom
//
// The table read (Dec 10, 2026): the script read aloud, a narrator for headings
// and action, a voice for each character. Claude directs each scene first,
// changing only punctuation and pace, never the words.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';
import { testStory } from './fixtures/story';
import { speakHeading, readingOf, autoCast, speakers, applyDirection, voiceRows, voiceScriptText, voiceScriptCSV, NARRATOR } from '../src/script/tableRead';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle(n = 10) { for (let i = 0; i < n; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label + ' in: ' + [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).join(' | '));
  b.click();
}
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const story = () => db().stories[db().current];

const SCRIPT = `INT. DINER - NIGHT

Rain on the windows. GARY slides into a booth.

GARY
(whispering)
They found us.
We have to go.

DONNA
Not before pie.

CUT TO:

EXT. PARKING LOT - CONTINUOUS

Donna runs.`;

describe('the script as lines to read (pure)', () => {
  it('reads scene headings in plain words', () => {
    expect(speakHeading('INT. DINER - NIGHT')).toBe('Interior. Diner. Night.');
    expect(speakHeading('EXT. BRANSON RESORT - SALES FLOOR - DAY')).toBe('Exterior. Branson Resort, Sales Floor. Day.');
    expect(speakHeading('INT./EXT. CAR - MOVING')).toBe('Interior, exterior. Car, Moving.');
  });

  it('gives headings and action to the narrator, speeches to characters, and keeps parentheticals as direction', () => {
    const sc = readingOf(SCRIPT);
    expect(sc.map((s) => s.n)).toEqual([1, 2]);
    expect(sc[0].lines.map((l) => l.who)).toEqual([NARRATOR, NARRATOR, 'GARY', 'DONNA']);
    const gary = sc[0].lines[2];
    expect(gary.text).toBe('They found us. We have to go.');
    expect(gary.dir).toBe('whispering');
    expect(sc[0].lines.some((l) => /CUT TO/.test(l.text))).toBe(false); // transitions aren't read
  });

  it('casts the narrator and the speakers automatically, keeping the writer’s picks', () => {
    const names = speakers(readingOf(SCRIPT));
    const c = autoCast(names);
    expect(c.narrator.voice).toBe('rounded');
    expect(c.chars.GARY.voice).not.toBe(c.chars.DONNA.voice);
    const mine = { ...c, chars: { ...c.chars, GARY: { voice: 'airy', rate: 0.86 } } };
    expect(autoCast(names, mine).chars.GARY).toEqual({ voice: 'airy', rate: 0.86 });
    expect(autoCast(names, mine, true).chars.GARY.voice).toBe(c.chars.GARY.voice);
  });

  it('takes Claude’s punctuation and pace, but never changed words', () => {
    const lines = readingOf(SCRIPT)[0].lines;
    const d = applyDirection(lines, { lines: [
      { id: lines[2].id, text: 'They… found us. We have to go!', rate: 1.2 },
      { id: lines[3].id, text: 'Not before the pie.', rate: 0.9 },
    ] });
    expect(d[2]).toEqual({ id: lines[2].id, text: 'They… found us. We have to go!', rate: 1.2 });
    expect(d[3].text).toBe('Not before pie.'); // a word was added, so the line stays as written
    expect(d[3].rate).toBe(0.9);
    expect(d[0].rate).toBe(1);
  });
});

describe('the voice script export (pure)', () => {
  const scenes = readingOf(SCRIPT);
  const id = scenes[0].lines[2].id;
  const rows = voiceRows(scenes, { [id]: { id, text: 'They… found us. We have to go.', rate: 0.85 } });

  it('has every line with its speaker, and notes from the parenthetical and the pace', () => {
    const g = rows.find((r) => r.who === 'GARY');
    expect(g).toEqual({ scene: 1, heading: 'INT. DINER - NIGHT', who: 'GARY', text: 'They… found us. We have to go.', notes: 'whispering; slowly', rate: 0.85 });
    expect(rows.find((r) => r.who === 'DONNA').notes).toBe('');
  });

  it('writes a text file: title, parts, then scenes with SPEAKER: [notes] text', () => {
    const t = voiceScriptText({ title: 'Diner', author: 'Dan Greene', rows, notes: true, directed: true, date: 'Dec 10, 2026' });
    expect(t.startsWith('DINER — voice script\nWritten by Dan Greene\n')).toBe(true);
    expect(t).toContain('PARTS\nNARRATOR (scene headings and action) — 4 lines\n');
    expect(t).toContain('SCENE 1. INT. DINER - NIGHT\n\nNARRATOR: Interior. Diner. Night.');
    expect(t).toContain('GARY: [whispering; slowly] They… found us. We have to go.');
    expect(voiceScriptText({ title: 'Diner', rows, notes: false, directed: false })).toContain('GARY: They… found us.');
  });

  it('writes a spreadsheet, quoting cells with commas', () => {
    const c = voiceScriptCSV(rows).split('\r\n');
    expect(c[0]).toBe('Scene,Heading,Speaker,Line,Delivery,Pace');
    expect(c).toContain('1,INT. DINER - NIGHT,GARY,They… found us. We have to go.,whispering; slowly,0.85');
    expect(c.some((x) => x.startsWith('1,INT. DINER - NIGHT,NARRATOR,"Interior. Diner. Night."') || x.startsWith('1,INT. DINER - NIGHT,NARRATOR,Interior. Diner. Night.'))).toBe(true);
  });
});

describe('the table read in the script stage', () => {
  const spoken: any[] = []; const prompts: string[] = []; const saved: any[] = [];
  let lineFn: any = () => {}; let stateFn: any = () => {};
  let hold = false; const calls: any[][] = [];
  const say = (lines: any[], fresh = true) => { calls.push(lines); spoken.push(...lines);
    if (hold) { if (fresh) { lineFn({ line: 0, id: lines[0].id }); stateFn({ state: 'speaking' }); } return new Promise<void>(() => {}); } return new Promise<void>((res) => { let i = 0; const next = () => { if (i >= lines.length) { res(); return; } lineFn({ line: i, id: lines[i].id }); i++; setTimeout(next, 0); }; stateFn({ state: 'speaking' }); next(); }); };
  const tts = { speak: (l: any[]) => say(l, true), add: (l: any[]) => say(l, false), stop: () => stateFn({ state: 'idle', reason: 'viewer_stopped' }), pause: () => stateFn({ state: 'paused' }), resume: () => stateFn({ state: 'speaking' }), onLine: (f) => { lineFn = f; }, onState: (f) => { stateFn = f; } };
  const sample = (p: string) => {
    prompts.push(p);
    if (p.includes('You are directing a table read')) {
      const out = [...p.matchAll(/^(L\d+(?:-\d+)?) \| [^|]* \| [^|]* \| (.*)$/gm)].map((m) => ({ id: m[1], text: m[2].replace(/\.$/, '…'), rate: 1.1 }));
      return Promise.resolve({ text: JSON.stringify({ lines: out }) });
    }
    return Promise.resolve({ text: respond(p) });
  };

  beforeAll(async () => {
    (Range.prototype as any).getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
    (Range.prototype as any).getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
    localStorage.clear();
    const st = testStory(); st.seenGuide = true; st.script = SCRIPT;
    localStorage.setItem('storycop.v1', JSON.stringify({ stories: { [st.id]: st }, current: st.id }));
    (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? sample : n === 'tts' ? tts : n === 'downloads' ? { save: (f) => { saved.push(f); return Promise.resolve(); } } : null) };
    document.body.innerHTML = '<div id="app"></div>';
    const { start } = await import('../src/app');
    start(); await settle();
    click(/Script/, $('.rail')); await settle();
  });

  it('opens a bar above the script, with the cast made automatically', async () => {
    click('▶ Table read'); await settle();
    expect($('.scriptmain .tr-bar')).not.toBeNull();
    click('Cast'); await settle();
    expect([...document.querySelectorAll('.tr-name')].map((x) => x.textContent)).toEqual(['Narrator', 'DONNA', 'GARY']);
    expect(story().cast.narrator.voice).toBe('rounded');
  });

  it('a voice and pace chosen for a part are saved with the story', async () => {
    const s = $('select[aria-label="Voice for GARY"]') as HTMLSelectElement; s.value = 'airy'; s.dispatchEvent(new Event('change')); await settle();
    const p = $('select[aria-label="Pace for GARY"]') as HTMLSelectElement; p.value = '0.86'; p.dispatchEvent(new Event('change')); await settle();
    expect(story().cast.chars.GARY).toEqual({ voice: 'airy', rate: 0.86 });
  });

  it('Play directs each scene with Claude, then reads it in the cast’s voices', async () => {
    click('▶ Play'); await settle(40);
    const dir = prompts.filter((p) => p.includes('You are directing a table read'));
    expect(dir.length).toBe(2);
    expect(dir[0]).toContain('| GARY | whispering | They found us. We have to go.');
    const gary = spoken.find((l) => l.text.startsWith('They found us'));
    expect(gary.voice).toBe('airy');
    expect(gary.text).toBe('They found us. We have to go…');
    expect(gary.rate).toBeCloseTo(0.86 * 1.1);
    expect(spoken[0].text).toMatch(/^Interior\. Diner\. Night/);
    expect(spoken[0].voice).toBe('rounded'); // the narrator
    expect(spoken.some((l) => l.text.startsWith('Exterior. Parking Lot'))).toBe(true);
    expect($('.tr-msg').textContent).toBe('The end.');
  });

  it('without direction, the lines are read exactly as written', async () => {
    spoken.length = 0; const before = prompts.length;
    const box = $('.tr-direct input') as HTMLInputElement; box.checked = false; box.dispatchEvent(new Event('change'));
    click('▶ Play'); await settle(40);
    expect(prompts.length).toBe(before);
    expect(spoken.find((l) => l.text.startsWith('They found us')).text).toBe('They found us. We have to go.');
  });

  it('starts from the scene chosen in From', async () => {
    spoken.length = 0;
    const f = $('.tr-from') as HTMLSelectElement; f.value = '2'; f.dispatchEvent(new Event('change'));
    click('▶ Play'); await settle(40);
    expect(spoken[0].text).toMatch(/^Exterior\. Parking Lot/);
  });

  it('shows overall progress: scene, percent and time left', async () => {
    expect($('.tr-track')).not.toBeNull();
    expect($('.tr-where').textContent).toMatch(/Scene \d+ of 2 · \d+% · \d+ min left/);
  });

  it('a click in the script while it’s being read jumps the reading there', async () => {
    const ed = await import('../src/ui/scriptEditor');
    hold = true; calls.length = 0;
    const f = $('.tr-from') as HTMLSelectElement; f.value = '1'; f.dispatchEvent(new Event('change'));
    click('▶ Play'); await settle(20);
    expect(calls[0][0].text).toMatch(/^Interior\. Diner/);
    expect($('.tr-now').textContent).toContain('Scene 1');
    // click on DONNA's speech (line 10 of the script)
    const before = calls.length;
    ed.jumpToLine(10); $('.cm-content').dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); await settle(20);
    expect(calls[before][0].text.startsWith('Not before pie')).toBe(true); // the new reading starts at the click
    expect($('.tr-now').textContent).toContain('DONNA');
    hold = false;
    click('■ Stop'); await settle();
    expect($('.tr-msg').textContent).toBe('Stopped.');
  });

  it('a click while stopped sets where Play starts', async () => {
    const ed = await import('../src/ui/scriptEditor');
    calls.length = 0;
    ed.jumpToLine(16); $('.cm-content').dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); await settle();
    expect(($('.tr-from') as HTMLSelectElement).value).toBe('2');
    click('▶ Play'); await settle(40);
    expect(calls[0][0].text).toMatch(/^Donna runs/);
  });

  it('Export saves a voice script of the whole script, directed by Claude', async () => {
    const box = $('.tr-direct input') as HTMLInputElement; box.checked = true; box.dispatchEvent(new Event('change')); await settle();
    click('Voice script', $('.tr-bar')); await settle();
    expect($('.tr-exp').textContent).toContain('Claude directs all 2 scenes first');
    click('Voice script (.txt)'); await settle(40);
    const f = saved[saved.length - 1];
    expect(f.filename).toMatch(/-voice-script\.txt$/);
    expect(f.data).toContain('GARY: [whispering; a little faster] They found us. We have to go…'); // the fake direction: … at the end, pace 1.1
    expect($('.tr-msg').textContent).toContain('Upload it to the AI voice service');
    click('Spreadsheet (.csv)'); await settle(40);
    expect(saved[saved.length - 1].filename).toMatch(/\.csv$/);
    expect(saved[saved.length - 1].data.split('\r\n')[0]).toBe('Scene,Heading,Speaker,Line,Delivery,Pace');
  });

  it('× closes the bar', async () => {
    ($('[aria-label="Close the table read"]')).click(); await settle();
    expect($('.tr-bar')).toBeNull();
  });
});
