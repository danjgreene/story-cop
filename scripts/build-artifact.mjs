// Builds Story COP as ONE file that runs as a Claude artifact:
// dist-artifact/story-cop.html, a complete HTML document (the artifact
// server requires <!DOCTYPE html>, a viewport meta and a claude:search meta).
//
// Inside Claude the app uses the artifact's capabilities: `sample` (Claude, on
// your own Claude account), `dictation` and `downloads`.
// Usage: npm run build:artifact
import { build } from 'vite';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'dist-artifact');
const tmp = join(out, 'tmp');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  root,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: tmp,
    emptyOutDir: true,
    target: 'es2022',
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    modulePreload: false,
    // One plain script (not a module), so the page also runs in the test browser.
    rollupOptions: { output: { format: 'iife', codeSplitting: false } },
  },
});

const assets = join(tmp, 'assets');
const files = readdirSync(assets);
const css = files.filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(assets, f), 'utf8')).join('\n');
const jsFiles = files.filter((f) => f.endsWith('.js'));
if (jsFiles.length !== 1) throw new Error('expected one JS bundle, got ' + jsFiles.join(', '));
// A "</script" inside the code would end the inline script early.
const js = readFileSync(join(assets, jsFiles[0]), 'utf8').replace(/<\/script/gi, '<\\/script');

const SEARCH = 'Story COP is a movie development tool: pitch an idea or bring in a script, and a Claude story editor helps build the spine, movements, beats, scenes and screenplay pages. A dark workspace in three panes: the conversation, the story step by step, and the canon of locked decisions and open questions. Exports PDF, Word, Final Draft and Fountain. A screenwriting assistant and story development app.';
const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Story COP</title>
<meta name="claude:search" content="${SEARCH}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Courier+Prime&display=swap" rel="stylesheet">
<style>
${css}
</style>
</head>
<body>
<div id="app"></div>
<script>
${js}
</script>
</body>
</html>
`;
writeFileSync(join(out, 'story-cop.html'), page);
rmSync(tmp, { recursive: true, force: true });
console.log('Built dist-artifact/story-cop.html (' + Math.round(page.length / 1024) + ' KB)');
