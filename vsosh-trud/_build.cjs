/* Сборка самодостаточного vsosh-trud.html из index.html
   (инлайн styles.css и всех data-скриптов + app.js). */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname);
const srcIndex = path.join(root, 'index.html');
const styles = path.join(root, 'styles.css');

let html = fs.readFileSync(srcIndex, 'utf8');

/* 1. Инлайн CSS */
const css = fs.readFileSync(styles, 'utf8');
const cssLinkRegex = /<link rel="stylesheet" href="styles\.css">/;
if (!cssLinkRegex.test(html)) throw new Error('css link not found');
html = html.replace(cssLinkRegex, '<style>\n' + css + '\n</style>');

/* 2. Инлайн data-скриптов и app.js */
const scriptRegex = /<script src="([^"]+)"><\/script>/g;
let m;
let found = 0;
while ((m = scriptRegex.exec(html)) !== null) {
  const file = path.join(root, m[1]);
  const js = fs.readFileSync(file, 'utf8');
  html = html.replace(m[0], '<script>\n' + js + '\n</script>');
  found++;
}
if (found !== 8) throw new Error('expected 8 script src tags, found ' + found);

const out = path.join(root, '..', 'vsosh-trud.html');
fs.writeFileSync(out, html, 'utf8');
console.log('built ' + out + ' (' + html.length + ' chars, ' + found + ' scripts inlined)');