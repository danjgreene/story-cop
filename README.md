# Story COP

**From a one-line idea to screenplay pages, with an AI story editor beside you.**

Story COP is a movie development tool built around a "common operating picture" of one story. It isn't a pipeline you push your idea through. It's a single live model of the movie that you look at step by step (Spine → Movements → Beats → Questions → Scenes → Pages), with a story editor you can talk to at any point.

## What it does
- **Pitch, then get a story frame:** genre and blend, tone, rating, runtime and structure lens, suggested from your pitch, plus four questions written for this particular idea.
- **Spine first:** want, need, flaw and theme come before structure, and the movements and beats are built from them.
- **Open questions as first-class items:** for each one, three fleshed-out options, your own answer, or **roll the dice** and let the AI decide (then keep it, spin again, or say "I like it, but…").
- **Canon:** locked decisions (marked yours or rolled), open questions, what the audience knows when, and rejected ideas.
- **Zoom out** rebuilds the story around every decision you've made. The **structure lens** checks the beats against Save the Cat, the Hero's Journey and other models without forcing the story into them.
- **Scenes and pages** in standard screenplay format, written one movement at a time.
- **Export** to PDF, Word, Final Draft (.fdx) and Fountain, plus a development package for getting critique from another AI.
- **Import** an existing script to map it, diagnose it, and keep developing it.

## Status
- **For personal use, it runs as a private Claude artifact:** https://claude.ai/artifact/GSfEriQAsz24frpFg9J7g2. Inside Claude the AI runs on your own Claude account, with no API key. It is built from the code in `src/`.
- `prototype/index.html` is the original prototype. Its artifact (https://claude.ai/artifact/DZfcixoFYWzzaLsZXj5gtx) still works, and the tests check the new code against it.
- Run locally (`npm run dev`), everything works except the AI, which says to open the page inside Claude: a page on your own computer can't use your Claude account. Exports save as normal downloads.
- Not published to anyone else for now, so there is no API key setup. (A version with your own API key was built on Nov 25, 2026, and taken out again on Nov 28; it's in Git history at commit `a399999` if the app is ever published.)

## Running it
Needs Node.js 20 or newer.

```
npm install              # once
npm run dev              # the app at http://localhost:5173 (no AI here)
npm test                 # all tests (about 15 seconds)
npm run build:artifact   # the one-file version for Claude: dist-artifact/story-cop.html
```

To update the Claude artifact after a change: run `npm run build:artifact`, then ask Claude Code to publish `dist-artifact/story-cop.html` to https://claude.ai/artifact/GSfEriQAsz24frpFg9J7g2 (same link, so your stories stay).

On Windows, if PowerShell says "running scripts is disabled", type `npm.cmd` instead of `npm`.

## How the code is organized
| Folder | What's in it |
|---|---|
| `src/ai/` | `prompts.ts` (every prompt, word for word: the product), `client.ts` (talking to Claude), `tasks.ts` (pitch, build, chat, options, roll, zoom out, scenes, pages, import, structure check) |
| `src/story/` | The story's shape (`types.ts`), saving (`db.ts`), changes and undo (`store.ts`), the story frame and structure models, backups, the Last Resort sample |
| `src/export/` | PDF, Word, Final Draft, Fountain, the development package, the zips |
| `src/import/` | Reading Final Draft files and script files |
| `src/platform/` | Things that differ between Claude, the web and the desktop: the AI connection, dictation, saving files |
| `src/ui/` | The screens: Stories, pitch, and the three panes (editor, story, canon) |
| `tests/` | `exporters.test.ts` (exported files match the prototype byte for byte), `parity.test.ts` (clicks through the whole app next to the prototype and checks that every screen, prompt and saved file is identical), `artifact.test.ts` (builds the one-file artifact and runs it next to the prototype) and `local.test.ts` (run outside Claude: the AI message and normal downloads) |

The golden files in `tests/golden/` were made by the prototype itself. Remake them only on purpose, with `npm run goldens`.

## AI access
Story COP uses **Claude**, through your own Claude account, when it runs as an artifact inside Claude. The first time it asks Claude in a visit, Claude asks you to allow it. Its use counts toward your Claude plan's usage, like chatting does. No API key is needed.
