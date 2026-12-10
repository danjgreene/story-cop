// The script editor (Dec 8, 2026: stage 7, docs/ux-plan.md step 5), built on
// CodeMirror 6. The text stays plain Fountain; each line is laid out like a
// screenplay (scene headings, action, character, parenthetical, dialogue,
// transitions) and page breaks are shown where the PDF puts them.
// The editor is created once per story and kept across redraws, so a redraw
// never loses your place, selection or undo steps.
import { EditorState, StateField, StateEffect, RangeSetBuilder, type Extension } from '@codemirror/state';
import { EditorView, Decoration, WidgetType, keymap, panels, type DecorationSet } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap, openSearchPanel, highlightSelectionMatches } from '@codemirror/search';
import { parseLines, pageStarts, speaker, scenesOf, pageOfLine } from '../script/parse';
import { locate, type Edit } from '../story/revision';
import { saveScriptEdit } from '../story/script';
import { cur } from '../story/db';

export const setHighlight = StateEffect.define<string | null>();

// The line being read aloud in a table read (Dec 10, 2026).
const setReading = StateEffect.define<{ from: number; to: number } | null>();
const readingField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(d, tr) {
    d = d.map(tr.changes);
    for (const e of tr.effects) if (e.is(setReading)) {
      if (!e.value) { d = Decoration.none; continue; }
      const b = new RangeSetBuilder<Decoration>(); const n = tr.state.doc.lines;
      for (let l = e.value.from; l <= Math.min(e.value.to, n - 1); l++) { const line = tr.state.doc.line(l + 1); b.add(line.from, line.from, Decoration.line({ class: 'cm-reading' })); }
      d = b.finish();
    }
    return d;
  },
  provide: (f) => EditorView.decorations.from(f),
});
let pointerFn: ((line: number) => void) | null = null;
export function onPointerLine(fn: (line: number) => void) { pointerFn = fn; }
export function showReading(from: number | null, to: number | null) {
  if (!view) return;
  if (from == null) { view.dispatch({ effects: setReading.of(null) }); return; }
  const line = view.state.doc.line(Math.min(view.state.doc.lines, from + 1));
  view.dispatch({ effects: setReading.of({ from, to: to ?? from }) });
  // Follow the reading inside the script's own scroll box only, so the page
  // around it (tools, the table read bar) stays where it is.
  const box = view.dom.closest('.paperwrap') as HTMLElement; if (!box) return;
  const v = view;
  v.requestMeasure({ read: () => { const r = box.getBoundingClientRect(); return v.documentTop + v.lineBlockAt(line.from).top - r.top - box.clientHeight / 3; }, write: (dy) => { if (Math.abs(dy) > 4) box.scrollTop += dy; } });
}

// ---- tracked changes from an AI revision (Dec 8, 2026, step 6) ----
export const setRevision = StateEffect.define<Edit[]>();
let revActions: { accept: (id: string) => void; reject: (id: string) => void } = { accept: () => {}, reject: () => {} };
export function onRevisionAction(a: typeof revActions) { revActions = a; }

class Insert extends WidgetType {
  constructor(readonly e: Edit, readonly n: number) { super(); }
  eq(o: Insert) { return o.e.id === this.e.id && o.e.replace === this.e.replace && o.n === this.n; }
  toDOM() {
    const d = document.createElement('div'); d.className = 'rv-ins'; d.id = 'rv-' + this.e.id;
    const head = document.createElement('div'); head.className = 'rv-head';
    const lab = document.createElement('span'); const pm = /^\s*(\d+)\s*[:.]\s*/.exec(this.e.why || ''); lab.textContent = 'Change ' + this.n + (pm ? ' · Plan item ' + pm[1] : '') + (this.e.why ? ' · ' + this.e.why.replace(/^\s*\d+\s*[:.]\s*/, '') : ''); head.append(lab);
    const mk = (t: string, cls: string, f: () => void, label: string) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = t; b.setAttribute('aria-label', label); b.onmousedown = (ev) => ev.preventDefault(); b.onclick = (ev) => { ev.preventDefault(); f(); }; return b; };
    head.append(mk('✓ Accept', 'rv-ok', () => revActions.accept(this.e.id), 'Accept change ' + this.n), mk('✗ Reject', 'rv-no', () => revActions.reject(this.e.id), 'Reject change ' + this.n));
    d.append(head);
    const body = document.createElement('div'); body.className = 'rv-text';
    if (!this.e.replace) { body.textContent = '(cut)'; body.classList.add('rv-cut'); }
    else {
      // Lay the new text out like the rest of the script.
      const lines = this.e.replace.split('\n');
      parseLines(this.e.replace).forEach((el, k) => {
        const div = document.createElement('div'); div.className = 'sc-' + el.t + (k && el.t !== 'dial' && el.t !== 'paren' ? ' rv-gap' : '');
        div.textContent = lines.slice(el.from, el.to + 1).join('\n'); body.append(div);
      });
    }
    d.append(body); return d;
  }
  ignoreEvent() { return true; }
}

