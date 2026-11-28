// @vitest-environment jsdom
//
// Story COP run locally in a browser (not inside Claude): it opens and works,
// the AI says to open it inside Claude, and exports save as normal downloads.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

const downloads: { name: string; blob: Blob }[] = [];
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 10; i++) await tick(); }
const text = () => document.getElementById('app').textContent;
function click(match: string) {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === match) as HTMLElement;
  if (!b) throw new Error('no button ' + match);
  b.click();
}

beforeAll(async () => {
  localStorage.clear();
  delete (window as any).claude;
  (URL as any).createObjectURL = (b: Blob) => { (URL as any).__last = b; return 'blob:fake'; };
  (URL as any).revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloads.push({ name: this.download, blob: (URL as any).__last }); });
  document.body.innerHTML = '<div id="app"></div>';
  const { start } = await import('../src/app');
  start();
  await settle();
});
afterAll(() => { vi.restoreAllMocks(); });

describe('Story COP run locally', () => {
  it('the AI explains it needs Claude', async () => {
    (document.getElementById('pi') as HTMLTextAreaElement).value = 'An idea';
    document.getElementById('pi').dispatchEvent(new Event('input'));
    click('Start developing'); await settle();
    expect(text()).toContain('Claude isn\'t available in this view. Open this page inside Claude to use the AI.');
  });

  it('the sample loads and exports save as normal downloads', async () => {
    click('Load Last Resort (sample)'); await settle();
    click('Export & save'); await settle();
    click('Download the package (.md)'); await settle();
    click('Back up this story (.json)'); await settle();
    expect(downloads.map((d) => d.name)).toEqual(['Last-Resort-development.md', 'Last-Resort-storycop.json']);
    expect(text()).toContain('Downloaded Last-Resort-storycop.json');
    const md = new TextDecoder().decode(new Uint8Array(await downloads[0].blob.arrayBuffer()));
    expect(md.startsWith('# Last Resort: development package')).toBe(true);
  });
});
