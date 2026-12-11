import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
const root = new URL('../index.html', import.meta.url);
const dist = new URL('./dist/', import.meta.url);
await mkdir(dist,{recursive:true});
let html = await readFile(root,'utf8');
// 학부모 링크(?r ?m ?clinic)는 index.html 의 PUBLIC_BASE(Railway 리포트 서버)로 만들어요. 앱(tauri.localhost)에서도 같은 주소가 나오는지 확인
if (!/const PUBLIC_BASE = 'https:\/\/[^']+\/';/.test(html) || !html.includes("const reportUrl = tok => PUBLIC_BASE") || !html.includes("const monthUrl = tok => PUBLIC_BASE")) throw new Error('Public report URL definition changed; verify parent report links.');
await writeFile(new URL('index.html',dist),html);
// 문제 보내기(위쪽 깃발 버튼): 저장소 shared/ 의 파일을 같이 넣어요 (문제은행 앱과 같은 파일)
await mkdir(new URL('shared/',dist),{recursive:true});
for (const f of ['problem-report.js','modern-screenshot.js']) await copyFile(new URL('../shared/'+f,import.meta.url),new URL('shared/'+f,dist));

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

/* 맥용 아이콘(512x512 PNG, 같은 모양). 맥 설치 파일(.icns)은 Tauri가 이 PNG로 만들어요. */
{
  const { deflateSync } = await import('node:zlib');
  const S = 512, k = S / 32, raw = Buffer.alloc((S * 4 + 1) * S);
  for (let y = 0; y < S; y++) {
    raw[y * (S * 4 + 1)] = 0;
    for (let x = 0; x < S; x++) {
      const gx = Math.floor(x / k), gy = Math.floor(y / k), fx = x / k, fy = y / k;
      const mark = (gx>=8&&gx<=23&&((gy>=6&&gy<=9)||(gy>=14&&gy<=17)||(gy>=22&&gy<=25)))||(gx>=8&&gx<=11&&gy>=6&&gy<=16)||(gx>=20&&gx<=23&&gy>=15&&gy<=25);
      // 둥근 사각형 바탕(밖은 투명)
      const r = 6, cx = Math.min(Math.max(fx, r), 32 - r), cy = Math.min(Math.max(fy, r), 32 - r), inBg = Math.hypot(fx - cx, fy - cy) <= r;
      const o = y * (S * 4 + 1) + 1 + x * 4;
      raw[o] = mark ? 127 : 3; raw[o + 1] = mark ? 200 : 7; raw[o + 2] = mark ? 255 : 16; raw[o + 3] = inBg ? 255 : 0;
    }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(S, 0); ih.writeUInt32BE(S, 4); ih[8] = 8; ih[9] = 6;
  await writeFile(new URL('icon.png', icons), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
