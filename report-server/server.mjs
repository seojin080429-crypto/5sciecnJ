// 학부모용 리포트 주소 서버 (Railway 서비스 report → https://5cience-report.up.railway.app)
// 저장소 루트의 index.html 을 그대로 보여 줘요. 화면은 ?r(수업 리포트)·?m(월간 리포트)·?w(주차 리포트)·?clinic(클리닉 투표) 토큰으로 서버(api)에서 내용을 읽어요.
// 깃허브 주소(github.io) 대신 이 주소로 링크를 보내려고 만든 서비스예요.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const FILE = new URL(process.env.INDEX_FILE || '../index.html', import.meta.url);
let page, etag;
async function load() {
  page = await readFile(FILE);
  etag = '"' + createHash('sha1').update(page).digest('base64url').slice(0, 20) + '"';
}
await load();

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  // 링크에 토큰이 들어 있어서 다른 사이트로 주소가 새지 않게 해요
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

export const server = createServer((req, res) => {
  let url; try { url = new URL(req.url ?? '/', 'http://x'); } catch { res.writeHead(400, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('주소가 올바르지 않아요'); }   // '//' 같은 주소에 서버가 꺼지지 않게
  const p = url.pathname;
  if (p === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  // 예전 깃허브 주소 모양(/5sciecnJ/?r=…)이나 /index.html 로 와도 첫 화면으로 보내요
  if (p !== '/') {
    if (/^\/(5sciecnJ\/?|index\.html)$/i.test(p)) { res.writeHead(301, { ...BASE_HEADERS, Location: '/' + url.search }); return res.end(); }
    res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('없는 주소예요');
  }
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ...BASE_HEADERS, ETag: etag }); return res.end(); }
  res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: etag, 'Content-Length': page.length });
  res.end(req.method === 'HEAD' ? undefined : page);
});

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '::';
  server.once('error', e => {
    if (e.code !== 'EAFNOSUPPORT' || host !== '::') throw e;
    server.listen(port, '0.0.0.0', () => console.log(`리포트 서버: 0.0.0.0:${port}`));
  });
  server.listen(port, host, () => console.log(`리포트 서버: ${host} ${port} (index.html ${page.length}바이트)`));
}
