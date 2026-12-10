# Story COP

Concept-to-screenplay development tool for one writer (Dan Greene). Its eventual goal: idea → developed story → screenplay → storyboard → rendered movie.

## Read first
1. `docs/migration-brief.md`: the plan for turning the prototype into an app. **Start here.**
2. `docs/engine-concept.md`: the product thinking (why it's a "Story COP" and not a pipeline), and the test log.
3. `docs/test-last-resort.md`: the test story, which is also the built-in sample.
4. `prototype/index.html`: the working prototype. A single file that runs as a Claude artifact.

## Commands
- `npm run dev`: dev server on http://localhost:5173
- `npm test`: Vitest. Run after every change. `tests/parity.test.ts` runs the prototype and the new app side by side and must stay green until a phase deliberately changes behavior (then update the test on purpose and say so).
- `npm run build`: type check + build to `dist/`
- `npm run goldens`: remake `tests/golden/` from the prototype. Only on purpose.
- `npm run build:artifact`: the one-file version, `dist-artifact/story-cop.html`. Dan uses the app as a private Claude artifact: https://claude.ai/artifact/GSfEriQAsz24frpFg9J7g2 (slug `7d0e3d5e-3c8b-4bd0-bdfb-bfe2d27c7e37`), capabilities `{sample: {}, dictation: {}, downloads: true, tts: {}}` (`tts` added Dec 10, 2026 for the table read) (they carry forward on republish). Always publish to that same artifact: his stories live in its browser storage. Republish with `publish_files` (slug, `base_version` from `get_artifact`, file `index.html` → `dist-artifact/story-cop.html`). If the result warns that it wrapped the page in a base style, remove that wrapper with `edit_version`.
- Any change to what a screen shows must be listed in the `ADDED` selector at the top of `tests/parity.test.ts` (with a date and the test that covers it), so the prototype comparison still checks everything else.

## Environment (Windows)
- A separate project from Space School; nothing is shared between them.
- In the user's PowerShell, `npm` may be blocked by the execution policy; use `npm.cmd`.
- Commit with `git commit -F <message file>`; Windows PowerShell 5.1 splits `-m` messages that contain double quotes.
- Edit text files with the Edit/Write tools, not PowerShell `Set-Content` (it garbles curly quotes and dashes).
- The folder is synced by OneDrive. Build file paths with `fileURLToPath`/`path.resolve`, never `new URL(...).pathname`.
- `tests/golden/*` is marked binary in `.gitattributes` so Git never changes its line endings.

## Ground rules
- **The prompts are the product.** Port `EDITOR`, `STORY_RULES`, `SCH.*` and every task prompt word for word. Change them only on purpose, and re-run the quality check when you do.
- **Change behavior and change structure in separate steps.** The first port must match the prototype screen for screen.
- **Claude only, through Dan's own Claude account** (the artifact's `sample` capability). For personal use there is no API key integration (decided Nov 28, 2026; the removed version is at commit `a399999`). Never put an API key in the repo, logs or exports.
- **Nothing changes the writer's canon without their accept.** Every pick offers "Other." Hold back the AI's recommendation until it's asked for.
- **Exporters** (PDF, DOCX, FDX, Fountain, zip) are hand-written and already verified. Protect them with golden-file tests before refactoring them.
- **The user is a UX designer, not an engineer.** Explain changes in plain language and show him running builds.
