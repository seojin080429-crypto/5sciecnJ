import { test } from 'node:test';
import assert from 'node:assert/strict';
const { server } = await import('./server.mjs');
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
test('첫 화면은 index.html', async () => {
  const r = await fetch(base + '/?r=00000000-0000-0000-0000-000000000000');
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/html/);
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.match(await r.text(), /<!doctype html>/i);
});
test('예전 경로는 첫 화면으로', async () => {
  const r = await fetch(base + '/5sciecnJ/?m=abc', { redirect: 'manual' });
  assert.equal(r.status, 301); assert.equal(r.headers.get('location'), '/?m=abc');
});
test('없는 주소·health', async () => {
  assert.equal((await fetch(base + '/x.js')).status, 404);
  assert.equal((await fetch(base + '/health')).status, 200);
});
test('이상한 주소에도 서버가 꺼지지 않음', async () => {
  const { connect } = await import('node:net');
  const line = await new Promise((ok, no) => { const s = connect(server.address().port, '127.0.0.1', () => s.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n')); s.once('data', d => ok(String(d).split('\r\n')[0])); s.on('error', no); });
  assert.match(line, / 400 /); assert.equal((await fetch(base + '/health')).status, 200);
});
