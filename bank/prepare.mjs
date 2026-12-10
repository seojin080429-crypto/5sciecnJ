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
