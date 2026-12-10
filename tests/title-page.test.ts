// @vitest-environment jsdom
//
// The title page (Dec 9, 2026): Written by is asked for at intake (read from the
// script's title page when it has one), and the script stage has its own Title
// and Written by fields.
import { describe, it, expect, beforeAll } from 'vitest';
import { respond } from './fixtures/responses';
import { titlePageInfo } from '../src/story/titlePage';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 10; i++) await tick(); }
const $ = (sel: string) => document.querySelector(sel) as HTMLInputElement;
function click(label: string | RegExp, root: ParentNode = document) {
  const b = [...root.querySelectorAll('button')].find((x) => typeof label === 'string' ? x.textContent.trim() === label : label.test(x.textContent.trim())) as HTMLElement;
  if (!b) throw new Error('no button ' + label);
  b.click();
}
const db = () => JSON.parse(localStorage.getItem('storycop.v1'));
const story = () => db().stories[db().current];

const SCRIPT = 'Title: THE ONCE AND FUTURE\nCredit: Written by\nAuthor: Dan Greene\n\nINT. BOATHOUSE - NIGHT\n\nWater at the door.\n\nEXT. LAKE - DAWN\n\nIt keeps rising.\n';

describe('reading the title page', () => {
  it('reads Fountain keys', () => {
    expect(titlePageInfo(SCRIPT)).toEqual({ title: 'THE ONCE AND FUTURE', author: 'Dan Greene' });
  });
  it('reads a plain "Written by" page', () => {
    expect(titlePageInfo('THE ONCE AND FUTURE\n\nWritten by\n\nDan Greene\n\nINT. BOATHOUSE - NIGHT\n')).toEqual({ author: 'Dan Greene' });
    expect(titlePageInfo('THE ONCE AND FUTURE\nby Dan Greene\n\nINT. BOATHOUSE - NIGHT\n')).toEqual({ author: 'Dan Greene' });
  });
  it('ignores anything after the first scene', () => {
    expect(titlePageInfo('INT. BOATHOUSE - NIGHT\n\nWritten by\nSomeone\n')).toEqual({});
  });
});

describe('Title and Written by', () => {
  beforeAll(async () => {
    (Range.prototype as any).getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
    (Range.prototype as any).getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
    localStorage.clear();
    (window as any).claude = { use: (n: string) => Promise.resolve(n === 'sample' ? (p: string) => Promise.resolve({ text: respond(p) }) : null) };
    document.body.innerHTML = '<div id="app"></div>';
    const { start } = await import('../src/app');
    start(); await settle();
  });

  it('the intake forms ask for Written by, beside the title', () => {
    expect($('#pa').closest('.tp-row').contains($('#pt'))).toBe(true);
    expect($('#impa').closest('.tp-row').contains($('#impt'))).toBe(true);
  });

  it('a pasted script fills Title and Written by from its title page', async () => {
    const x = $('#impx'); x.value = SCRIPT; x.dispatchEvent(new Event('input')); x.dispatchEvent(new Event('blur')); await settle();
    expect($('#impt').value).toBe('THE ONCE AND FUTURE');
    expect($('#impa').value).toBe('Dan Greene');
    click('Analyze and bring it in'); await settle();
    expect(story().author).toBe('Dan Greene');
  });

  it('the script stage has separate Title and Written by fields', async () => {
    click(/Script/, document.querySelector('.rail')); await settle();
    click('Join the pages into one script'); await settle();
    // The title page is one line in the tools row until you open it (Dec 9, 2026 polish).
    expect($('#sttitle')).toBeNull();
    expect($('.tp-line').textContent).toContain(story().title);
    ($('.tp-line') as HTMLElement).click(); await settle();
    expect($('#sttitle').value).toBe(story().title);
    expect($('#stauthor').value).toBe('Dan Greene');
    // the title changes when you leave the field, as an undoable change
    const t = $('#sttitle'); t.value = 'The Once and Future King'; t.dispatchEvent(new Event('change')); await settle();
    expect(story().title).toBe('The Once and Future King');
    expect(story().history.pop().label).toBe('Renamed: The Once and Future King');
    expect(story().author).toBe('Dan Greene');
    const a = $('#stauthor'); a.value = 'D. J. Greene'; a.dispatchEvent(new Event('input'));
    expect(story().author).toBe('D. J. Greene');
    expect(story().title).toBe('The Once and Future King');
  });

  it('Export shows the same Title page fields, with the same values', async () => {
    click(/Export/); await settle();
    expect($('#exptitle').value).toBe('The Once and Future King');
    expect($('#author').value).toBe('D. J. Greene');
    expect($('#author').closest('.titlepage').textContent).toContain('Written by');
    expect(document.body.textContent).not.toContain('Name for the title page');
  });
});
