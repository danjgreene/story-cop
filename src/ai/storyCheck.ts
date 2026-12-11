// Checking the story against the script (Dec 10, 2026). Runs by itself after
// the writer accepts a round of script changes, or when they press "Check the
// story against the script". It runs in the background (the rest of the app
// stays usable) and leaves suggested updates as cards on each stage.
import { DB, saveDB, cur } from '../story/db';
import { mutate } from '../story/store';
import { readCheck, applyUpdate, updateLabel, pendingUpdates, stageOfUpdate } from '../story/storyCheck';
import { onRevisionRound } from '../story/revision';
import { uid } from '../util/id';
import { UI } from '../ui/state';
import { render } from '../ui/refresh';
import { ask } from './client';
import { storyCheckPrompt, STORY_CHECK } from './prompts';

export async function checkStory(auto = false) {
  const st = cur(); if (!st || st.script == null || UI.checking) return;
  const id = st.id; const script = st.script;
  UI.checking = id; UI.checkMsg = ''; render();
  try {
    const j = await ask(storyCheckPrompt(script), STORY_CHECK, 'complex');
    const now = DB.stories[id]; if (!now) return;
    const chk = readCheck(now, j, uid);
    now.storyCheck = chk;
    if (now.script === script) now.scriptChanged = false; // edits made while checking still count
    const n = chk.items.length;
    now.chat.push({ who: 'system', at: Date.now(), text: 'Checked the story against the script: ' + (n ? n + (n === 1 ? ' suggested update' : ' suggested updates') + ' to review on the stages marked in the rail.' : 'it still matches.') + (chk.conflicts.length ? ' ' + chk.conflicts.length + ' thing(s) in the script clash with your locked decisions.' : '') });
    saveDB();
    UI.checkMsg = n ? n + (n === 1 ? ' suggested update' : ' suggested updates') + ' from the script. Review them on the stages marked in the rail.' : 'The story still matches the script.';
  } catch (e) {
    const why = e && e.code === 'unavailable' ? 'Claude isn’t available in this view.' : e && e.code === 'rate_limited' ? 'Rate limited; try again in a minute.' : (e && e.message) || 'Something went wrong.';
    UI.checkMsg = (auto ? 'The story check after your script changes didn’t run. ' : 'Couldn’t check the story. ') + why;
  } finally { UI.checking = null; render(); }
}

// After a round of script changes is decided with at least one accepted, check
// the story by itself.
onRevisionRound(() => { checkStory(true); });

export function acceptUpdate(id: string) {
  const st = cur(); const u = st && st.storyCheck && st.storyCheck.items.find((x) => x.id === id); if (!u || u.state !== 'pending') return;
  UI.checkMsg = '';
  mutate('Story updated from the script: ' + updateLabel(u), (s) => applyOne(s, id));
}
export function acceptStage(stage: string) {
  const st = cur(); const ids = pendingUpdates(st, stage).map((u) => u.id); if (!ids.length) return;
  UI.checkMsg = '';
  mutate('Story updated from the script: ' + ids.length + ' ' + (stage === 'spine' ? 'spine' : stage) + ' update(s)', (s) => ids.forEach((id) => applyOne(s, id)));
}
function applyOne(s, id: string) {
  const u = s.storyCheck.items.find((x) => x.id === id); if (!u || u.state !== 'pending') return;
  u.state = applyUpdate(s, u) ? 'accepted' : 'rejected';
  if (u.state === 'accepted' && stageOfUpdate(u) === 'beats' && s.structCheck) s.structCheck.stale = true;
}
export function rejectUpdate(id: string) {
  const st = cur(); const u = st && st.storyCheck && st.storyCheck.items.find((x) => x.id === id); if (!u || u.state !== 'pending') return;
  UI.checkMsg = '';
  u.state = 'rejected'; saveDB(); render();
}
export function rejectStage(stage: string) {
  UI.checkMsg = '';
  const st = cur(); pendingUpdates(st, stage).forEach((u) => { u.state = 'rejected'; }); saveDB(); render();
}
