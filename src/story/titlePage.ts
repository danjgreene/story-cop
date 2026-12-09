// The title page: who wrote the story (Dec 9, 2026). The name is asked for when a
// story starts (New idea, Bring in a script) and can be changed on the script stage.
import { DB } from './db';

// Reads the title and author from a script's title page: Fountain keys
// (Title:, Author:, Written by:), or a "Written by" / "by" line followed by a
// name, before the first scene heading.
export function titlePageInfo(text: string): { title?: string; author?: string } {
  const lines = String(text || '').replace(/\r/g, '').split('\n').slice(0, 80);
  const out: { title?: string; author?: string } = {};
  const clean = (s: string) => s.replace(/[_*]/g, '').trim();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^(?:\.(?!\.)|(?:INT|EXT|EST|INT\.?\/EXT|I\/E)[.\s])/i.test(l)) break;
    let m = /^title\s*:\s*(.*)$/i.exec(l);
    if (m) { const t = clean(m[1]) || clean(lines[i + 1] || ''); if (t && !out.title) out.title = t; continue; }
    m = /^(?:authors?|written by)\s*:\s*(.*)$/i.exec(l);
    if (m) { const a = clean(m[1]) || clean(lines[i + 1] || ''); if (a && !out.author) out.author = a; continue; }
    m = /^(?:written\s+|screenplay\s+|teleplay\s+)?by\b[:\s]*(.*)$/i.exec(l);
    if (m && !out.author) {
      let a = clean(m[1]);
      for (let k = i + 1; !a && k < Math.min(lines.length, i + 4); k++) a = clean(lines[k]);
      if (a && a.length < 80 && !/^(?:credit|source|draft)/i.test(a)) out.author = a;
    }
  }
  return out;
}

// The name used on the newest story, to fill in the next one.
export function lastAuthor(): string {
  const all = Object.values(DB.stories || {}) as any[];
  const named = all.filter((s) => s && s.author).sort((a, b) => (b.created || 0) - (a.created || 0));
  return named.length ? named[0].author : '';
}
