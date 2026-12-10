// Everything the writer can ask the story editor to do. Each task builds its
// prompt (from prompts.ts), runs it, and applies the answer to the story.
import { lastAuthor } from '../story/titlePage';
import { DB, saveDB, cur } from '../story/db';
import { makeStory, mutate } from '../story/store';
import { normFrame, frameText, MODELS, STATLBL } from '../story/frame';
import { uid } from '../util/id';
import { UI } from '../ui/state';
import { render } from '../ui/refresh';
import { PROG } from '../ui/progress';
import { speech } from '../platform/speech';
import { scope } from '../ui/scriptEditor';
import { showEditor } from '../ui/common';
import { attached, clearAttached, noteWithFiles } from '../ui/attach';
import { makeRevision, pending } from '../story/revision';
import { sceneRanges } from '../script/parse';
import { ask, run } from './client';
import { SCRIPT_PLAN, sceneIndex, PLAN_EDITS, planEditsPrompt, TAKE_FIRST, SCH, kickPrompt, kickAnswers, buildPrompt, chatPrompt, optionsPrompt, rollPrompt, zoomOutPrompt, scenesPrompt, pagesPrompt, importPrompt, structurePrompt, pagesContext, revisePrompt, scriptContext, scriptRevisePrompt, SCRIPT_EDITS } from './prompts';

// A new pitch or import closes the open story first (so it isn't sent to Claude
// with the new one). If the job fails or is stopped, this reopens it.
const reopen = (prev: string | null) => () => { if (!DB.current && prev && DB.stories[prev]) { DB.current = prev; saveDB(); } };

