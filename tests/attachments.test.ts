// Reading attached files (Dec 8, 2026): text, Markdown, Final Draft, Word (.docx)
// and PDF, all in the browser. Checked against the app's own Word and PDF exports
// and a compressed PDF with a Unicode font map, the kind Chrome and AI chat
// apps produce.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { readAttachment } from '../src/import/readFile';
import { pdfText } from '../src/import/pdfText';

const golden = (n: string) => readFileSync(resolve(fileURLToPath(new URL('.', import.meta.url)), 'golden', n));
const file = (name: string, data: Uint8Array | string) => new File([data as BlobPart], name);

// A one-page PDF: compressed content, a Type0 font whose codes map to letters
// through a ToUnicode CMap, and the font dictionary inside an object stream.
function chromeLikePdf(lines: string[]) {
  const cmapEntries = []; const codes: Record<string, string> = {}; let next = 1;
  const enc = (s: string) => [...s].map((ch) => { if (!codes[ch]) { codes[ch] = next.toString(16).padStart(4, '0'); cmapEntries.push('<' + codes[ch] + '> <' + ch.codePointAt(0).toString(16).padStart(4, '0') + '>'); next++; } return codes[ch]; }).join('');
  const content = 'BT /F1 12 Tf ' + lines.map((l, i) => '1 0 0 1 72 ' + (700 - i * 14) + ' Tm [<' + enc(l.slice(0, 5)) + '> -50 <' + enc(l.slice(5)) + '>] TJ').join(' ') + ' ET';
  const cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange ' + cmapEntries.length + ' beginbfchar ' + cmapEntries.join(' ') + ' endbfchar endcmap end end';
  const z = (s: string) => Buffer.from(deflateSync(Buffer.from(s, 'latin1'))).toString('latin1');
  const objStmBody = '5 0 ';
  const fontDict = '<< /Type /Font /Subtype /Type0 /BaseFont /Inter /Encoding /Identity-H /ToUnicode 6 0 R >>';
  const objStm = z(objStmBody + fontDict);
  const parts = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >> endobj',
    '4 0 obj << /Filter /FlateDecode /Length ' + z(content).length + ' >>\nstream\n' + z(content) + '\nendstream\nendobj',
    '6 0 obj << /Filter /FlateDecode >>\nstream\n' + z(cmap) + '\nendstream\nendobj',
    '7 0 obj << /Type /ObjStm /N 1 /First ' + objStmBody.length + ' /Filter /FlateDecode >>\nstream\n' + objStm + '\nendstream\nendobj',
  ];
  return Buffer.from('%PDF-1.7\n' + parts.join('\n') + '\ntrailer << /Root 1 0 R >>\n%%EOF', 'latin1');
}

describe('attachments', () => {
  it('reads plain text and Markdown as is', async () => {
    const a = await readAttachment(file('notes.md', '# Notes\n\n- Act 2 sags.\r\n- Polly is flat.'));
    expect(a).toEqual({ name: 'notes.md', text: '# Notes\n\n- Act 2 sags.\n- Polly is flat.' });
  });

  it('reads a Word file (.docx)', async () => {
    const a = await readAttachment(file('Last-Resort.docx', new Uint8Array(golden('Last-Resort.docx'))));
    expect(a.text).toContain('INT. BRANSON TIMESHARE RESORT');
    expect(a.text).toContain('Folks, I');
  });

  it('reads a PDF made by the app (simple fonts)', async () => {
    const t = await pdfText(new Uint8Array(golden('Last-Resort.pdf')));
    expect(t).toContain('INT. BRANSON TIMESHARE RESORT');
    expect(t).toContain('CHAD');
  });

  it('reads a compressed PDF whose fonts map codes to letters (Chrome, AI chat exports)', async () => {
    const t = await pdfText(new Uint8Array(chromeLikePdf(['Act two sags badly.', 'Make Polly funnier — please.'])));
    expect(t).toBe('Act two sags badly.\nMake Polly funnier — please.');
  });

  it('explains what to do with an old .doc or an empty PDF', async () => {
    await expect(readAttachment(file('old.doc', 'x'))).rejects.toThrow(/Save it as .docx or PDF/);
    await expect(readAttachment(file('scan.pdf', '%PDF-1.4\n%%EOF'))).rejects.toThrow(/scanned image/);
  });
});
