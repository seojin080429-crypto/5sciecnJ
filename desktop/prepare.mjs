import { mkdir, readFile, writeFile } from 'node:fs/promises';
const root = new URL('../index.html', import.meta.url);
const dist = new URL('./dist/', import.meta.url);
await mkdir(dist,{recursive:true});
let html = await readFile(root,'utf8');
const old = "const reportUrl = tok => location.origin + location.pathname + '?r=' + tok;";
if (!html.includes(old)) throw new Error('Report URL definition changed; verify public report links.');
html = html.replace(old, "const reportUrl = tok => 'https://seojin080429-crypto.github.io/5sciecnJ/?r=' + encodeURIComponent(tok);");
const oldM = "const monthUrl = tok => location.origin + location.pathname + '?m=' + tok;";
if (!html.includes(oldM)) throw new Error('Monthly report URL definition changed; verify public report links.');
html = html.replace(oldM, "const monthUrl = tok => 'https://seojin080429-crypto.github.io/5sciecnJ/?m=' + encodeURIComponent(tok);");
await writeFile(new URL('index.html',dist),html);

/* Generate a small Windows ICO (32x32, BGRA DIB) without binary dependencies. */
const icons = new URL('./src-tauri/icons/', import.meta.url);
await mkdir(icons,{recursive:true});
const n=32, maskBytes=4*n, pixels=n*n*4, dib=40+pixels+maskBytes;
const ico=Buffer.alloc(22+dib);
ico.writeUInt16LE(1,2); ico.writeUInt16LE(1,4);
ico[6]=n; ico[7]=n; ico.writeUInt16LE(1,10); ico.writeUInt16LE(32,12);
ico.writeUInt32LE(dib,14); ico.writeUInt32LE(22,18);
ico.writeUInt32LE(40,22); ico.writeInt32LE(n,26); ico.writeInt32LE(n*2,30);
ico.writeUInt16LE(1,34); ico.writeUInt16LE(32,36); ico.writeUInt32LE(pixels,42);
for(let y=0;y<n;y++) for(let x=0;x<n;x++){
 const i=62+((n-1-y)*n+x)*4;
 const mark=(x>=8&&x<=23&&((y>=6&&y<=9)||(y>=14&&y<=17)||(y>=22&&y<=25)))||(x>=8&&x<=11&&y>=6&&y<=16)||(x>=20&&x<=23&&y>=15&&y<=25);
 ico[i]=mark?255:16; ico[i+1]=mark?200:7; ico[i+2]=mark?127:3; ico[i+3]=255;
}
await writeFile(new URL('icon.ico',icons),ico);
