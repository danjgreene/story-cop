// The single file published as your Claude artifact (npm run build:artifact)
// must behave like the original prototype artifact. This builds it, runs it
// next to the prototype with the same fake Claude, and compares screens,
// prompts and a saved file.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadPrototype, fakeClaude, type Prototype, type FakeClaude } from './helpers/prototype';
import { respond } from './fixtures/responses';

const BUILT = resolve(process.cwd(), 'dist-artifact', 'story-cop.html');
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }

interface W { p: Prototype; c: FakeClaude }
let A: W, B: W; // A = original prototype, B = built artifact
// Deliberate additions since the prototype (listed in tests/parity.test.ts) are left out.
const ADDED = '.clearall, .confirmnew, .stopjob, .clearpages, .rename, .revise';
const app = (w: W) => { const el = w.p.win.document.getElementById('app').cloneNode(true) as HTMLElement; el.querySelectorAll(ADDED).forEach((x) => x.remove()); return el.innerHTML; };
function click(w: W, match: string | RegExp) {
  const els = [...w.p.win.document.querySelectorAll('button')] as any[];
  const b = els.find((x) => { const t = x.textContent.trim(); return typeof match === 'string' ? t === match : match.test(t); });
  if (!b) throw new Error('no button ' + match);
  b.click();
}
function type(w: W, id: string, value: string) {
  const el = w.p.win.document.getElementById(id);
  el.value = value; el.dispatchEvent(new w.p.win.Event('input')); el.dispatchEvent(new w.p.win.Event('change'));
}
async function both(fn: (w: W) => void) { fn(A); fn(B); await settle(); }

beforeAll(async () => {
  execSync('node scripts/build-artifact.mjs', { stdio: 'pipe' });
  const ca = fakeClaude(respond), cb = fakeClaude(respond);
  A = { p: loadPrototype({ claude: ca }), c: ca };
  B = { p: loadPrototype({ claude: cb, path: BUILT }), c: cb };
  await settle();
}, 60000);
afterAll(() => { A?.p.win.close(); B?.p.win.close(); });

describe('the built artifact file', () => {
  it('is one complete page, titled Story COP, with no API key code', () => {
    const html = readFileSync(BUILT, 'utf8');
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<title>Story COP</title>');
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toMatch(/<meta name="claude:search" content="[^"]{100,600}">/);
    expect(html).not.toMatch(/api\.anthropic\.com|apiKey|x-api-key/);
  });

  // Every screen is redesigned on purpose (Dec 8, 2026): the built file is checked
  // to open on the Library, and against the prototype by prompts and saved files.
  it('opens on the Library', () => { expect(B.p.win.document.querySelector('.lib')).not.toBeNull(); expect(B.p.win.document.body.textContent).toContain('Your stories'); });

  it('pitch, questions and build send the same prompts', async () => {
    await both((w) => { type(w, 'pt', 'Last Resort'); type(w, 'pi', 'Freebie hunters own a crime ring.'); click(w, 'Start developing'); });
    await both((w) => click(w, 'Build the story'));
    // The story workspace is redesigned on purpose (Dec 8, 2026), so from here on
    // the prompts are compared, not the screens.
    expect(B.p.win.document.querySelector('.ws')).not.toBeNull();
    expect(B.c.prompts.map((p) => p.prompt)).toEqual(A.c.prompts.map((p) => p.prompt));
    expect(B.c.prompts.map((p) => p.opts)).toEqual(A.c.prompts.map((p) => p.opts));
    expect(B.c.prompts.length).toBe(2);
  });

  it('saves files through the artifact the same way', async () => {
    click(A, 'Export & save'); click(B, 'Export'); await settle(); // renamed in the redesign
    await both((w) => click(w, 'Download the package (.md)'));
    expect(B.c.saved.map((s) => s.filename)).toEqual(['Last-Resort-development.md']);
    expect(B.c.saved[0].data).toBe(A.c.saved[0].data);
  });
});