function revDecos(doc: EditorState['doc'], edits: Edit[]): DecorationSet {
  const text = doc.toString(); const items: { from: number; to: number; d: Decoration }[] = [];
  edits.forEach((e, k) => {
    const i = locate(text, e); if (i < 0) return; const end = i + e.find.length;
    if (e.find) items.push({ from: i, to: end, d: Decoration.mark({ class: 'rv-del' }) });
    const at = doc.lineAt(end).to;
    items.push({ from: at, to: at, d: Decoration.widget({ widget: new Insert(e, k + 1), block: true, side: 1 }) });
  });
  items.sort((a, b) => a.from - b.from || a.to - b.to);
  const b = new RangeSetBuilder<Decoration>(); items.forEach((x) => b.add(x.from, x.to, x.d)); return b.finish();
}

export const revisionField = StateField.define<{ edits: Edit[]; deco: DecorationSet }>({
  create: () => ({ edits: [], deco: Decoration.none }),
  update(v, tr) {
    let edits = v.edits, changed = tr.docChanged;
    tr.effects.forEach((e) => { if (e.is(setRevision)) { edits = e.value; changed = true; } });
    return changed ? { edits, deco: revDecos(tr.state.doc, edits) } : v;
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});

class PageBreak extends WidgetType {
  constructor(readonly n: number) { super(); }
  eq(o: PageBreak) { return o.n === this.n; }
  toDOM() { const d = document.createElement('div'); d.className = 'sc-pagebreak'; d.setAttribute('aria-label', 'Page ' + this.n); d.textContent = 'Page ' + this.n; return d; }
}

interface Info { deco: DecorationSet; hl: string | null; starts: number[] }

function build(state: EditorState, hl: string | null): Info {
  const doc = state.doc; const els = parseLines(doc.toString()); const starts = pageStarts(els);
  const lineClass: Record<number, string> = {};
  let speakerOn = false;
  els.forEach((e) => {
    if (e.t === 'char') speakerOn = !!hl && speaker(e.x) === hl;
    else if (e.t !== 'dial' && e.t !== 'paren') speakerOn = false;
    for (let l = e.from; l <= e.to; l++) lineClass[l] = 'sc-' + e.t + (speakerOn && ['char', 'dial', 'paren'].includes(e.t) ? ' sc-hl' : '');
  });
  const breaks = new Map<number, number>(); starts.forEach((s, i) => { if (i > 0) breaks.set(s, i + 1); });
  const b = new RangeSetBuilder<Decoration>();
  for (let l = 0; l < doc.lines; l++) {
    const line = doc.line(l + 1);
    if (breaks.has(l)) b.add(line.from, line.from, Decoration.widget({ widget: new PageBreak(breaks.get(l)), block: true, side: -1 }));
    if (lineClass[l]) b.add(line.from, line.from, Decoration.line({ class: lineClass[l] }));
  }
  return { deco: b.finish(), hl, starts };
}

export const layoutField = StateField.define<Info>({
  create: (state) => build(state, null),
  update(v, tr) {
    let hl = v.hl; let changed = tr.docChanged;
    tr.effects.forEach((e) => { if (e.is(setHighlight)) { hl = e.value; changed = true; } });
    return changed ? build(tr.state, hl) : v;
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});

let view: EditorView | null = null;
let viewStory = '';
let timer: any = null;
let onSaved: () => void = () => {};

function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (view && cur() && cur().id === viewStory && saveScriptEdit(view.state.doc.toString())) onSaved();
}

// The Find & replace bar sits above the script's scroll box, outside the page, so
// zooming the page never pushes it (or its Close button) out of view (Dec 9, 2026).
export const findHost: HTMLElement = typeof document !== 'undefined' ? Object.assign(document.createElement('div'), { className: 'findhost' }) : (null as any);

function extensions(): Extension[] {
  return [
    history(), search({ top: true }), highlightSelectionMatches(), panels({ topContainer: findHost }),
    // Plain-language labels for the Find & replace bar (Dec 9, 2026).
    EditorState.phrases.of({ 'Find': 'Find', 'Replace': 'Replace with', 'next': 'Next', 'previous': 'Previous', 'all': 'Select all', 'match case': 'Match case', 'by word': 'Whole words', 'regexp': 'Pattern (regex)', 'replace': 'Replace', 'replace all': 'Replace all', 'close': 'Close' }),
    keymap.of([...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
    EditorView.lineWrapping, layoutField, revisionField, readingField,
    // A plain click (not a drag-selection, not a tracked-change button) tells the
    // table read where you clicked (Dec 10, 2026).
    EditorView.domEventHandlers({ mouseup: (e, v) => { if ((e.target as HTMLElement).closest('.rv-ins')) return; setTimeout(() => { if (v.state.selection.main.empty && pointerFn) pointerFn(v.state.doc.lineAt(v.state.selection.main.head).number - 1); }, 0); } }),
    EditorView.contentAttributes.of({ 'aria-label': 'Screenplay', spellcheck: 'true', autocorrect: 'off', autocapitalize: 'sentences' }),
    EditorView.updateListener.of((u) => { if (u.docChanged) { clearTimeout(timer); timer = setTimeout(flush, 1200); } if (u.focusChanged && !u.view.hasFocus) flush(); }),
  ];
}

// The editor's element for this story, created the first time and reused after.
export function scriptEditor(text: string, storyId: string, saved: () => void, edits: Edit[] = []): HTMLElement {
  onSaved = saved;
  if (!view || viewStory !== storyId) {
    if (view) { flush(); view.destroy(); }
    view = new EditorView({ state: EditorState.create({ doc: text, extensions: extensions() }) });
    viewStory = storyId;
  } else if (!timer && view.state.doc.toString() !== text) {
    // The story changed from outside the editor (Undo, History, a revision): show it.
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
  }
  const cur = view.state.field(revisionField).edits;
  if (cur.length !== edits.length || cur.some((e, i) => e.id !== edits[i].id || e.at !== edits[i].at)) view.dispatch({ effects: setRevision.of(edits) });
  return view.dom;
}

export const editorView = () => view;
export function closeEditor() { if (view) { flush(); view.destroy(); view = null; viewStory = ''; } }
export function saveNow() { flush(); }

export function jumpToLine(ln: number) {
  if (!view) return; const line = view.state.doc.line(Math.min(view.state.doc.lines, Math.max(1, ln + 1)));
  view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 40 }) });
  view.focus();
}
export function highlight(name: string | null) { if (view) view.dispatch({ effects: setHighlight.of(name) }); }
export const highlighted = () => (view ? view.state.field(layoutField).hl : null);
export function openFind() { if (view) { view.focus(); openSearchPanel(view); } }
export const currentLine = () => (view ? view.state.doc.lineAt(view.state.selection.main.head).number - 1 : 0);

