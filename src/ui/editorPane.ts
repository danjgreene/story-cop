// The Editor: the conversation with the story editor and the message box.
// (Open-question options and Roll the dice moved to the Questions stage on Dec 8, 2026.)
import type { Story } from '../story/types';
import { saveDB } from '../story/db';
import { send, applyChange, dismissChange, revisePages, makePlan } from '../ai/tasks';
import { pending } from '../story/revision';

// Under the Editor's take on a pages note: go ahead with it (Dec 8, 2026).
function takeAction(st: Story, m) {
  if (m.take !== 'pages' || m !== [...st.chat].reverse().find((x) => x.who === 'editor') || !st.pages[m.m]) return null;
  return h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: () => { UI.mtab = 'story'; UI.pageM = m.m; go('pages'); revisePages(m.m, 'Do what we discussed.'); } }, 'Make these changes'), h('span', { class: 'small muted' }, 'or keep talking'));
}

// The changes the Editor proposes for the script, numbered, each with a box to
// tick or untick, then "Make these changes" (Dec 8, 2026).
// A plan starts as a draft (Dec 9, 2026): numbered, no checkboxes, with the
// Editor's questions under it. Once the writer has answered and the Editor marks it
// ready, or the writer presses "Use this plan", it becomes the checklist. Only the
// newest plan is live; earlier ones say they were replaced.
function questionsCard(m) {
  if (!m.questions || !m.questions.length || m.planReady || m.planDone) return null;
  return h('div', { class: 'planq' },
    h('div', { class: 'label', style: 'color:#7FB2E5' }, m.questions.length === 1 ? 'A question for you' : 'Questions for you'),
    h('ol', null, m.questions.map((q) => h('li', null, q))),
    h('div', { class: 'small muted' }, 'Answer in the message box below, in your own words. Numbering your answers helps.'));
}
function planCard(st: Story, m) {
  if (!m.plan || !m.plan.length) return questionsCard(m);
  const on = m.plan.filter((x) => x.on).length;
  const latest = m === [...st.chat].reverse().find((x) => x.plan);
  const waiting = pending(st).length > 0;
  const live = latest && !m.planDone && st.script != null;
  if (live && !m.planReady) return h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
    h('div', { class: 'plan draft' },
      h('div', { class: 'label', style: 'color:#E8A33D' }, 'Proposed plan · draft'),
      h('ol', null, m.plan.map((x, i) => h('li', null, h('span', { class: 'planitem' }, h('span', null, h('b', null, (i + 1) + '. ' + x.title), x.detail ? h('span', { class: 'small plandetail' }, x.detail) : null,
        x.scenes.length ? h('span', { class: 'small muted' }, (x.scenes.length === 1 ? 'Scene ' : 'Scenes ') + x.scenes.join(', ')) : null))))),
      h('div', { class: 'row', style: 'gap:8px' },
        h('button', { type: 'button', class: 'btn', disabled: !!UI.busy, title: 'Turn this draft into the checklist now', onclick: () => { m.planReady = true; saveDB(); keepPlace(); } }, 'Use this plan'),
        h('span', { class: 'small muted' }, m.questions && m.questions.length ? 'Or answer the questions below and I’ll settle the plan.' : 'Or tell me what to change, and I’ll revise it.'))),
    questionsCard(m));
  const open = live;
  return h('div', { class: 'plan' + (latest || m.planDone ? '' : ' old') },
    h('div', { class: 'label', style: 'color:#E8A33D' }, m.planDone ? 'The plan · sent to the script' : latest ? 'The plan · ready' : 'Earlier plan · replaced by a later one'),
    h('ol', null, m.plan.map((x, i) => h('li', { class: x.on ? '' : 'off' },
      h('label', { class: 'planitem' },
        open ? h('input', { type: 'checkbox', checked: x.on, 'aria-label': 'Include change ' + (i + 1), onchange: (e) => { x.on = e.target.checked; saveDB(); keepPlace(); } }) : null,
        h('span', null, h('b', null, (i + 1) + '. ' + x.title), x.detail ? h('span', { class: 'small plandetail' }, x.detail) : null,
          x.scenes.length ? h('span', { class: 'small muted' }, (x.scenes.length === 1 ? 'Scene ' : 'Scenes ') + x.scenes.join(', ')) : null))))),
    open ? h('div', { class: 'row', style: 'gap:8px' },
      h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy || !on || waiting, title: waiting ? 'Accept or reject the changes waiting in the script first' : 'Each scene is revised; the changes come back in the script for you to accept or reject', onclick: () => makePlan(m) }, on === m.plan.length ? 'Make these changes' : 'Make the ' + on + ' checked ' + (on === 1 ? 'change' : 'changes')),
      h('span', { class: 'small muted' }, 'Untick any you don’t want, or tell me what to change in the plan.')) : null);
}
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';
import { micBtn, status, focusComposer, grow } from './common';
import { STEPS, go } from './centerPane';
import { affectChips, showKeys } from './changes';
import { attachBtn, attachChips, dropAttrs } from './attach';
import { ED_SIZES, setEditor, setEdWidth, startDrag } from './layout';

