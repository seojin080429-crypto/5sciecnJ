// 가짜 솔라피·가짜 Supabase로 발송 서버를 점검해요: node --test test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';

const seen = [];
const tpls = [{ templateId: 'T_OLD', name: '시험 결과 안내', status: 'APPROVED' }, { templateId: 'T_P', name: '과제 안내', status: 'PENDING' }];
let mustChange = false, solapiDown = false;
let senders = ['021234567'];
const fake = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const send = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/auth/v1/user') return ['Bearer admin', 'Bearer admin2', 'Bearer ta'].includes(req.headers.authorization) ? send(200, { id: req.headers.authorization.slice(7) + '-id' }) : send(401, {});
  if (req.url.startsWith('/rest/v1/profiles')) return send(200, [{ role: /admin2?-id/.test(req.url) ? 'admin' : 'ta', active: true }]);
  if (req.url === '/rest/v1/rpc/must_change_initial_password') return send(200, mustChange);
  if (!req.url.startsWith('/kakao/v2/templates')) seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null });
  if (req.url === '/messages/v4/send-many/detail') {
    if (solapiDown) return send(503, { errorMessage: '점검 중' });
    const msgs = JSON.parse(body).messages;
    return send(200, { groupInfo: { _id: 'G4V20261208TEST' },
      failedMessageList: msgs.filter(m => m.to === '01000000000').map(m => ({ to: m.to, statusCode: '3040', statusMessage: '등록되지 않은 발신번호입니다.', customFields: m.customFields })),
      messageList: msgs.filter(m => m.to !== '01000000000').map((m, i) => ({ messageId: 'M' + i, statusCode: '2000', statusMessage: '정상 접수', customFields: m.customFields })) });
  }
  if (req.url.startsWith('/messages/v4/list')) { if (/limit=(\d+)/.exec(req.url)[1] > 500) return send(400, { errorCode: 'ValidationError', errorMessage: 'limit must not be greater than 500' }); return send(200, { messageList: { M0: { messageId: 'M0', to: '01012345678', type: 'ATA', statusCode: '4000', customFields: { ref: 'a' } }, M1: { messageId: 'M1', to: '01087654321', type: 'LMS', statusCode: '3059', statusMessage: '수신 거부', replacement: true, customFields: { ref: 'b' } } } }); }
  if (req.url.startsWith('/kakao/v2/templates/categories')) return send(200, [{ code: '009', name: '교육', subCategories: [{ code: '009001', name: '수강/학습 안내' }] }]);
  if (req.method === 'GET' && req.url.startsWith('/kakao/v2/templates?')) return send(200, { templateList: tpls });
  if (req.method === 'POST' && req.url === '/kakao/v2/templates') { const b = JSON.parse(body); const t = { ...b, templateId: 'T_' + tpls.length, status: 'PENDING' }; tpls.push(t); return send(200, t); }
  if (req.method === 'PUT' && /\/kakao\/v2\/templates\/[^/]+\/inspection$/.test(req.url)) { const id = decodeURIComponent(req.url.split('/')[4]); const t = tpls.find(x => x.templateId === id); if (t) t.status = 'INSPECTING'; return send(200, t || {}); }
  if (req.url === '/senderid/v1/numbers/active') return send(200, senders.map(phoneNumber => ({ phoneNumber, status: 'ACTIVE' })));
  if (req.url.startsWith('/kakao/v2/templates/sendable')) return send(200, [{ templateId: 'KA01TP1', name: '시험 결과', content: '#{이름} 학생 점수 #{점수}점', variables: [{ name: '이름' }, { name: '점수' }] }]);
  send(404, {});
});
let base, srv, resetSenderCache;
before(async () => {
  await new Promise(r => fake.listen(0, r));
  const f = `http://127.0.0.1:${fake.address().port}`;
  Object.assign(process.env, { SOLAPI_API_KEY: 'K', SOLAPI_API_SECRET: 'S', SOLAPI_PFID: 'KA01PFX', SOLAPI_SENDER: '02-123-4567', SUPABASE_URL: f, SUPABASE_ANON_KEY: 'anon', SOLAPI_BASE: f });
  ({ server: srv, resetSenderCache } = await import('./server.mjs'));
  await new Promise(r => srv.listen(0, r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(() => { srv.close(); fake.close(); });
const call = (path, { token = 'admin', body } = {}) => fetch(base + path, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Origin: 'http://tauri.localhost' }, body: body && JSON.stringify(body) });

test('health는 비밀 값 없이 준비 상태만', async () => {
  const r = await (await fetch(base + '/health')).json();
  assert.equal(r.ready, true); assert.equal(r.alimtalk, true); assert.equal(r.sender, '021-****-4567');
  assert.ok(!JSON.stringify(r).includes('S"'));
});
test('관리자가 아니면 막아요', async () => {
  assert.equal((await call('/send', { token: 'ta', body: { messages: [] } })).status, 403);
  assert.equal((await call('/send', { token: 'nope', body: { messages: [] } })).status, 401);
});
test('알림톡: 변수·pfId·발신번호·서명', async () => {
  seen.length = 0;
  const r = await (await call('/send', { body: { channel: 'ata', messages: [
    { ref: 'a', to: '010-1234-5678', templateId: 'KA01TP1', disableSms: false, variables: { 이름: '홍길동', '#{점수}': 85 } },
    { ref: 'b', to: '01000000000', templateId: 'KA01TP1', variables: { 이름: '김', 점수: 1 } },
    { ref: 'c', to: '123', templateId: 'KA01TP1' }] } })).json();
  assert.equal(r.groupId, 'G4V20261208TEST');
  const m = seen.find(x => x.url.startsWith('/messages/v4/send')).body.messages;
  assert.equal(m.length, 2);
  assert.deepEqual(m[0].kakaoOptions, { pfId: 'KA01PFX', templateId: 'KA01TP1', variables: { '#{이름}': '홍길동', '#{점수}': '85' }, disableSms: true });   // 앱이 false 로 보내도 문자로 넘어가지 않아요
  assert.equal(m[0].from, '021234567'); assert.equal(m[0].to, '01012345678');
  const a = seen[0].auth.match(/^HMAC-SHA256 apiKey=K, date=(\S+), salt=(\w+), signature=(\w+)$/);
  assert.ok(a); assert.equal(a[3], createHmac('sha256', 'S').update(a[1] + a[2]).digest('hex'));
  const by = Object.fromEntries(r.results.map(x => [x.ref, x]));
  assert.equal(by.a.ok, true); assert.equal(by.b.ok, false); assert.match(by.b.statusMessage, /발신번호/); assert.match(by.c.statusMessage, /전화번호/);
  assert.deepEqual(r.count, { total: 3, registered: 1, failed: 2 });
});
test('같은 사람에게 같은 내용을 다시 보내면 솔라피로 넘기지 않아요', async () => {
  const one = text => ({ channel: 'sms', messages: [{ ref: 'dup1', to: '01033334444', text }] });
  const first = await (await call('/send', { body: one('숙제 안내') })).json();
  seen.length = 0;
  const again = await (await call('/send', { body: one('숙제 안내') })).json();
  assert.equal(seen.filter(x => x.url.includes('send-many')).length, 0);
  assert.equal(again.results[0].ok, true); assert.equal(again.results[0].dup, true); assert.equal(again.results[0].messageId, first.results[0].messageId); assert.equal(again.results[0].groupId, first.groupId);
  await call('/send', { body: one('숙제 안내 2') });
  assert.equal(seen.filter(x => x.url.includes('send-many')).length, 1);
  const bad = { channel: 'sms', messages: [{ ref: 'bad1', to: '01000000000', text: 'x' }] };
  await call('/send', { body: bad }); await call('/send', { body: bad });
  assert.equal(seen.filter(x => x.url.includes('send-many')).length, 3);   // 거절된 것은 다시 보낼 수 있어요
});
test('솔라피 답을 못 받으면 모름으로 남기고, 다시 눌러도 안 보내요', async () => {
  const b = { channel: 'sms', messages: [{ ref: 'u1', to: '01055556666', text: '안내' }] };
  solapiDown = true; const r1 = await call('/send', { body: b }); solapiDown = false;
  assert.ok(r1.status >= 500); assert.equal((await r1.json()).unknown, true);
  seen.length = 0; const r2 = await (await call('/send', { body: b })).json();
  assert.equal(r2.results[0].unknown, true); assert.equal(r2.results[0].ok, false); assert.equal(seen.length, 0);
});
test('접수됐다가 안 간 것은 결과를 확인한 뒤 바로 다시 보낼 수 있어요', async () => {
  const b = { channel: 'sms', messages: [{ ref: 'f0', to: '01077770000', text: '하나' }, { ref: 'f1', to: '01077771111', text: '둘' }] };   // 가짜 솔라피: M0 도착, M1 실패
  await call('/send', { body: b }); await call('/status?groupId=G4V20261208TEST');
  seen.length = 0; const r = await (await call('/send', { body: b })).json();
  assert.deepEqual(seen.filter(x => x.url.includes('send-many')).flatMap(x => x.body.messages.map(m => m.customFields.ref)), ['f1']);
  assert.equal(r.results.find(x => x.ref === 'f0').dup, true);
});
test('첫 비밀번호를 안 바꾼 계정은 못 보내요', async () => {
  mustChange = true; const r = await call('/send', { token: 'admin2', body: { channel: 'sms', messages: [{ ref: 'z', to: '01011112222', text: 'z' }] } }); mustChange = false;
  assert.equal(r.status, 403); assert.match((await r.json()).error, /비밀번호/);
});
test('이상한 주소에도 서버가 꺼지지 않아요', async () => {
  const { port } = srv.address(), { connect } = await import('node:net');
  const line = await new Promise((ok, no) => { const s = connect(port, '127.0.0.1', () => s.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n')); s.once('data', d => ok(String(d).split('\r\n')[0])); s.on('error', no); });
  assert.match(line, / 400 /); assert.equal((await fetch(base + '/health')).status, 200);
});
test('문자만', async () => {
  seen.length = 0;
  const r = await (await call('/send', { body: { channel: 'sms', messages: [{ ref: 'x', to: '01011112222', text: '안녕하세요', subject: '[학원] 안내' }] } })).json();
  assert.equal(seen.find(x => x.url.startsWith('/messages/v4/send')).body.messages[0].text, '안녕하세요'); assert.equal(seen.find(x => x.url.startsWith('/messages/v4/send')).body.messages[0].kakaoOptions, undefined);
  assert.equal(r.results[0].ok, true);
});
test('결과 조회', async () => {
  const r = await (await call('/status?groupId=G4V20261208TEST')).json();
  const by = Object.fromEntries(r.messages.map(x => [x.ref, x]));
  assert.equal(by.a.state, 'delivered'); assert.equal(by.b.state, 'failed'); assert.equal(by.b.replaced, true);
});
test('템플릿 목록', async () => {
  const r = await (await call('/templates')).json();
  assert.deepEqual(r.templates[0].variables, ['이름', '점수']);
});
test('CORS', async () => {
  const r = await fetch(base + '/send', { method: 'OPTIONS', headers: { Origin: 'http://tauri.localhost' } });
  assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), 'http://tauri.localhost');
});

test('알림톡 템플릿 변수 점검: 빠진 변수·버튼 주소', async () => {
  const { fitTemplate } = await import('./server.mjs');
  const info = { variables: [{ name: '#{이름}' }, { name: '#{리포트링크}' }], buttons: [{ buttonType: 'WL', linkMo: 'https://#{리포트링크}' }] };
  const mk = (ref, variables) => ({ to: '01012345678', customFields: { ref }, kakaoOptions: { templateId: 'T', variables } });
  const bad = [];
  const ok = await fitTemplate([
    mk('a', { '#{이름}': '홍길동', '#{리포트링크}': 'https://x.github.io/r?c=1' }),
    mk('b', { '#{이름}': '홍길동' }),
    mk('c', { '#{이름}': '홍길동', '#{리포트링크}': '-' }),
  ], bad, async () => info);
  assert.equal(ok.length, 1);
  assert.equal(ok[0].kakaoOptions.variables['#{리포트링크}'], 'x.github.io/r?c=1');
  assert.match(bad.find(b => b.ref === 'b').statusMessage, /리포트링크/);
  assert.match(bad.find(b => b.ref === 'c').statusMessage, /버튼/);
});

test('버튼에만 있는 링크 변수는 보낸 링크로 채워요', async () => {
  const { fitTemplate } = await import('./server.mjs');
  const info = { variables: [{ name: '#{이름}' }, { name: '#{코드}' }, { name: '#{리포트링크}' }], buttons: [{ buttonType: 'WL', linkMo: 'https://#{리포트링크}' }] };
  const bad = [];
  const ok = await fitTemplate([{ to: '01012345678', customFields: { ref: 'a' }, kakaoOptions: { templateId: 'T', variables: { '#{이름}': '홍', '#{코드}': 'https://x.io/?r=1' } } }], bad, async () => info);
  assert.equal(bad.length, 0);
  assert.equal(ok[0].kakaoOptions.variables['#{리포트링크}'], 'x.io/?r=1');
});

test('발신번호: 업무용 미등록이면 등록된 번호로 대신, 등록 번호가 하나도 없으면 막음', async () => {
  senders = ['01099998888']; resetSenderCache(); seen.length = 0;
  const r1 = await call('/send', { body: { channel: 'sms', messages: [{ ref: 's1', to: '01011112222', text: '안녕' }] } });
  assert.equal(r1.status, 200);
  assert.equal(seen.find(x => x.url.startsWith('/messages/v4/send')).body.messages[0].from, '01099998888');
  const h = await (await fetch(base + '/health')).json();
  assert.equal(h.ready, true); assert.equal(h.senderSubstitute, true); assert.equal(h.sender, '010-****-8888'); assert.ok(!JSON.stringify(h).includes('01099998888'));
  senders = []; resetSenderCache();
  const r2 = await call('/send', { body: { channel: 'sms', messages: [{ ref: 's2', to: '01011112222', text: '안녕' }] } });
  assert.equal(r2.status, 503); assert.match((await r2.json()).error, /등록돼 있지 않아요/);
  senders = ['021234567']; resetSenderCache(); seen.length = 0;
  await call('/send', { body: { channel: 'sms', messages: [{ ref: 's3', to: '01011112222', text: '안녕' }] } });
  assert.equal(seen.find(x => x.url.startsWith('/messages/v4/send')).body.messages[0].from, '021234567');
});

test('알림톡 템플릿 검수 신청: 없으면 만들고 검수 요청, 승인된 건 그대로', async () => {
  const { TEMPLATES } = await import('./alimtalk-templates.mjs');
  const r = await (await call('/templates/review', { body: {} })).json();
  assert.equal(r.templates.length, TEMPLATES.length);
  const by = Object.fromEntries(r.templates.map(x => [x.name, x]));
  assert.equal(by['시험 결과 안내'].action, '그대로');
  assert.equal(by['과제 안내'].templateId, 'T_P'); assert.equal(by['과제 안내'].status, 'INSPECTING');
  const made = tpls.find(x => x.name === '월말 종합 평가');
  assert.equal(made.categoryCode, '009001'); assert.equal(made.channelId, 'KA01PFX'); assert.equal(made.buttons[0].linkMo, 'https://#{리포트링크}'); assert.equal(made.status, 'INSPECTING');
  assert.ok(!/8610|9567/.test(JSON.stringify(tpls)));
  const st = await (await call('/templates/review')).json();
  assert.ok(st.templates.every(x => x.status === 'INSPECTING' || x.status === 'APPROVED'));
});
test('예약 발송: scheduledDate를 솔라피에 넘기고 잘못된 시각은 막아요', async () => {
  seen.length = 0;
  const at = new Date(Date.now() + 3600e3).toISOString();
  const r = await (await call('/send', { body: { channel: 'sms', scheduledDate: at, messages: [{ ref: 'v', to: '01011112222', text: '클리닉 투표' }] } })).json();
  assert.equal(r.scheduledDate, at);
  assert.equal(seen.find(x => x.url.startsWith('/messages/v4/send')).body.scheduledDate, at);
  assert.equal((await call('/send', { body: { channel: 'sms', scheduledDate: '2000-01-01T00:00:00Z', messages: [{ to: '01011112222', text: 'x' }] } })).status, 400);
  assert.equal((await call('/send', { body: { channel: 'sms', scheduledDate: 'abc', messages: [{ to: '01011112222', text: 'x' }] } })).status, 400);
  seen.length = 0;
  await call('/send', { body: { channel: 'sms', messages: [{ to: '01011112222', text: 'x' }] } });
  assert.equal(seen.find(x => x.url.startsWith('/messages/v4/send')).body.scheduledDate, undefined);
});