export function startKick() {
  const title = UI.pTitle.trim(), idea = UI.pIdea.trim(); if (!idea && !title) return;
  const prev = DB.current;
  DB.current = null; saveDB();
  run('Reading your pitch…', async () => {
    const j = await ask(kickPrompt(title, idea), SCH.kick, 'default');
    UI.kFrame = normFrame(j.frame);
    UI.kick = { title, idea, author: (UI.pAuthor ?? lastAuthor()).trim(), read: j.read || '', questions: (j.questions || []).slice(0, 4) }; UI.kAns = {}; UI.kOther = {}; UI.view = 'kick';
  }, PROG.kick, reopen(prev));
}
export function buildFromKick() {
  const k = UI.kick;
  const answers = kickAnswers(k.questions, UI.kAns, UI.kOther);
  run('Building the spine, movements and beats…', async () => {
    const j = await ask(buildPrompt(k, answers, frameText(UI.kFrame || normFrame({}))), SCH.story, 'complex');
    const intro = 'Your first pass is drafted: spine, movements and beats, plus the questions the story still needs answered.\n\nStart with step 1, the Spine, in the middle. Read it, and when it feels right press "Yes, on to Movements". If something is off, tell me here.' + (j.proposed ? '\n\nOne connection I\'d suggest (not locked yet): ' + j.proposed : '');
    const nst = makeStory(j, k.title, intro); nst.frame = normFrame(UI.kFrame || {}, nst); nst.runtime = nst.frame.runtime; if (k.author) nst.author = k.author; saveDB(); UI.view = 'cop'; UI.zoom = 'spine'; UI.tab = 'open'; UI.opts = {}; UI.activeQ = null;
  }, PROG.build);
}
// opts.take: the note came from a revise box's "What do you think?" button
// (Dec 8, 2026): the editor gives its take and nothing changes.
export type Take = { take?: 'script' | 'pages'; kind?: 'selection' | 'scene' | 'all'; m?: number };
export function send(opts: Take = {}) {
  const files = attached('chat'); const st = cur();
  const text = UI.draft.trim() || (files.length ? 'Here is ' + (files.length === 1 ? 'a file' : 'some files') + ' to look at: ' + files.map((f) => f.name).join(', ') + '.' : '');
  if (!text || !st || UI.busy) return;
  if (speech.dict && speech.state === 'listening') speech.dict.stop().catch(() => {});
  const stage = UI.zoom; // replies are tagged with the stage the message was sent from
  const tk = opts.take ? { take: opts.take, kind: opts.kind, m: opts.m } : {};
  st.chat.push({ who: 'you', at: Date.now(), text, stage, ...(files.length ? { files } : {}), ...tk }); clearAttached('chat'); UI.draft = ''; speech.base = ''; saveDB();
  run('Thinking…', async () => {
    // On the Pages step, the editor reads the movement that's open (Dec 8, 2026).
    let pg = UI.zoom === 'pages' && st.pages[UI.pageM] && st.movements[UI.pageM - 1] ? pagesContext(UI.pageM, st.movements[UI.pageM - 1], st.pages[UI.pageM]) : '';
    // In the script, the editor reads the scene you're in and any selection (Dec 8, 2026).
    // What it reads is the writer's choice above the message box: the scene, the
    // selection or the whole script. There, it can also propose a plan of changes.
    const kind = opts.kind || (stage === 'script' ? UI.edScope || 'scene' : 'scene');
    const want = kind === 'selection' || kind === 'all' ? kind : 'scene';
    const sc = stage === 'script' && st.script != null ? (scope(want) || scope('scene')) : null;
    const scr = !!sc;
    if (sc) pg = scriptContext(sc.where, st.script.slice(sc.from, sc.to), sc.selection) + SCRIPT_PLAN(sceneIndex(sceneRanges(st.script)));
    const j = await ask(chatPrompt() + pg + (opts.take ? TAKE_FIRST : ''), scr ? SCH.chat.replace(/\}$/, ',"plan":[{"title":"","detail":"","scenes":[1]}],"questions":[""],"ready":false}') : SCH.chat, scr ? 'complex' : 'default');
    const plan = scr ? (Array.isArray(j.plan) ? j.plan : []).filter((x) => x && x.title).map((x) => ({ title: String(x.title), detail: String(x.detail || ''), scenes: (Array.isArray(x.scenes) ? x.scenes : []).map(Number).filter((n) => n > 0), on: true })) : [];
    // A plan is a draft until nothing is left to settle (Dec 9, 2026).
    const questions = scr ? (Array.isArray(j.questions) ? j.questions : []).map((q) => String(q || '').trim()).filter(Boolean) : [];
    const draft = plan.length ? { plan, ...(questions.length ? { questions } : {}), ...(j.ready === true && !questions.length ? { planReady: true } : {}) } : (questions.length ? { questions } : {});
    st.chat.push({ who: 'editor', at: Date.now(), stage, ...tk, text: (j.reply || '') + (j.cutOff ? '\n\n(My answer ran long and was cut off here. Say “go on” and I’ll continue' + (scr ? ', or ask for just the plan' : '') + '.)' : ''), affects: j.affects || '', changes: (j.changes || []).filter((c) => c && c.text).map((c) => ({ ...c, cid: uid(), state: 'pending' })), ...draft }); saveDB();
  });
}
export function applyChange(c) {
  mutate((c.kind === 'kill' ? 'Killed: ' : c.kind === 'open' ? 'New question: ' : 'Locked: ') + c.text, (st) => {
    const live = st.chat.flatMap((m) => m.changes || []).find((x) => x.cid === c.cid); if (live) live.state = 'accepted';
    if (c.kind === 'open') st.open.push({ id: uid(), q: c.text, job: '', affects: '' });
    else if (c.kind === 'kill') st.dead.push(c.text);
    else { st.locked.push({ id: uid(), text: c.text, by: 'you' }); if (c.resolves) st.open = st.open.filter((o) => o.id !== c.resolves); }
    if (c.kind !== 'open') st.stale = true;
  });
}
export function dismissChange(c) { const st = cur(); const live = st.chat.flatMap((m) => m.changes || []).find((x) => x.cid === c.cid); if (live) live.state = 'dismissed'; saveDB(); render(); }
export function selectQ(id: string) {
  UI.activeQ = id; UI.showPick = false; UI.other = ''; UI.roll = null; const o = cur().open.find((x) => x.id === id); if (!o) return;
  if (UI.opts[id]) return render();
  run('Working the problem…', async () => {
    UI.opts[id] = await ask(optionsPrompt(o), SCH.opts, 'complex');
  });
}
export const shortQ = (q: string) => q.replace(/\?$/, '');
export function resolveQ(id: string, text: string, by: string) {
  mutate((by === 'ai' ? 'Rolled: ' : 'Resolved: ') + text, (st) => {
    const o = st.open.find((x) => x.id === id); if (!o) return;
    st.open = st.open.filter((x) => x.id !== id); st.locked.push({ id: uid(), text: shortQ(o.q) + ': ' + text, by }); st.stale = true;
    st.chat.push({ who: 'system', by, text });
  });
  const st = cur(); UI.activeQ = null; UI.other = ''; UI.showPick = false; delete UI.opts[id]; render();
}
export function startRoll(ids: string[]) { if (!ids.length) return; UI.roll = { ids, spins: [] }; UI.activeQ = ids.length === 1 ? ids[0] : null; UI.butOpen = false; spin(''); }
export function spin(note: string) {
  const st = cur(); const R = UI.roll; const qs = st.open.filter((o) => R.ids.includes(o.id));
  const prev = R.spins;
  run('Rolling the dice…', async () => {
    const j = await ask(rollPrompt(qs, prev, note), SCH.roll, 'complex');
    R.spins.push({ fills: (j.fills || []).filter((f) => R.ids.includes(f.id)), connection: j.connection || '', note });
  });
}
export function keepRoll() {
  const R = UI.roll; const s = R.spins[R.spins.length - 1]; if (!s) return;
  mutate('Rolled ' + s.fills.length + ' answer(s)', (st) => {
    s.fills.forEach((f) => { const o = st.open.find((x) => x.id === f.id); if (!o) return; st.open = st.open.filter((x) => x.id !== f.id); st.locked.push({ id: uid(), text: shortQ(o.q) + ': ' + f.text, by: 'ai' }); st.chat.push({ who: 'system', by: 'ai', text: f.text }); });
    st.stale = true;
  });
  UI.roll = null; UI.activeQ = null; render();
}
export function zoomOut() {
  run('Zooming out: rebuilding the story with every decision…', async () => {
    const j = await ask(zoomOutPrompt(), SCH.refresh, 'complex');
    mutate('Zoomed out', (st) => {
      ['logline', 'tone', 'spine', 'movements', 'ledger'].forEach((k) => { if (j[k] && (!Array.isArray(j[k]) || j[k].length)) st[k] = j[k]; });
      if (j.runtime) st.runtime = Number(j.runtime) || st.runtime; st.stale = false; if (st.scenes.length) st.scenesStale = true;
      st.chat.push({ who: 'editor', text: 'Zoomed out. What changed:\n' + (j.changed || []).map((c) => '• ' + c).join('\n') });
      st.reviewed = {}; if (st.structCheck) st.structCheck.stale = true;
    });
  }, PROG.zoom);
}
export function buildScenes() {
  const st = cur(); const n = Math.round(st.runtime / 1.8);
  run('Breaking the beats into scenes…', async () => {
    const j = await ask(scenesPrompt(n, st.runtime), SCH.scenes, 'complex');
    mutate('Built scene list', (s2) => { s2.scenes = j.scenes || []; s2.scenesStale = false; if (s2.reviewed) s2.reviewed.scenes = false; });
  }, { re: /"slug"/g, total: n, unit: 'Scene', est: 90 });
}
export function writePages(m: number) {
  const st = cur(); const mv = st.movements[m - 1]; if (!mv) return;
  const sc = st.scenes.filter((s) => Number(s.m) === m);
  run(`Writing pages for "${mv.title}"…`, async () => {
    let t = await ask(pagesPrompt(m, mv, sc), '', 'complex', true);
    t = t.replace(/^```[a-z]*\n?/i, '').replace(/```\s*$/, '');
    mutate('Wrote pages: ' + mv.title, (s2) => { s2.pages[m] = t; });
  }, { re: /(^|\n)\s*(INT\.|EXT\.|INT\/EXT)/g, total: sc.length || mv.beats.length || 6, unit: 'Scene', est: 120 });
}
// Revise one movement's pages from a note (Dec 8, 2026). Undo brings the old pages back.
export function revisePages(m: number, note: string) {
  const st = cur(); const mv = st && st.movements[m - 1]; const text = st && st.pages[m]; note = (note || '').trim() || (attached('pages').length ? 'Follow the notes in the attached file.' : '');
  const full = noteWithFiles(note, 'pages');
  if (!mv || !text || !note || UI.busy) return;
  run(`Revising pages for "${mv.title}"…`, async () => {
    let t = await ask(revisePrompt(m, mv, full, text), '', 'complex', true);
    t = t.replace(/^```[a-z]*\n?/i, '').replace(/```\s*$/, '').trim();
    if (!t) throw { message: 'The revision came back empty. Your pages weren\'t changed.' };
    UI.revNote = ''; clearAttached('pages');
    mutate('Revised pages: ' + mv.title + ' (' + note.slice(0, 60) + ')', (s2) => { s2.pages[m] = t; s2.chat.push({ who: 'system', text: 'Revised the pages for movement ' + m + ', "' + mv.title + '": ' + note + '. Undo brings back the previous version.' }); });
  }, { re: /(^|\n)\s*(INT\.|EXT\.|INT\/EXT)/g, total: (text.match(/(^|\n)\s*(INT\.|EXT\.|INT\/EXT)/g) || []).length || 6, unit: 'Scene', est: 120 });
}
// Revise the script from a note (Dec 8, 2026, step 6): the selection, the scene
// you're in, or the whole script. The answer becomes tracked changes; nothing in
// the script changes until the writer accepts them.
export function reviseScript(note: string, kind: 'selection' | 'scene' | 'all') {
  const st = cur(); note = (note || '').trim() || (attached('script').length ? 'Follow the notes in the attached file.' : ''); if (!st || st.script == null || !note || UI.busy) return;
  const full = noteWithFiles(note, 'script');
  const sc = scope(kind) || { from: 0, to: st.script.length, where: 'the whole script', selection: '' };
  const script = st.script; const passage = script.slice(sc.from, sc.to);
  run('Revising ' + (kind === 'all' ? 'the script' : kind === 'selection' ? 'the selection' : 'this scene') + '…', async () => {
    const j = await ask(scriptRevisePrompt(full, sc.where, passage), SCRIPT_EDITS, 'complex');
    const now = cur(); if (!now || now.id !== st.id) return;
    if (now.script !== script) throw { message: 'The script changed while I was working, so I did not apply anything. Ask again.' };
    const r = makeRevision(script, sc.from, sc.to, note, sc.where, j);
    UI.scriptNote = ''; clearAttached('script');
    if (!r.edits.length) { now.chat.push({ who: 'editor', stage: 'script', text: (r.summary || 'No changes needed.') + (r.dropped ? ' (I suggested ' + r.dropped + ' change(s) that did not match the script, so I left them out.)' : '') }); saveDB(); return; }
    now.revision = r; UI.revOpen = true; saveDB();
  }, { re: /"find"/g, total: 6, unit: 'Change', est: 60 });
}
export function importScript() {
  let txt = UI.impText.replace(/\r/g, '').trim(); if (!txt) return;
  if (/^title:/i.test(txt)) { const k = txt.search(/\n\s*\n/); if (k > 0) txt = txt.slice(k).trim(); }
  const title = UI.impTitle.trim() || 'Imported script'; const MAX = 220000; const cut = txt.length > MAX; if (cut) txt = txt.slice(0, MAX);
  const prev = DB.current;
  DB.current = null; saveDB();
  run('Reading your script…', async () => {
    const j = await ask(importPrompt(title, txt, cut), SCH.imp, 'complex');
    // Only a screenplay (2+ scene headings) becomes pages. A treatment, outline or
    // summary feeds the spine, movements and beats, and Pages starts empty (Dec 8, 2026).
    const isScript = (txt.match(/^(?:\.(?!\.)|(?:INT|EXT|EST|INT\.?\/EXT|I\/E)[.\s]).*$/gim) || []).length >= 2;
    const st = makeStory(j, title, 'I\'ve read ' + title + '.\n\n' + (j.diagnosis || '') + '\n\nI mapped it into the steps across the top. Spine, Movements and Beats show the story as it stands now. The Questions step holds the biggest problems I see. ' + (isScript ? 'Your pages are under step 6, split by movement.' : 'This isn\'t in screenplay form, so step 6 (Pages) starts empty: write each movement there when you\'re ready.'));
    const starts = (j.movementStarts || []).map((s) => String(s || '').trim()); const idx = []; let from = 0;
    if (isScript) starts.forEach((s) => { const p = s ? txt.indexOf(s, from) : -1; idx.push(p); if (p >= 0) from = p + 1; });
    if (!isScript) { /* Pages stays empty */ } else if (idx.length === st.movements.length && idx.every((p) => p >= 0)) idx.forEach((p, k) => { st.pages[k + 1] = txt.slice(k === 0 ? 0 : p, k + 1 < idx.length ? idx[k + 1] : txt.length).trim(); });
    else st.pages[1] = txt;
    const re = /^(?:\.(?!\.)|(?:INT|EXT|EST|INT\.?\/EXT|I\/E)[.\s]).*$/gim; let mm;
    while (isScript && (mm = re.exec(txt))) { let m = 1; idx.forEach((p, k) => { if (p >= 0 && mm.index >= p) m = k + 1; }); st.scenes.push({ n: st.scenes.length + 1, m, slug: mm[0].replace(/^\./, '').trim().toUpperCase(), does: '' }); }
    st.frame = normFrame(j.frame, st); st.runtime = st.frame.runtime; st.imported = true; st.reviewed = {}; const by = (UI.impAuthor ?? lastAuthor()).trim(); if (by) st.author = by; UI.impAuthor = null; saveDB(); UI.view = 'cop'; UI.zoom = 'questions'; UI.opts = {}; UI.activeQ = null; UI.impText = ''; UI.impTitle = '';
  }, PROG.imp, reopen(prev));
}
export function checkStructure(model: string) {
  const M = MODELS[model]; if (!M || !M.beats.length) return;
  run('Checking the beats against ' + M.label + '…', async () => {
    const j = await ask(structurePrompt(M), SCH.struct, 'complex');
    mutate('Structure check: ' + M.label, (st) => { st.structCheck = { model, summary: j.summary || '', stale: false, items: (j.items || []).map((i) => ({ beat: i.beat || '', n: Number(i.n) || null, status: STATLBL[i.status] ? i.status : 'weak', note: i.note || '' })) }; });
  }, { steps: [['Reading the beats', ''], ['Mapping them to ' + M.label, '"items"'], ['Summing up', '"summary"']], est: 40 });
}

