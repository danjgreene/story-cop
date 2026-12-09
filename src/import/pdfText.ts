// Getting the text out of a PDF, page by page, without a PDF library
// (Dec 8, 2026: attachments). Handles compressed streams, object streams and
// fonts with a ToUnicode map (what Chrome, Word and most AI chat exports
// produce). Scanned PDFs have no text to find; the caller says so.
import { inflateRaw } from './unzip';

const latin1 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + 8192))); return s; };
async function inflate(bin: string): Promise<string> {
  const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i) & 255;
  try { return latin1(await inflateRaw(b, 'deflate')); } catch (e) { /* try without the zlib wrapper */ }
  try { return latin1(await inflateRaw(b.subarray(2))); } catch (e) { return ''; }
}

interface Obj { dict: string; stream?: string }

async function readObjects(src: string): Promise<Record<number, Obj>> {
  const objs: Record<number, Obj> = {};
  const re = /(\d+)\s+\d+\s+obj\b/g; let m;
  while ((m = re.exec(src))) {
    const start = re.lastIndex; const end = src.indexOf('endobj', start); if (end < 0) break;
    let body = src.slice(start, end); let stream: string;
    const si = body.search(/\bstream\r?\n/);
    if (si >= 0) {
      const dict = body.slice(0, si); const sStart = si + body.slice(si).indexOf('\n') + 1;
      let raw = body.slice(sStart); const ei = raw.lastIndexOf('endstream'); if (ei >= 0) raw = raw.slice(0, ei).replace(/\r?\n$/, '');
      stream = /\/FlateDecode/.test(dict) ? await inflate(raw) : raw; body = dict;
    }
    objs[+m[1]] = { dict: body, stream };
    re.lastIndex = end + 6;
  }
  // Objects packed inside object streams.
  for (const o of Object.values(objs)) {
    if (!/\/Type\s*\/ObjStm/.test(o.dict) || !o.stream) continue;
    const n = +(o.dict.match(/\/N\s+(\d+)/) || [])[1], first = +(o.dict.match(/\/First\s+(\d+)/) || [])[1];
    const head = o.stream.slice(0, first).trim().split(/\s+/).map(Number);
    for (let k = 0; k < n; k++) { const num = head[2 * k], off = head[2 * k + 1], next = k + 1 < n ? head[2 * k + 3] : o.stream.length - first; if (!objs[num]) objs[num] = { dict: o.stream.slice(first + off, first + next) }; }
  }
  return objs;
}

const ref = (s: string, key: string) => { const m = s.match(new RegExp('/' + key + '\\s+(\\d+)\\s+\\d+\\s+R')); return m ? +m[1] : null; };
const refs = (s: string) => [...s.matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => +m[1]);
// A dictionary value that may be inline (<< … >>) or a reference.
function sub(objs: Record<number, Obj>, s: string, key: string): string {
  const r = ref(s, key); if (r != null && objs[r]) return objs[r].dict;
  const i = s.search(new RegExp('/' + key + '\\s*<<')); if (i < 0) return '';
  let d = 0, j = s.indexOf('<<', i); const st = j;
  for (; j < s.length; j++) { if (s.startsWith('<<', j)) { d++; j++; } else if (s.startsWith('>>', j)) { d--; j++; if (!d) break; } }
  return s.slice(st, j + 1);
}

interface CMap { map: Record<string, string>; bytes: number }
function parseCMap(t: string): CMap {
  const map: Record<string, string> = {}; let bytes = 1;
  const cs = t.match(/begincodespacerange\s*<([0-9a-fA-F]+)>/); if (cs) bytes = cs[1].length / 2;
  const u = (hex: string) => { let s = ''; for (let i = 0; i + 4 <= hex.length; i += 4) s += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16)); return s; };
  for (const blk of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) map[m[1].toLowerCase()] = u(m[2]);
  for (const blk of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]+>|\[[^\]]*\])/g)) {
      const a = parseInt(m[1], 16), b = parseInt(m[2], 16), w = m[1].length;
      if (m[3][0] === '[') { const list = [...m[3].matchAll(/<([0-9a-fA-F]+)>/g)].map((x) => u(x[1])); for (let c = a; c <= b && c - a < list.length; c++) map[c.toString(16).padStart(w, '0')] = list[c - a]; }
      else { const base = parseInt(m[3].slice(1, -1), 16); for (let c = a; c <= b && c - a < 65536; c++) map[c.toString(16).padStart(w, '0')] = String.fromCodePoint(base + c - a); }
    }
  }
  return { map, bytes };
}