// What a revision or a question is about: the selection, the scene you're in, or
// the whole script. Ranges are whole lines, as character offsets in the script.
export function scope(kind: 'selection' | 'scene' | 'all') {
  if (!view) return null; flush();
  const doc = view.state.doc; const text = doc.toString();
  const els = parseLines(text); const starts = pageStarts(els); const scenes = scenesOf(els, starts, doc.lines - 1);
  const sel = view.state.selection.main;
  if (kind === 'selection' && !sel.empty) {
    const a = doc.lineAt(sel.from), b = doc.lineAt(sel.to);
    return { from: a.from, to: b.to, where: 'the passage the writer selected (page ' + pageOfLine(starts, a.number - 1) + ')', selection: doc.sliceString(sel.from, sel.to) };
  }
  if (kind !== 'all') {
    const ln = doc.lineAt(sel.head).number - 1; const sc = scenes.filter((x) => x.line <= ln).pop();
    if (sc) return { from: doc.line(sc.line + 1).from, to: doc.line(sc.end + 1).to, where: 'scene ' + sc.n + ', ' + sc.heading + ' (page ' + sc.page + ')', selection: sel.empty ? '' : doc.sliceString(sel.from, sel.to) };
  }
  return { from: 0, to: text.length, where: 'the whole script', selection: '' };
}
export const hasSelection = () => !!view && !view.state.selection.main.empty;
export function jumpToPos(pos: number) {
  if (!view) return; const p = Math.max(0, Math.min(pos, view.state.doc.length));
  view.dispatch({ selection: { anchor: p }, effects: EditorView.scrollIntoView(p, { y: 'center' }) });
}