// "What do you think?" under a revise box (Dec 8, 2026): the note and its files
// go to the Editor as a question. Nothing in the story changes.
export function askTake(from: 'script' | 'pages', kind?: 'selection' | 'scene' | 'all') {
  const note = ((from === 'script' ? UI.scriptNote : UI.revNote) || '').trim();
  if ((!note && !attached(from).length) || UI.busy) return;
  UI.files = UI.files || {}; UI.files.chat = [...attached('chat'), ...attached(from)]; clearAttached(from);
  UI.draft = note || 'What do you think of this?';
  if (from === 'script') UI.scriptNote = ''; else UI.revNote = '';
  showEditor();
  send({ take: from, kind, m: from === 'pages' ? UI.pageM : undefined });
}

// "Make these changes" under the Editor's plan (Dec 8, 2026): every scene the
// checked items touch is revised in full, a few at a time, and the results come
// back together as tracked changes to accept or reject. Nothing changes until then.
export function makePlan(msg: any) {
  const st = cur(); if (!st || st.script == null || UI.busy || !msg || !msg.plan) return;
  if (pending(st).length) { UI.err = 'Accept or reject the changes waiting in the script first.'; render(); return; }
  const items = msg.plan.map((x, i) => ({ ...x, k: i + 1 })).filter((x) => x.on);
  if (!items.length) return;
  const script = st.script; const scenes = sceneRanges(script);
  const planText = msg.plan.map((x, i) => (i + 1) + '. ' + x.title + (x.detail ? ': ' + x.detail : '') + (x.on ? '' : ' [the writer left this one out]')).join('\n');
  // Which items each scene needs. An item that names no scene applies to all of them.
  const jobs = scenes.map((s) => ({ s, todo: items.filter((x) => !x.scenes.length || x.scenes.includes(s.n)) })).filter((j) => j.todo.length);
  if (!scenes.length) jobs.push({ s: { n: 0, heading: 'the whole script', page: 1, from: 0, to: script.length }, todo: items });
  const note = items.map((x) => x.k + '. ' + x.title).join('; ');
  let done = 0;
  run('Revising ' + jobs.length + (jobs.length === 1 ? ' scene…' : ' scenes…'), async () => {
    const results: any[] = new Array(jobs.length); let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const i = next++; const { s, todo } = jobs[i];
        const where = s.n ? 'scene ' + s.n + ', ' + s.heading + ' (page ' + s.page + ')' : 'the whole script';
        const j = await ask(planEditsPrompt(planText, todo.map((x) => x.k + '. ' + x.title + (x.detail ? ': ' + x.detail : '')).join('\n'), where, script.slice(s.from, s.to)), PLAN_EDITS, 'complex');
        results[i] = makeRevision(script, s.from, s.to, note, where, j);
        done++; UI.busy = 'Revising scenes: ' + done + ' of ' + jobs.length + ' done…'; render();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const now = cur(); if (!now || now.id !== st.id) return;
    if (now.script !== script) throw { message: 'The script changed while I was working, so I did not apply anything. Press "Make these changes" again.' };
    const edits = results.flatMap((r) => r.edits).sort((a, b) => a.at - b.at);
    const dropped = results.reduce((n, r) => n + r.dropped, 0);
    const live = now.chat.find((m) => m === msg) || now.chat.filter((m) => m.plan).pop(); if (live) live.planDone = true;
    if (!edits.length) { now.chat.push({ who: 'editor', stage: 'script', text: 'I went through the scenes and found nothing to change for that plan.' + (dropped ? ' (' + dropped + ' suggested change(s) didn\u2019t match the script, so I left them out.)' : '') }); saveDB(); return; }
    now.revision = { note, where: jobs.length === 1 ? (jobs[0].s.n ? 'scene ' + jobs[0].s.n : 'the whole script') : jobs.length + ' scenes', summary: results.map((r) => r.summary).filter(Boolean).join(' '), edits, dropped,
      items: items.map((x) => ({ k: x.k, title: x.title })), scenes: jobs.map((j, i) => ({ n: j.s.n, text: results[i].summary || '' })).filter((x) => x.text) };
    UI.mtab = 'story'; UI.revOpen = true; saveDB();
  }, { minor: true, est: 30 * Math.ceil(jobs.length / 3) });
}
