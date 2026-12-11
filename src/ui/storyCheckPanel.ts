// Suggested story updates from the script (Dec 10, 2026), shown at the top of
// Spine, Movements and Beats once the script exists: each as a card with what
// the story says now, what it would say, why, and Accept / Reject.
import type { Story } from '../story/types';
import { saveDB } from '../story/db';
import { pendingUpdates, updateLabel, type StoryUpdate } from '../story/storyCheck';
import { checkStory, acceptUpdate, rejectUpdate, acceptStage, rejectStage } from '../ai/storyCheck';
import { UI } from './state';
import { h } from './dom';
import { render } from './refresh';

function when(at: number) {
  const d = new Date(at), now = new Date();
  return d.toDateString() === now.toDateString() ? 'today at ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function card(u: StoryUpdate) {
  const body = u.kind === 'beat-cut' ? [h('div', { class: 'sc-now' }, u.now), h('div', { class: 'small muted' }, 'No longer happens in the script.')]
    : u.kind === 'beat-add' ? [h('div', { class: 'sc-new' }, u.text)]
    : [h('div', { class: 'sc-now' }, u.now), h('div', { class: 'sc-new' }, u.text)];
  return h('div', { class: 'sc-card' },
    h('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:nowrap;gap:8px' },
      h('span', { class: 'label', style: 'color:#7FB2E5' }, updateLabel(u)),
      h('span', { class: 'row', style: 'gap:6px;flex-wrap:nowrap' },
        h('button', { type: 'button', class: 'btn sm tealfill', disabled: !!UI.busy, onclick: () => acceptUpdate(u.id) }, 'Accept'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => rejectUpdate(u.id) }, 'Reject'))),
    body, u.why ? h('div', { class: 'small muted' }, u.why) : null);
}

// The panel for one stage ('spine', 'movements' or 'beats').
export function checkPanel(st: Story, stage: string) {
  if (st.script == null) return null;
  const items = pendingUpdates(st, stage); const chk = st.storyCheck;
  const checking = UI.checking === st.id;
  const conflicts = stage === 'spine' && chk && chk.conflicts && chk.conflicts.length ? chk.conflicts : null;
  const checkBtn = (label: string, amber = false) => h('button', { type: 'button', class: 'btn' + (amber ? ' amber' : ''), disabled: !!UI.checking, onclick: () => checkStory() }, label);
  let status;
  if (checking) status = h('div', { class: 'row sc-status' }, h('span', { class: 'small' }, 'Checking the story against the script… You can keep working; the suggestions will appear here.'));
  else if (st.scriptChanged) status = h('div', { class: 'row sc-status' }, h('span', { class: 'small' }, 'The script has changed since the story was last checked against it.'), checkBtn('Check the story against the script', true));
  else if (!chk) status = h('div', { class: 'row sc-status' }, h('span', { class: 'small muted' }, 'See whether this still matches the script. Claude suggests updates; nothing changes unless you accept it.'), checkBtn('Check the story against the script'));
  else status = h('div', { class: 'row sc-status' }, h('span', { class: 'small muted' }, 'Checked against the script ' + when(chk.at) + '.'), h('button', { type: 'button', class: 'link grey small', disabled: !!UI.checking, onclick: () => checkStory() }, 'Check again'));
  return h('section', { class: 'sc-panel', 'aria-label': 'Updates from the script' },
    status,
    UI.checkMsg && !checking && !st.scriptChanged ? h('div', { class: 'small', style: 'color:#9CC3EA' }, UI.checkMsg) : null,
    conflicts ? h('div', { class: 'sc-conflicts' }, h('div', { class: 'label', style: 'color:#E8A33D' }, 'The script clashes with your canon'),
      h('ul', null, conflicts.map((c) => h('li', null, c))),
      h('div', { class: 'small muted' }, 'Your locked decisions aren’t changed for you. Fix the script with the Editor, or change the decision in Canon.'),
      h('button', { type: 'button', class: 'link grey small', onclick: () => { chk.conflicts = []; saveDB(); render(); } }, 'Dismiss')) : null,
    items.length ? h('div', { class: 'sc-list' },
      h('div', { class: 'row', style: 'justify-content:space-between' },
        h('b', null, items.length + (items.length === 1 ? ' suggested update' : ' suggested updates') + ' from the script'),
        items.length > 1 ? h('span', { class: 'row', style: 'gap:6px' },
          h('button', { type: 'button', class: 'btn sm tealfill', disabled: !!UI.busy, onclick: () => acceptStage(stage) }, 'Accept all ' + items.length),
          h('button', { type: 'button', class: 'btn sm', onclick: () => rejectStage(stage) }, 'Reject all')) : null),
      items.map(card)) : null);
}
