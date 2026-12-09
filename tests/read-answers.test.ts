// Reading Claude's answers (Dec 9, 2026): a long answer can be cut off at the
// length limit, or come back with raw line breaks inside its text. Those are
// repaired, keeping everything that arrived, instead of failing with "The editor
// answered in a form I couldn't read."
import { describe, it, expect } from 'vitest';
import { parseJ } from '../src/ai/client';

describe('reading answers', () => {
  it('reads a normal answer', () => {
    expect(parseJ('{"reply":"Hi","changes":[]}')).toEqual({ reply: 'Hi', changes: [] });
  });

  it('repairs raw line breaks inside text, and trailing commas', () => {
    expect(parseJ('{"reply":"Line one\nLine two","changes":[],}')).toEqual({ reply: 'Line one\nLine two', changes: [] });
  });

  it('keeps what arrived when the answer was cut off mid-plan', () => {
    const cut = '{"reply":"The critique is right.","changes":[],"plan":[{"title":"Cut the duplicate boathouse scenes","detail":"Scenes 52 and 53 repeat","scenes":[52,53]},{"title":"Rename Greaves","detail":"Philippa and the grounds';
    const j = parseJ(cut);
    expect(j.reply).toBe('The critique is right.');
    expect(j.plan[0]).toEqual({ title: 'Cut the duplicate boathouse scenes', detail: 'Scenes 52 and 53 repeat', scenes: [52, 53] });
    expect(j.plan[1].title).toBe('Rename Greaves');
  });

  it('copes with a cut right after a key or a comma', () => {
    expect(parseJ('{"reply":"Yes","plan":[{"title":"A","scenes":[1,').plan[0]).toEqual({ title: 'A', scenes: [1] });
    expect(parseJ('{"reply":"Yes","affects":').reply).toBe('Yes');
    expect(parseJ('{"reply":"Yes","aff').reply).toBe('Yes');
  });

  it('copes with code fences around the answer', () => {
    expect(parseJ('```json\n{"reply":"x"}\n```')).toEqual({ reply: 'x' });
  });
});
