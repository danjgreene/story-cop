# Story COP: navigation, layout and a Draft stage (plan)

Status: **proposal for Dan's review** (Dec 8, 2026). Nothing here is built yet.

Wireframes (clickable, private to Dan): https://claude.ai/artifact/FqA8HPB7agM4LXtHCQJubr

## Why

Once you're past the pitch or import, the story screen is hard to work in:

1. **There's no clear place to be.** Three panels of equal weight (Editor, Story, Canon) compete for attention, and there's no single answer to "where am I, and what's next?"
2. **The header is a pile of buttons.** Nine controls of different kinds share one row: navigation (‹ Stories), story settings (Rename, frame), status (v1), help, export, Undo, and two AI actions (Zoom out, Roll the dice). Squeezed, it wraps into four rows.
3. **One task is spread over three places.** Open questions are listed in step 4 in the middle and under Canon › Open on the right, and when you work on one, its options appear in the left column.
4. **The conversation is one endless log.** Replies, "Lock this?" cards, question options, roll-the-dice spins and "Story changed" notices all stack in the left column. It's hard to tell which reply answers what, what changed, and where.
5. **Changes are hard to see.** A change appears as a line in the log and the version number ticks up (v1 → v2). Nothing in the story itself shows what moved, so it feels as if things could be lost.
6. **Squeezed, it falls apart.** On a narrow screen the panels stack: the whole conversation comes first, the story only after it, and Canon at the very bottom.
7. **There's no finish line.** Pages are written one movement at a time. Nothing shows the whole script, keeps named drafts, or takes in outside feedback. Undo is the only version control, and it keeps only the last 30 steps, mixed together.

## Principles

- **One place for each thing.** Every task has one home; other places link to it.
- **Location is always visible.** You always know which story, which stage, and what's next.
- **Persistent controls stay put.** Story-wide controls sit in a fixed top bar; controls that belong to a stage sit on that stage.
- **Every change is visible and reversible.** It's announced where it happened, highlighted in the story, listed in History, and can be undone.
- **The writer stays in charge** (unchanged): nothing changes the story without your accept, and every pick still offers "Other."
- **Mobile is designed, not squeezed.** Each width gets its own layout.

## The new structure

### Two levels

