// Reading a file the writer attaches (Dec 8, 2026): critiques and notes from
// another AI or a reader, a treatment, a script. Plain text, Markdown, Fountain,
// Final Draft, Word (.docx) and PDF. Everything is read here in the browser.
import { fdxToFountain } from './fdx';
import { unzipFile } from './unzip';
import { pdfText } from './pdfText';

export interface Attachment { name: string; text: string }
export const ACCEPT = '.txt,.md,.markdown,.fountain,.spmd,.fdx,.docx,.pdf,.rtf,.csv,.json,.html,.htm';
export const MAX_CHARS = 120000;

function docxXmlToText(xml: string) {
  return xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();
}
const rtfToText = (s: string) => s.replace(/\\par[d]?/g, '\n').replace(/\\'([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '').trim();
const htmlToText = (s: string) => { const d = new DOMParser().parseFromString(s, 'text/html'); d.querySelectorAll('script,style').forEach((e) => e.remove()); return (d.body.innerText || d.body.textContent || '').trim(); };

export async function readAttachment(file: File, max = MAX_CHARS): Promise<Attachment> {
  const name = file.name; const ext = (name.match(/\.([^.]+)$/) || [])[1]?.toLowerCase() || '';
  let text = '';
  if (ext === 'doc') throw new Error('“' + name + '” is an old Word file (.doc), which can’t be read here. Save it as .docx or PDF, or copy the text and paste it in.');
  if (ext === 'docx') {
    const files = await unzipFile(new Uint8Array(await file.arrayBuffer()), (n) => n === 'word/document.xml');
    const xml = files['word/document.xml']; if (!xml) throw new Error('Couldn’t find the text inside “' + name + '”.');
    text = docxXmlToText(new TextDecoder().decode(xml));
  } else if (ext === 'pdf') {
    text = await pdfText(new Uint8Array(await file.arrayBuffer()));
    if (text.replace(/\s/g, '').length < 20) throw new Error('Couldn’t read the text in “' + name + '”. It may be a scanned image. Open it, copy the text and paste it in instead.');
  } else {
    text = await file.text();
    if (ext === 'fdx') text = fdxToFountain(text);
    else if (ext === 'rtf') text = rtfToText(text);
    else if (ext === 'html' || ext === 'htm') text = htmlToText(text);
  }
  text = text.replace(/\r\n?/g, '\n').trim();
  if (!text) throw new Error('“' + name + '” looks empty.');
  if (text.length > max) text = text.slice(0, max) + '\n[… the rest of the file was cut off: it’s longer than ' + max / 1000 + 'k characters]';
  return { name, text };
}
