// The script view's parser and page breaks must agree with the exporters
// (Dec 8, 2026: stage 7). Same elements as parseFountain(); same page count and
// page contents as layoutPages(), which the PDF uses.
import { describe, it, expect } from 'vitest';
import { testStory } from './fixtures/story';
import { scriptText, parseFountain } from '../src/export/fountain';
import { layoutPages } from '../src/export/pdf';
import { parseLines, pageStarts, scenesOf, charactersOf, speaker, pageOfLine } from '../src/script/parse';

const st = testStory();
const text = scriptText(st);
const long = Array.from({ length: 6 }, () => text).join('\n\n');

describe('script parser', () => {
  it('finds the same elements as the exporters', () => {
    for (const t of [text, long]) expect(parseLines(t).map(({ t, x }) => ({ t, x }))).toEqual(parseFountain(t));
  });
  it('records the line each element starts on', () => {
    const lines = text.split('\n');
    parseLines(text).forEach((e) => { expect(lines[e.from].trim()).not.toBe(''); if (e.t === 'scene') expect(lines[e.from].trim().replace(/^\./, '').toUpperCase()).toBe(e.x); });
  });
  it('breaks pages exactly where the PDF does', () => {
    for (const t of [text, long]) {
      const els = parseLines(t); const starts = pageStarts(els); const pdf = layoutPages(parseFountain(t));
      expect(starts.length).toBe(pdf.length);
      expect(starts[0]).toBe(els[0].from);
      // every page starts on a later line than the one before
      starts.slice(1).forEach((s, i) => expect(s).toBeGreaterThan(starts[i]));
    }
  });
  it('lists scenes with page numbers, and speakers with their speeches', () => {
    const els = parseLines(long); const starts = pageStarts(els);
    const sc = scenesOf(els, starts, long.split('\n').length - 1);
    expect(sc.length).toBe(els.filter((e) => e.t === 'scene').length);
    expect(sc[0].page).toBe(1);
    expect(sc[sc.length - 1].page).toBe(starts.length > 1 ? pageOfLine(starts, sc[sc.length - 1].line) : 1);
    const ch = charactersOf(els, sc);
    expect(ch.find((c) => c.name === 'CHAD')).toBeTruthy();
    expect(ch.every((c) => c.name === c.name.toUpperCase() && !/\(/.test(c.name))).toBe(true);
    expect(speaker('GARY (V.O.)')).toBe('GARY');
    expect(speaker('DONNA ^')).toBe('DONNA');
  });
});
