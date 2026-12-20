// Joins src/ into one self-contained page: dist/flower.html to send as a file,
// and the same page as docs/index.html for the website (GitHub Pages serves docs/).
// Nothing is minified, so the result stays readable and editable.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`src/${f}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const order = ['math', 'geometry', 'timeline', 'species', 'flower', 'scene', 'render-canvas', 'render-svg', 'main'];

const script = order.map((name) => {
  const code = read(`${name}.js`)
    .replace(/^import [\s\S]*?from '[^']+';\n/gm, '')
    .replace(/^export (?=const|function)/gm, '');
  return `// ===== ${name}.js =====\n${code.trim()}\n`;
}).join('\n');
if (/^(import|export) /m.test(script)) throw new Error('A module line was left in the bundle');

const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${read('style.css')}</style>`)
  .replace('<script type="module" src="main.js"></script>', () => `<script type="module">\n${script}</script>`);

mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('dist/flower.html', import.meta.url), html);
mkdirSync(new URL('docs/', import.meta.url), { recursive: true });
writeFileSync(new URL('docs/index.html', import.meta.url), html);
console.log(`dist/flower.html  ${(html.length / 1024).toFixed(0)} KB`);
