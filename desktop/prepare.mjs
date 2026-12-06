import { mkdir, readFile, writeFile } from 'node:fs/promises';
const root = new URL('../index.html', import.meta.url);
const dist = new URL('./dist/', import.meta.url);
await mkdir(dist,{recursive:true});
let html = await readFile(root,'utf8');
const old = "const reportUrl = tok => location.origin + location.pathname + '?r=' + tok;";
if (!html.includes(old)) throw new Error('Report URL definition changed; verify public report links.');
html = html.replace(old, "const reportUrl = tok => 'https://seojin080429-crypto.github.io/5sciecnJ/?r=' + encodeURIComponent(tok);");
await writeFile(new URL('index.html',dist),html);