// The bytes of a PDF string: (literal) or <hex>.
function strBytes(tok: string): string {
  if (tok[0] === '<') { const h = tok.slice(1, -1).replace(/\s/g, ''); let s = ''; for (let i = 0; i < h.length; i += 2) s += String.fromCharCode(parseInt((h.slice(i, i + 2) + '0').slice(0, 2), 16)); return s; }
  let s = ''; const b = tok.slice(1, -1);
  for (let i = 0; i < b.length; i++) {
    const c = b[i]; if (c !== '\\') { s += c; continue; }
    const n = b[++i];
    if (/[0-7]/.test(n)) { let o = n; while (o.length < 3 && /[0-7]/.test(b[i + 1])) o += b[++i]; s += String.fromCharCode(parseInt(o, 8)); }
    else s += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as any)[n] ?? (n === '\r' || n === '\n' ? '' : n);
  }
  return s;
}
function decode(bytes: string, cm: CMap | null): string {
  if (!cm) return bytes;
  let out = ''; const w = cm.bytes;
  for (let i = 0; i < bytes.length; i += w) { let k = ''; for (let j = 0; j < w; j++) k += (bytes.charCodeAt(i + j) || 0).toString(16).padStart(2, '0'); out += cm.map[k] ?? ''; }
  return out;
}

function pageText(content: string, fonts: Record<string, CMap | null>): string {
  const toks = content.match(/\((?:\\[\s\S]|[^\\)])*\)|<[0-9a-fA-F\s]*>|\[|\]|\/[^\s/\[\]()<>]+|-?\d*\.?\d+|[A-Za-z'"*]+/g) || [];
  let out = '', font: CMap | null = null, lastY: number | null = null; const stack: string[] = []; let inArr = false; let arr: string[] = [];
  const nl = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  for (const t of toks) {
    if (t === '[') { inArr = true; arr = []; continue; }
    if (t === ']') { inArr = false; stack.push('__ARR__'); continue; }
    if (inArr) { arr.push(t); continue; }
    switch (t) {
      case 'Tf': { const name = stack[stack.length - 2]; font = name ? fonts[name.slice(1)] ?? null : null; break; }
      case 'Tj': case "'": case '"': { if (t !== 'Tj') nl(); const s = stack[stack.length - 1]; if (s && (s[0] === '(' || s[0] === '<')) out += decode(strBytes(s), font); break; }
      case 'TJ': for (const a of arr) { if (a[0] === '(' || a[0] === '<') out += decode(strBytes(a), font); else if (+a < -200 && !out.endsWith(' ')) out += ' '; } break;
      case 'Td': case 'TD': { const ty = +stack[stack.length - 1]; if (ty) nl(); break; }
      case 'T*': nl(); break;
      case 'Tm': { const y = +stack[stack.length - 1]; if (lastY != null && Math.abs(y - lastY) > 1) nl(); lastY = y; break; }
      case 'ET': break;
    }
    if (/^[A-Za-z'"*]+$/.test(t)) stack.length = 0; else stack.push(t);
  }
  return out;
}

export async function pdfText(buf: Uint8Array): Promise<string> {
  const objs = await readObjects(latin1(buf));
  const cmaps: Record<number, CMap | null> = {};
  const fontMap = (num: number | null, dict: string): CMap | null => {
    const key = num ?? -1; if (num != null && key in cmaps) return cmaps[key];
    const tu = ref(dict, 'ToUnicode'); const cm = tu != null && objs[tu] && objs[tu].stream ? parseCMap(objs[tu].stream) : null;
    if (num != null) cmaps[key] = cm; return cm;
  };
  // Pages in reading order, from the page tree.
  const pages: number[] = [];
  const walk = (n: number, depth = 0) => { const o = objs[n]; if (!o || depth > 50) return; if (/\/Type\s*\/Pages\b/.test(o.dict)) { const k = o.dict.match(/\/Kids\s*\[([^\]]*)\]/); if (k) refs(k[1]).forEach((c) => walk(c, depth + 1)); } else if (/\/Type\s*\/Page\b/.test(o.dict)) pages.push(n); };
  const cat = Object.values(objs).find((o) => /\/Type\s*\/Catalog/.test(o.dict)); const root = cat && ref(cat.dict, 'Pages');
  if (root != null) walk(root);
  if (!pages.length) Object.keys(objs).forEach((k) => { if (/\/Type\s*\/Page\b/.test(objs[+k].dict)) pages.push(+k); });
  const texts: string[] = [];
  for (const p of pages) {
    const d = objs[p].dict;
    const res = sub(objs, d, 'Resources'); const fontsDict = sub(objs, res, 'Font');
    const fonts: Record<string, CMap | null> = {};
    for (const m of fontsDict.matchAll(/\/([^\s/<>\[\]]+)\s+(\d+)\s+\d+\s+R/g)) fonts[m[1]] = objs[+m[2]] ? fontMap(+m[2], objs[+m[2]].dict) : null;
    const cm = d.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/);
    const parts = cm ? refs(cm[1]) : [];
    texts.push(pageText(parts.map((r) => (objs[r] && objs[r].stream) || '').join('\n'), fonts));
  }
  return texts.join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