// When something was said: the time today, else the date and time (Dec 9, 2026).
function when(at?: number) {
  if (!at) return '';
  const d = new Date(at), t = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + t;
}
// Redraw without jumping the conversation to the bottom.
const keepPlace = () => { UI.stick = false; render(); UI.stick = undefined; };


const STAGE_NAME: Record<string, string> = Object.fromEntries(STEPS);

export function editorPane(st: Story) {
  // "This stage" shows messages sent from the stage you're on (plus older, untagged
  // ones); "Everything" shows the whole conversation with stage labels. (Dec 8, 2026)
  const all = !!UI.edAll;
  const shown = st.chat.filter((m) => all || !m.stage || m.stage === UI.zoom);
  const hidden = st.chat.length - shown.length;
  const where = (m) => all && m.stage && STAGE_NAME[m.stage] ? ' · ' + STAGE_NAME[m.stage] : '';
  const msgs = shown.map((m) => {
    if (m.who === 'you' && m.files && m.files.length) return h('div', { style: 'display:flex;flex-direction:column;align-items:flex-end;gap:4px' }, where(m) ? h('div', { class: 'label' }, 'You' + where(m)) : null, h('div', { class: 'you' }, m.text), h('div', { class: 'row', style: 'gap:6px;justify-content:flex-end' }, m.files.map((f) => h('span', { class: 'attchip', title: f.text.slice(0, 300) }, 'Attached: ' + f.name))));
    if (m.who === 'you') return where(m) ? h('div', { style: 'display:flex;flex-direction:column;align-items:flex-end;gap:4px' }, h('div', { class: 'label' }, 'You' + where(m)), h('div', { class: 'you' }, m.text)) : h('div', { class: 'you' }, m.text);
    if (m.who === 'system') return h('div', { class: 'chg' + (m.by === 'ai' ? ' ai' : '') }, h('div', { class: 'label', style: 'color:' + (m.by === 'ai' ? '#6FC7B8' : '#E8A33D') }, m.by === 'ai' ? 'Story changed · rolled by AI, kept by you' : 'Story changed'), h('div', null, m.text));
    return h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('div', { class: 'label' }, 'Editor' + where(m)), h('div', { class: 'ed' }, m.text),
      takeAction(st, m), planCard(st, m),
      m.affects ? (() => { const chips = affectChips(m.affects); // replies point at what they're about (Dec 8, 2026)
        return chips.length ? h('div', { class: 'row', style: 'gap:6px' }, chips.map((c) => h('button', { type: 'button', class: 'chip goto', title: m.affects, onclick: () => showKeys(c.stage, c.keys, go) }, c.label + ' ›'))) : h('div', { class: 'small muted' }, m.affects); })() : null,
      (m.changes || []).map((c) => h('div', { class: 'chg' },
        h('div', { class: 'label', style: 'color:#E8A33D' }, c.kind === 'kill' ? 'Kill this idea?' : c.kind === 'open' ? 'New open question?' : c.kind === 'resolve' ? 'Answers an open question. Lock it?' : 'Lock this?'),
        h('div', null, c.text),
        c.state === 'pending' ? h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn amber', onclick: () => applyChange(c) }, c.kind === 'kill' ? 'Kill it' : c.kind === 'open' ? 'Add question' : 'Lock it'), h('button', { type: 'button', class: 'btn', onclick: () => dismissChange(c) }, 'Not yet')) : h('div', { class: 'small muted' }, c.state === 'accepted' ? 'Done' : 'Dismissed'))));
  });
  // The conversation as exchanges (Dec 9, 2026): each message of yours starts one,
  // with the replies and what came of it. The latest is open; older ones fold to
  // a line saying when, what was asked, and the outcome.
  const groups: number[][] = [];
  shown.forEach((m, i) => { if (m.who === 'you' || !groups.length) groups.push([]); groups[groups.length - 1].push(i); });
  const latestPlan = [...st.chat].reverse().find((x) => x.plan);
  UI.openThreads = UI.openThreads || {};
  const tkey = (g: number[]) => st.id + ':' + st.chat.indexOf(shown[g[0]]);
  // Once the script exists, the old "Getting started" note starts folded: it
  // describes where the story was then, not now (Dec 9, 2026).
  const isOpen = (g: number[], gi: number) => { const v = UI.openThreads[tkey(g)]; return v == null ? gi === groups.length - 1 && !(st.script != null && shown[g[0]].who !== 'you') : v; };
  const threads = groups.map((g, gi) => {
    const ms = g.map((i) => shown[i]); const head = ms[0].who === 'you' ? ms[0] : null;
    const open = isOpen(g, gi);
    const plan = ms.find((m) => m.plan);
    const locks = ms.flatMap((m) => m.changes || []);
    const asks = gi === groups.length - 1 && ms.some((m) => m.questions && m.questions.length && !m.planReady && !m.planDone);
    const needs = asks || locks.some((c) => c.state === 'pending') || (plan && plan === latestPlan && !plan.planDone && st.script != null);
    const meta = [
      when(head ? head.at : ms[0].at),
      all && head && head.stage && STAGE_NAME[head.stage] ? STAGE_NAME[head.stage] : '',
      head && head.files && head.files.length ? '📎 ' + head.files.map((f) => f.name).join(', ') : '',
      plan ? (plan.planResult ? 'Plan made · ' + plan.planResult.accepted + ' of ' + plan.planResult.of + ' changes accepted' : plan.planDone ? 'Plan sent to the script' : plan !== latestPlan ? 'Plan replaced' : (plan.planReady ? 'Plan ready · ' : 'Draft plan · ') + plan.plan.length + (plan.plan.length === 1 ? ' change' : ' changes')) : '',
      asks ? 'Questions for you' : '',
      locks.filter((c) => c.state === 'accepted').length ? locks.filter((c) => c.state === 'accepted').length + ' locked' : '',
      ms.some((m) => m.who === 'system') ? 'Story changed' : '',
    ].filter(Boolean);
    const toggle = () => { UI.openThreads[tkey(g)] = !open; keepPlace(); };
    return h('div', { class: 'thread' + (open ? ' open' : '') },
      h('button', { type: 'button', class: 'thead', 'aria-expanded': open ? 'true' : 'false', onclick: toggle },
        h('span', { class: 'tcaret', 'aria-hidden': 'true' }, open ? '▾' : '▸'),
        h('span', { class: 'tmain' }, h('span', { class: 'ttitle' }, head ? head.text : 'Getting started'),
          h('span', { class: 'tmeta' }, needs ? h('span', { class: 'tneeds' }, 'Needs you') : null, meta.join(' · ')))),
      open ? h('div', { class: 'tbody' }, g.map((i) => msgs[i])) : null);
  });
  const setAll = (v: boolean) => { groups.forEach((g) => { UI.openThreads[tkey(g)] = v; }); keepPlace(); };
  const guide = st.seenGuide ? null : h('div', { class: 'guide' },
    h('div', { class: 'label', style: 'color:#7FB2E5' }, 'How this works'),
    h('ol', null,
      h('li', null, h('b', null, 'Follow the stages in order: '), 'Spine → Movements → Beats → Questions → Scenes → Pages. The first three are already drafted. Read each one and press its "Yes, on to…" button when it feels right.'),
      h('li', null, h('b', null, 'Talk to me in the Editor box, any time. '), 'Pitch an idea, ask a question, or give a note. When you make a decision, I\'ll offer a "Lock this?" card. Nothing changes until you accept it.'),
      h('li', null, h('b', null, 'Don\'t know? Roll the dice '), 'and I\'ll decide for you. You can spin again, or say "I like it, but…". Undo steps back from anything.')),
    h('div', null, h('button', { type: 'button', class: 'btn', onclick: () => { st.seenGuide = true; saveDB(); render(); } }, 'Got it')));
  const CHIPS = { spine: ['Sharpen the hero\'s flaw', 'What is the theme really arguing?', 'Make the ending hurt more'], movements: ['Where does it sag?', 'Is the midpoint big enough?'], beats: ['Which beat feels unearned?', 'Where\'s the weakest cause-and-effect link?'], questions: ['Which question matters most?', 'Talk me through the clause idea'], scenes: ['Which scene could we cut?', 'Is the opening scene strong enough?'], pages: ['Punch up the dialogue', 'Is this too on-the-nose?'], script: ['Where does the script drag?', 'Is every character’s voice distinct?'] };
  // With the script written, the suggestions are about the script on every stage
  // but Questions, and a reference stage says where changes happen (Dec 9, 2026).
  const ref = st.script != null && UI.zoom !== 'script' && UI.zoom !== 'questions';
  const chips = (CHIPS[ref ? 'script' : UI.zoom] || []).map((c) => h('button', { type: 'button', class: 'chip', onclick: () => focusComposer(c) }, c));
  // Docked on the right on wide screens; slides in at medium width; a full tab on a phone.
  return h('section', { class: 'editor', 'aria-label': 'Story editor', style: '--edw:' + ((UI.edW || 0.32) * 100).toFixed(1) + 'vw' },
    h('div', { class: 'edgrip', title: 'Drag to resize', 'aria-hidden': 'true', onpointerdown: startDrag }),
    h('div', { class: 'edhead' }, h('span', { style: 'font-weight:700' }, 'Editor'),
      h('div', { class: 'seg edsize', role: 'group', 'aria-label': 'Editor width' }, ED_SIZES.map(([l, w, name]) => h('button', { type: 'button', class: Math.abs((UI.edW || 0.32) - w) < 0.03 ? 'on' : '', title: name, 'aria-label': name, onclick: () => setEdWidth(w) }, l))),
      h('div', { class: 'seg edseg', role: 'group', 'aria-label': 'Show messages from' },
        h('button', { type: 'button', class: all ? '' : 'on', 'aria-pressed': all ? 'false' : 'true', onclick: () => { UI.edAll = false; render(); } }, 'This stage'),
        h('button', { type: 'button', class: all ? 'on' : '', 'aria-pressed': all ? 'true' : 'false', onclick: () => { UI.edAll = true; render(); } }, 'Everything')),
      h('button', { type: 'button', class: 'link grey edclose', 'aria-label': 'Hide the Editor', title: 'Hide the Editor', onclick: () => setEditor(false) }, '×')),
    h('div', { class: 'elog' },
      hidden ? h('button', { type: 'button', class: 'link grey small', onclick: () => { UI.edAll = true; render(); } }, hidden + (hidden === 1 ? ' message' : ' messages') + ' from other stages · Show everything') : null,
      !shown.length ? h('div', { class: 'small muted' }, 'Nothing here yet about ' + (STAGE_NAME[UI.zoom] || 'this stage') + '. Ask, pitch, or give a note below.') : null,
      groups.length > 2 ? h('div', { class: 'row small muted', style: 'gap:10px' }, groups.length + ' exchanges', h('button', { type: 'button', class: 'link grey small', onclick: () => setAll(true) }, 'Open all'), h('button', { type: 'button', class: 'link grey small', onclick: () => setAll(false) }, 'Fold all')) : null,
      threads, guide,
      ref ? h('div', { class: 'edref' }, (STAGE_NAME[UI.zoom] || 'This stage') + ' is reference now. Notes about the screenplay work best on the Script stage, where the Editor reads the pages. ', h('button', { type: 'button', class: 'link small', onclick: () => go('script') }, 'Go to the script')) : null, UI.zoom === 'questions' && (UI.activeQ || UI.roll) ? null : status()), // a question's progress shows with the question
    h('div', { class: 'ecompose', ...dropAttrs('chat') },
      h('div', { class: 'row', style: 'justify-content:space-between' },
        h('label', { for: 'composer', style: 'font-weight:600;font-size:13px' }, 'Talk to the Editor'),
        h('button', { type: 'button', class: 'qmark', 'aria-label': 'What is this box for?', 'aria-expanded': UI.showHelp ? 'true' : 'false', title: 'Pitch an idea, ask a question, or give a note. Decisions become “Lock this?” cards.', onclick: () => { UI.showHelp = !UI.showHelp; render(); } }, '?')),
      UI.showHelp ? h('div', { class: 'help' }, 'This is a conversation with your story editor. You can ', h('b', null, 'pitch an idea'), ' (“What if Donna signs instead of Gary?”), ', h('b', null, 'ask a question'), ' (“Why does the midpoint feel weak?”), or ', h('b', null, 'give a note'), ' (“Make Polly funnier”). I\'ll work it through with you. Any decision you make shows up as a “Lock this?” card, and nothing in the story changes until you accept it. Press the mic to talk instead of typing.') : null,
      chips.length ? h('div', { class: 'row', style: 'gap:6px' }, h('span', { class: 'small muted' }, 'Try:'), chips) : null,
      UI.zoom === 'script' && st.script != null ? h('div', { class: 'row', style: 'gap:6px' }, h('label', { for: 'edscope', class: 'small muted' }, 'Reading'),
        (() => { const sel = h('select', { id: 'edscope', style: 'width:auto', title: 'What the Editor reads with your message. For a critique or big changes, choose the whole script.', onchange: (e) => { UI.edScope = e.target.value; } },
          [['scene', 'The scene you’re in'], ['selection', 'The selected text'], ['all', 'The whole script']].map(([v, l]) => { const o = h('option', { value: v }, l) as HTMLOptionElement; if ((UI.edScope || 'scene') === v) o.selected = true; return o; })); return sel; })()) : null,
      attachChips('chat'),
      // A big box that grows as you type or paste (Enter sends, Shift+Enter for a
      // new line), with the mic, the paperclip and Send underneath. (Dec 9, 2026)
      h('textarea', { id: 'composer', class: 'grow composer', placeholder: 'Pitch an idea, ask a question, give a note, or attach a critique…', oninput: (e) => { UI.draft = e.target.value; grow(e.target); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } } }, UI.draft),
      h('div', { class: 'row', style: 'flex-wrap:nowrap;gap:8px' }, micBtn('composer'), attachBtn('chat'), h('span', { style: 'flex:1' }), h('span', { class: 'small muted edhint' }, 'Shift+Enter for a new line'),
        h('button', { type: 'button', class: 'btn amber', disabled: !!UI.busy, onclick: () => send() }, 'Send'))));
}
