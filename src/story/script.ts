// Stage 7, the script (Dec 8, 2026: docs/ux-plan.md, step 5).
import type { Story } from './types';
import { DB, saveDB, cur } from './db';
import { mutate } from './store';
import { uid } from '../util/id';
import { scriptText } from '../export/fountain';

// Entering stage 7 the first time: join the movements' pages into one script.
export function startScript() {
  mutate('Joined the pages into one script', (s) => { s.script = scriptText(s); });
}

// Typing in the script. Saved as you go, but History gets one entry per editing
// session (a pause of 5 minutes starts a new one), so it isn't flooded with keystrokes.
export const EDIT_LABEL = 'Edited the script';
export function saveScriptEdit(text: string, now = Date.now()) {
  const st = cur(); if (!st || st.script === text) return false;
  st.history = st.history || [];
  const last = st.history[st.history.length - 1];
  if (!(last && last.label === EDIT_LABEL && last.at && now - last.at < 5 * 60000)) {
    const copy = JSON.parse(JSON.stringify(st)); delete copy.history;
    st.history.push({ label: EDIT_LABEL, data: copy, at: now }); if (st.history.length > 30) st.history.shift();
    st.version = (st.version || 1) + 1;
  } else last.at = now;
  st.script = text; st.scriptChanged = true; saveDB(); return true;
}

// "Start a new version from this story": a copy with stages 1–6 open again and
// no script. The original and its script stay as they are.
export function newVersion(): Story {
  const st = cur(); if (!st) return null;
  const copy: Story = JSON.parse(JSON.stringify(st));
  copy.id = uid(); copy.title = st.title + ' (new version)'; delete copy.script;
  copy.history = []; copy.version = 1;
  copy.chat = (copy.chat || []).concat([{ who: 'system', text: 'Started a new version from "' + st.title + '". Stages 1–6 are open for development again; the original and its script are unchanged.' }]);
  DB.stories[copy.id] = copy; DB.current = copy.id; saveDB(); return copy;
}