- **Library**: your stories (today's home screen), plus pitching a new idea or importing a script.
- **Story workspace**: one story, in seven stages.

### Top bar (always visible in a story)

`[Story COP ▸ Library]  LAST RESORT ▾   ·   Saved · v14   ·   History   Export   ⋯`

- **Library** link on the left: always one click back to all your stories.
- **Title menu (▾)**: Rename, Story frame (genre, tone, runtime), Duplicate, Delete.
- **Saved · v14**: save status; it opens History.
- **History**: every change with its label and time, and "go back to here" (replaces the hidden 30-step Undo; Undo stays as a shortcut and in the change notices).
- **Export**: the export panel, opened as a side sheet instead of being pushed into the middle of the page.
- **⋯ (more)**: How this works, Back up, Restore.
- **Zoom out and Roll the dice move out of the top bar** to the stages they belong to (Zoom out on stages 1–3 when the story is out of date; Roll the dice on Questions).

### Stage navigation (left rail)

```
1 Spine        ✓
2 Movements    ✓
3 Beats        ✓
4 Questions    (4)
5 Scenes
6 Pages        2/6
7 Draft
───────────
Canon
```

- Always visible on wide screens; a dropdown under the top bar on narrow ones.
- Each stage shows its state (✓ reviewed, a count, needs a refresh) the way the step buttons do now.
- **Canon** (Locked, Audience, Dead) becomes a reference section you open when you need it, as a side drawer, instead of a permanent third column. **Open questions live only in stage 4**; the rail badge shows the count.

### Main area: one stage at a time

Each stage has the same layout:

1. **Stage header**: name, one line of what it's for, and its status.
2. **The content**: spine, beats, scenes, pages…
3. **A footer bar with the next step**: the "Yes, on to Beats →" card, fixed at the bottom so it never scrolls away.

**Working an open question** happens in the main area as a focused view: the question, what it must do, the options (gains and costs), Other, "What would you do?" and Roll the dice, all in one place. Back returns you to the list.

### The Editor: a docked conversation, tied to the stage

- A panel on the right on wide screens; a slide-over (Editor button) on narrow ones. The message box is always in view inside it.
- **Each message is tagged with the stage it was sent from**, and the panel shows "This stage" by default, with a switch to "Everything." Notes on Pages don't bury the Spine discussion.
- **Replies point at what they're about.** When a reply touches something (beats 12–14, a scene, a page), it carries chips such as "Beats 12–14 ›" that take you there and highlight it.
- **"Lock this?" cards stay in the reply they came from**, and once accepted they also show in History.

### Seeing changes

- **A notice for every change**: "Locked: Donna signs the contract · Undo · See it". It appears for a few seconds and stays in History.
- **Changed items are marked in the story**: a small "changed" marker and a light highlight on new or rewritten beats, scenes and pages until you've seen them.
- **No silent overwrites**: a rewrite of pages or a Zoom out always creates a new history entry you can return to, and (from stage 7 on) a named draft.

## Stage 7: Draft

The place where everything comes together once the pages are written and you're broadly happy.

**1. The script editor.** All movements become one screenplay you can read and edit directly, like Final Draft, Highland or Fade In. The script is stored as Fountain text, so it stays plain, portable and exportable (PDF, FDX, Fountain, as today), but you see and edit it fully formatted.

*Writing*
- **Formatted as you type**: scene headings, action, character, parenthetical, dialogue and transitions are set in screenplay layout (Courier 12, standard margins), not as raw Fountain.
- **Element keys like Final Draft**: Enter goes to the next likely element (after a character name comes dialogue; after dialogue comes the next character or action), and Tab cycles the element type. A small element picker shows where you are.
- **Smart completion**: character names, locations, INT./EXT. and DAY/NIGHT complete as you type, taken from the script and the scene list.
- **Automatic (MORE)/(CONT'D)**, dual dialogue, and a title page (title, by, draft date, contact).
- **Page breaks shown in the editor**, using the same pagination as the PDF export, so the page count you see matches the page count you send.
- **Your own undo and redo** inside the editor, separate from the story's History, plus find and replace.
- **Focus mode**: hide everything but the page.

*Navigating*
- **Navigator sidebar** with three views:
  - **Scenes**: every scene heading, numbered, grouped by movement, with page number and length. Click to jump; drag to reorder.
  - **Characters**: everyone who speaks, with line count and the scenes they're in. Pick one to highlight their lines and step through them (next/previous).
  - **Bookmarks and notes**: places you've marked, and notes attached to lines.
- **Index cards view**: scenes as cards (heading, one-line summary), grouped by movement. Reorder them and the script follows.
- **Go to**: page number, scene number or search, from a quick-jump box (Ctrl+G or Ctrl+K).
- **Reports**: a scene report (locations, day/night, length) and a character report (lines, scenes, first appearance) for production and for spotting imbalances.

*Revising with the AI assistant*
- **Select text and ask**: highlight a line, a speech or a whole scene and ask the Editor ("tighten this," "make Gary drier," "add subtext," "cut to one page"). You can also type or dictate a request without a selection ("Make Polly funnier throughout Act 2").
- **The answer comes back as tracked changes**, never applied straight away: deletions struck through, insertions highlighted, with Accept / Reject for each change or for all of them. Nothing changes until you accept.
- **The Editor sees where you are**: the scene, the selection and the notes on it, plus the story's canon, so suggestions fit the story.
- **Revision marks** (optional, as in Final Draft's revision mode): changed lines get an asterisk in the margin and a revision color per draft (white, blue, pink…), so a reader can see what's new.

*Under the hood*: the editor would be built on **CodeMirror 6**, a well-tested open-source text editor (it powers many code and writing apps) with a custom Fountain mode for the screenplay look. It gives undo, search, selection and fast handling of a 120-page script without writing an editor from scratch. It adds roughly 200–300 KB to the one-file artifact, which is fine. Pagination reuses the PDF exporter's rules so the two always agree.

**2. Drafts (version control).**
- Named, dated snapshots: "Draft 1 · Dec 8", "Draft 2 · after Gemini notes". A snapshot is taken when you enter stage 7 and before each revision pass, and you can make one any time.
- **Compare** two drafts: changed scenes are listed, with lines added and removed shown.
- **Restore** an older draft (it becomes a new draft; nothing is thrown away).
- This is separate from Undo/History, which keeps working step by step.

**3. Notes inbox (bring in critiques).**
- **Add notes** the same way you pitch: paste, upload a file (.txt, .md, .docx, .pdf), or dictate. Mark the source: "ChatGPT", "Gemini", "a reader", "me".
- **The editor breaks a critique into separate notes**, each tied to the scene or lines it's about where it can tell, and says which notes conflict with your locked canon.
- **Every note gets Accept / Discuss / Reject.** Discuss opens it in the Editor. Nothing changes until you accept.
- **Revise with accepted notes**: one pass applies the accepted notes as tracked changes in the script editor, with a summary of what changed where. Once you've accepted the changes you want, that becomes a new draft.
- **Notes stay attached to the draft they were given on**, so you can see later what each critique said and what you did with it.

**4. All earlier notes and conversations**, searchable and filterable by stage and draft.

**5. Export** lives here as its main home (it stays in the top bar too).

**From pages to script** (decided Dec 8, 2026). Entering stage 7 the first time joins the movements' pages into one script (Draft 1). From then on **the script is the only thing you edit**:
- **Stages 1–6 become read-only reference.** You can still open the spine, beats, scenes and so on, and the Editor still knows them, but they show a "Reference: the script is now the master copy" banner and nothing in them changes. This avoids changes flowing back and forth between the stages and the script.
- **Canon stays live in stage 7.** Decisions made while revising the script can still be locked, so the Editor keeps respecting them.
- **To rework the story itself**, "Start a new version from this story" makes a copy that reopens stages 1–6 for development. The original and its script stay as they are.
- Imported screenplays can go straight to stage 7.

## Layout by width

| Width | Layout |
|---|---|
| Wide (1200 px and up) | Top bar · stage rail · main area · Editor panel. Canon opens as a drawer over the Editor. |
| Medium (768–1199 px) | Top bar · rail collapsed to numbers and icons · main area. The Editor and Canon slide in over the main area. |
| Narrow (under 768 px) | Compact top bar (Library ‹, title, ⋯) · stage dropdown · main area. Bottom tab bar: **Story · Questions · Editor · Canon**. In Editor, the message box is pinned above the keyboard. |

Nothing stacks into one long page: each part has its own view, and switching between them is one tap.

## How we'd build it (in steps you can try one at a time)

Following the ground rule of changing structure and behavior in separate steps:

0. **Wireframes first.** A clickable mock of the new workspace (wide, medium and narrow) for you to review before any code changes. You're the designer, so this is where you redirect.
1. **The shell.** Top bar, stage rail, one stage in the main area, footer bar with the next step, and the three layouts by width. Same features, new places.
2. **The Editor panel.** Docked conversation, messages tagged by stage, "This stage / Everything," and the message box always visible.
3. **Change visibility.** Change notices with Undo, "changed" markers, the History view, and reply chips that jump to what changed.
4. **Questions in one place.** The focused question view in stage 4; Canon becomes a drawer.
**Script editor priorities** (decided Dec 8, 2026). Dan works mostly by talking to the Editor, dictating, bringing in outside critiques, and wanting to be sure nothing is lost, more than by typing screenplay format by hand. So the script work is ordered that way:

5. **Stage 7: the script and getting around it.** The formatted script with page breaks, editing, find and replace, the title page; the Scenes and Characters navigator (jump to a scene, highlight a character's lines); Go to. Stages 1–6 become read-only reference.
6. **AI revision in the script.** Select-and-ask and typed or dictated requests, answered as tracked changes with Accept/Reject.
7. **Drafts.** Snapshots, compare, restore.
8. **The Notes inbox.** Paste, upload or dictate; notes split out and tied to scenes; Accept/Discuss/Reject; revising with accepted notes as tracked changes.
9. **Screenwriting-software extras, as needed.** Final Draft–style element keys and completion beyond the basics, index cards, bookmarks, reports, revision marks and colors, dual dialogue. Each is added only if it proves useful once you're working in the script.

Each step ships to your artifact for you to try, with tests.

### Testing changes

The prototype comparison test (`tests/parity.test.ts`) checks that every screen looks exactly like the prototype. **From step 1 the screens change on purpose,** so that part retires. We'd keep the parts that still matter: the prompts sent to Claude stay word for word, and saved stories load the same. New tests cover each step's behavior.

### Things to watch

- **Storage space.** Your stories live in the artifact's browser storage, which holds roughly 5 MB. A full script is about 150–250 KB, so around 10–15 saved drafts across all your stories would fill it. Plan: keep the full text only for named drafts, warn as space runs low, and lean on Back up. If that's too tight, a later step could move drafts to files you download.
- **Your existing stories** have to open in the new layout unchanged. Old conversations have no stage tags, so they show under "Everything."
- **The script editor is the biggest piece.** Typing behavior (element keys, completion, (MORE)/(CONT'D)) needs careful testing against real scripts, and the exporters' golden-file tests must keep passing so a script edited here exports exactly as before.
- **New prompts** (editing a selection as tracked changes, splitting a critique into notes, revising from accepted notes) are new product text. They'd be written carefully and checked on a real story before you rely on them.

## Questions for you

1. **Stage 7's name**: "Draft", "Final Draft", "Script", or something else?
2. **Editor on the right or the left?** (The plan puts it on the right so the story reads first, left to right.)
3. **Canon**: a drawer you open, or a panel you can pin open on a big screen?
4. **How many named drafts per story** should we keep before suggesting a backup?
5. **Where do outside critiques usually come from?** Pasted text, files, or both? That decides how much effort goes into file upload.
6. **Wireframes**: a clickable mock in a Claude artifact, or should I mock it in Magic Patterns?

Answered (Dec 8, 2026):
- **Script editor must-haves**: prioritize by how Dan works (talking, dictating, outside critiques, not losing anything); classic screenwriting extras come last, as needed. See the build steps.
- **After the script exists**: stages 1–6 become read-only reference; all editing happens in the script. "Start a new version from this story" is the way to redevelop.

## Not committed yet

Three changes from today are in the working copy and also live in your artifact, but not committed:

- the panels scroll separately, so the editor's box stays in view;
- the editor reads the pages you have open;
- "Revise these pages".

They fit this plan: the Revise box becomes part of stages 6 and 7, and the Notes inbox builds on it.
