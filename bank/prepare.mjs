// 문제은행 화면 파일을 dist/로 모아요. (pdf.js·rhwp·Pretendard는 node_modules에서 복사: 앱 안에서만 쓰고 인터넷 CDN을 안 씀)
import { mkdir, readFile, writeFile, copyFile, readdir } from 'node:fs/promises';
const here = new URL('./', import.meta.url);
const dist = new URL('./dist/', import.meta.url);
await mkdir(new URL('vendor/', dist), { recursive: true });
for (const f of await readdir(here)) {
  if (/\.(html|js|css)$/.test(f) && f !== 'prepare.mjs') await copyFile(new URL(f, here), new URL(f, dist));
}
const nm = p => new URL('./node_modules/' + p, import.meta.url);
const vend = [
  ['@supabase/supabase-js/dist/umd/supabase.js', 'supabase.js'],
  ['pdfjs-dist/build/pdf.min.js', 'pdf.min.js'],
  ['pdfjs-dist/build/pdf.worker.min.js', 'pdf.worker.min.js'],
  ['@rhwp/core/rhwp.js', 'rhwp.js'],
  ['@rhwp/core/rhwp_bg.wasm', 'rhwp_bg.wasm'],
  ['pretendard/dist/web/variable/woff2/PretendardVariable.woff2', 'PretendardVariable.woff2'],
];
for (const [a, b] of vend) {
  try { await copyFile(nm(a), new URL('vendor/' + b, dist)); }
  catch { throw new Error(`node_modules/${a} 가 없어요. bank 폴더에서 npm ci 를 먼저 해 주세요.`); }
}
// 문제 보내기(운영실과 같은 파일, 저장소 shared/)
await mkdir(new URL('shared/', dist), { recursive: true });
for (const f of ['problem-report.js', 'modern-screenshot.js']) await copyFile(new URL('../shared/' + f, import.meta.url), new URL('shared/' + f, dist));
// 버전 표시는 tauri.conf.json 기준
const conf = JSON.parse(await readFile(new URL('./src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
const core = new URL('core.js', dist);
await writeFile(core, (await readFile(core, 'utf8')).replace('__BANK_VERSION__', conf.version));

/* 작은 Windows 아이콘(32x32): 파란 바탕에 흰 'Q' 모양 */
const icons = new URL('./src-tauri/icons/', import.meta.url);
await mkdir(icons, { recursive: true });
const n = 32, maskBytes = 4 * n, pixels = n * n * 4, dib = 40 + pixels + maskBytes;
const ico = Buffer.alloc(22 + dib);
ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico[6] = n; ico[7] = n; ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(dib, 14); ico.writeUInt32LE(22, 18);
ico.writeUInt32LE(40, 22); ico.writeInt32LE(n, 26); ico.writeInt32LE(n * 2, 30);
ico.writeUInt16LE(1, 34); ico.writeUInt16LE(32, 36); ico.writeUInt32LE(pixels, 42);
for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
  const i = 62 + ((n - 1 - y) * n + x) * 4;
  const d = Math.hypot(x - 15.5, y - 14.5), ring = d >= 7 && d <= 10.5, tail = x >= 18 && x <= 25 && y >= 19 && y <= 26 && Math.abs((x - 18) - (y - 19)) <= 2;
  const mark = ring || tail;
  ico[i] = mark ? 255 : 0xde; ico[i + 1] = mark ? 255 : 0x75; ico[i + 2] = mark ? 255 : 0x00; ico[i + 3] = 255;
}
await writeFile(new URL('icon.ico', icons), ico);

/* 맥용 아이콘(512x512 PNG, 같은 모양). 맥 설치 파일(.icns)은 Tauri가 이 PNG로 만들어요. */
{
  const { deflateSync } = await import('node:zlib');
  const S = 512, k = S / 32, raw = Buffer.alloc((S * 4 + 1) * S);
  for (let y = 0; y < S; y++) {
    raw[y * (S * 4 + 1)] = 0;
    for (let x = 0; x < S; x++) {
      const fx = x / k, fy = y / k, d = Math.hypot(fx - 16, fy - 15), ring = d >= 7.2 && d <= 10.6;
      const tail = fx >= 18.5 && fx <= 26 && fy >= 19.5 && fy <= 27 && Math.abs((fx - 18.5) - (fy - 19.5)) <= 2;
      // 둥근 사각형 바탕(밖은 투명)
      const r = 6, cx = Math.min(Math.max(fx, r), 32 - r), cy = Math.min(Math.max(fy, r), 32 - r), inBg = Math.hypot(fx - cx, fy - cy) <= r;
      const o = y * (S * 4 + 1) + 1 + x * 4, mark = ring || tail;
      raw[o] = mark ? 255 : 0x00; raw[o + 1] = mark ? 255 : 0x75; raw[o + 2] = mark ? 255 : 0xde; raw[o + 3] = inBg ? 255 : 0;
    }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(S, 0); ih.writeUInt32BE(S, 4); ih[8] = 8; ih[9] = 6;
  await writeFile(new URL('icon.png', icons), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
