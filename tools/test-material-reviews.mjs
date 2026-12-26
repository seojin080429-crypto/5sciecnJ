/* 쌤 확인 표시 화면 시험: 진짜 index.html(jsdom) + 진짜 SQL(빈 로컬 PostgreSQL). 운영 DB에 돌리지 마세요.
   JSDOM_DIR=/어딘가/node_modules PGTEST="host=/tmp/pg port=5499 user=postgres" node tools/test-material-reviews.mjs [찍을 폴더] */
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { JSDOM, VirtualConsole } = createRequire(path.join(process.env.JSDOM_DIR || '.', 'x.js'))('jsdom');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PG = process.env.PGTEST, SHOT = process.argv[2];
if (!PG) throw new Error('PGTEST 가 필요해요');
const DB = 'reviewui', psql = (db, a, o = {}) => execFileSync('psql', ['-d', `${PG} dbname=${db}`, '-qAt', '-v', 'ON_ERROR_STOP=1', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8, ...o }).trim();
const U = { seo: '00000000-0000-4000-8000-000000000001', ta: '00000000-0000-4000-8000-000000000002', ssam: '00000000-0000-4000-8000-000000000003' };
psql('postgres', ['-c', `drop database if exists ${DB}`, '-c', `create database ${DB}`]);
const mig = n => path.join(ROOT, 'supabase/migrations', fs.readdirSync(path.join(ROOT, 'supabase/migrations')).find(f => f.includes(n)));
psql(DB, ['-f', path.join(ROOT, 'tools/sql-test/089_stub.sql')]);
psql(DB, ['-c', `alter table public.materials add note text, add unit text default '단원 없음', add units text[] default '{}', add unit_order int default 999, add week int, add file_size bigint, add file_name text, add bundle_id uuid, add answer_key jsonb, add class_id text;
  grant select on public.materials, public.profiles to authenticated; insert into public.profiles values ('${U.ssam}', '오준석', 'admin'); create table public.materials_teacher (singleton boolean primary key default true check (singleton), user_id uuid not null)`]);
for (const n of ['080_lesson_html.', '086_', '087_']) { psql(DB, ['-1', '-f', mig(n)]);
  psql(DB, ['-c', `with m as (insert into public.materials (title, category, subject, url) select title, '수업 자료', subject, 'https://example.test/files/' || md5(code) from ops.lesson_import where material_id is null returning id, title) update ops.lesson_import l set material_id = m.id from m where m.title = l.title`, '-c', 'update ops.lesson_import set done_at = now() where done_at is null']); }
psql(DB, ['-1', '-f', mig('089_')]); psql(DB, ['-1', '-f', mig('_material_reviews.')]);
psql(DB, ['-c', `insert into public.materials (title, category, subject, url) values ('난이도 예시 문제', '기타', '화학', 'https://drive.google.com/file/d/AAAAAAAAAAAA/view'), ('화면 색 시안', '기타', '미분류', 'https://drive.google.com/file/d/BBBBBBBBBBBB/view')`]);
const lit = v => v == null ? 'null' : Array.isArray(v) ? `array[${v.map(lit)}]::uuid[]` : `'${String(v).replace(/'/g, "''")}'`;
let NODB = false;
function server(me, c) {
  const run = q => { try { const o = psql(DB, ['-c', `set request.uid = '${me}'`, '-c', 'set role authenticated', '-c', q]); return { data: o ? JSON.parse(o) : null, error: null }; } catch (e) { const m = String(e.stderr).match(/ERROR: +(.*)/)?.[1] || String(e); return { data: null, error: { message: m } }; } };
  if (c.name === 'profiles') { const r = run(`select json_agg(p) from public.profiles p`); if (r.error) throw new Error(r.error.message); return c.ops.some(o => o[0] === 'single') ? { data: r.data.find(p => p.id === me) } : r; }
  if (NODB && /review|is_lead/.test(c.name)) return { data: null, error: { code: 'PGRST205', message: 'schema cache' } };
  if (c.name === 'material_reviews') return run(`select coalesce(json_agg(x), '[]') from (select r.*, json_build_object('id', m.id, 'title', m.title, 'url', m.url, 'subject', m.subject, 'category', m.category) materials from public.material_reviews r join public.materials m on m.id = r.material_id) x`);
  if (c.name === 'materials') return run(`select coalesce(json_agg(x), '[]') from public.materials x`);
  if (c.name === 'lesson_progress') return run(`select json_agg(x) from public.lesson_progress() x`);
  if (['review_ask', 'review_clear', 'review_answer', 'is_lead_teacher'].includes(c.name)) return run(`select to_json(public.${c.name}(${Object.entries(c.args || {}).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')}))`);
  if (c.name === 'is_materials_teacher') return { data: me !== U.ta }; if (c.name === 'must_change_initial_password') return { data: false };
  return {};
}
const errs = []; let n = 0, bad = 0; const ok = (t, b) => { n++; if (!b) bad++; console.log((b ? 'PASS ' : 'FAIL ') + t); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function open(me, hash) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script src="https:[^>]*><\/script>/g, '').replace(/<link rel="(stylesheet|preconnect)" href="https:[^>]*>/g, '');
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push(e.detail?.stack || e.message); });
  const w = new JSDOM(html, { url: 'https://example.test/' + hash, runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
    Object.defineProperty(w.navigator, 'userAgent', { value: 'iPhone Mobile' }); w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) });
    w.addEventListener('unhandledrejection', e => errs.push(String(e.reason)));
    const q = (name, args) => { const c = { name, args, ops: [] }; const p = new Proxy(function () {}, { get(_, k) {
      if (k === 'then') return (a, b) => Promise.resolve({ data: [], error: null, count: 0, ...server(me, c) }).then(a, b); if (typeof k === 'symbol') return; return (...a) => { c.ops.push([k, ...a]); return p; }; } }); return p; };
    const s = { user: { id: me }, access_token: 'x' };
    w.supabase = { createClient: () => ({ from: q, rpc: q, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange: f => { setTimeout(() => f('SIGNED_IN', s), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}), startAutoRefresh() {}, stopAutoRefresh() {} } }) };
  } }).window;
  await sleep(1100); w.document.querySelectorAll('.modal-veil').forEach(x => x.remove());
  const d = w.document, $ = q => d.querySelector(q), $$ = q => [...d.querySelectorAll(q)], tx = q => $(q)?.textContent || '';
  const click = async (el, wait = 500) => { el.click(); await sleep(wait); };
  const answer = async v => { const f = $('.modal-veil form'); if (v != null) f.elements.v.value = v; f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(700); };
  const go = async h => { w.location.hash = h; await sleep(800); };
  const shot = name => { if (SHOT) fs.writeFileSync(path.join(SHOT, name + '.html'), '<!doctype html>' + d.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); };
  return { w, $, $$, tx, click, answer, go, shot };
}
const CH = '#ppt/' + encodeURIComponent('화학'), st = () => psql(DB, ['-c', `select coalesce(string_agg(substring(m.title from '_ (.*?)\\. ') || ':' || r.state, ' ' order by m.title), '') from public.material_reviews r join public.materials m on m.id = r.material_id where m.subject = '화학' and m.title like 'Zero%'`]);

let s = await open(U.seo, CH);
ok('서진: 표시가 없으면 맨 위 카드 없음', s.$('#ppt-rv').hidden && !s.$$('.nav-new').length);
ok('서진: 줄마다 쌤 확인 부탁 버튼', s.$$('#ppt-d [data-a=ask]').length === 12);
ok("'고친 판 대기' 대신 '옛 판 올라가 있음'", !/고친 판/.test(s.tx('#main')) && /옛 판 올라가 있음/.test(s.tx('#ppt-d')));
await s.click(s.$('#ppt-d [data-c="1-02"] [data-a=ask]')); ok('부탁 창 제목', /1-02 몰과 화학식량/.test(s.tx('.modal h3'))); await s.answer('<b>12장</b> 답이 맞는지');
ok('하나 표시', st() === '1-02:need'); ok('적은 글은 글자로만 보임', /<b>12장<\/b> 답이/.test(s.tx('#ppt-rv')) && !s.$('#ppt-rv .rv-n b'));
await s.click(s.$('#ppt-d [data-c="1-03"] [data-a=ask]')); await s.click(s.$('.modal [data-x]')); ok('취소하면 그대로, 버튼 다시 켜짐', st() === '1-02:need' && !s.$('#ppt-d [data-c="1-03"] [data-a=ask]').disabled);
await s.click(s.$('[data-a=ask-all]')); ok('한 번에: 남은 11개', /화학 11개/.test(s.tx('.modal h3'))); await s.answer('');
ok('화학 12개 모두 need', (st().match(/need/g) || []).length === 12); ok('5개만 먼저, 7개 더 보기', s.$$('#ppt-rv .rv-u').length === 5 && /7개 더 보기/.test(s.tx('.rv-more')));
await s.click(s.$('[data-rv=more]'), 50); ok('더 보기', s.$$('#ppt-rv .rv-u').length === 12);
ok('서진에게는 확인 버튼 없음', !s.$('[data-rv=ok]') && !s.$('[data-rv=fix]'));
await s.click(s.$('#ppt-rv .rv-u [data-rv=clear]')); await s.answer(); ok('표시 떼기', !/1-00/.test(st()) && (st().match(/need/g) || []).length === 11);
await s.go('#files'); ok('자료 목록: 다른 자료에 부탁 버튼', s.$$('#mat-list [data-a=rv-ask]').length > 0 && s.$('#mat-rv').hidden);
const card = t => s.$$('.library-card').find(c => c.querySelector('h4').textContent === t);
await s.click(card('난이도 예시 문제').querySelector('[data-a=rv-ask]')); await s.answer('상이 맞는지'); ok('자료 목록 맨 위에 뜸, 수업 PPT는 안 섞임', s.$$('#mat-rv .rv-u').length === 1 && /난이도 예시/.test(s.tx('#mat-rv')));
s.w.close();

s = await open(U.ssam, '#home'); await sleep(500);
ok('쌤 홈: 확인하실 파일 12개', /확인하실 파일이 12개/.test(s.tx('#rv-home')) && /수업 PPT 11개 · 다른 자료 1개/.test(s.tx('#rv-home'))); s.shot('쌤_홈');
ok('쌤 메뉴 숫자', s.$$('.nav-new').map(x => x.textContent).join() === '1,11');
await s.go(CH); ok('쌤: 맨 위 카드, 부탁·고치기 버튼 없음', /확인하실 파일 11개/.test(s.tx('#ppt-rv')) && !s.$('[data-a=ask]') && !s.$('[data-a=edit]') && !s.$('[data-rv=clear]'));
const top = c => s.$$('#ppt-rv .rv-u').find(x => x.textContent.includes(c));
await s.click(top('1-01').querySelector('[data-rv=ok]'), 900); ok('쌤: 확인했어요', /1-01:ok/.test(st()) && !top('1-01') && /쌤 확인함/.test(s.tx('#ppt-d [data-c="1-01"]')));
await s.click(top('1-02').querySelector('[data-rv=fix]')); ok('고칠 점은 비울 수 없게', s.$('.modal textarea').required); await s.answer('23장 그림을 더 크게');
ok('쌤: 고칠 점', /1-02:fix/.test(st()) && /고칠 점: 23장/.test(s.tx('#ppt-d [data-c="1-02"]')));
await s.click(s.$('#ppt-d [data-c="1-01"] [data-rv=undo]'), 900); ok('확인 취소', /1-01:need/.test(st())); await s.click(top('1-01').querySelector('[data-rv=ok]'), 900);
psql(DB, ['-c', `update public.materials set url = url || 'v2' where title like 'Zero. 화학 _ 1-03.%'`]);
await s.click(top('1-03').querySelector('[data-rv=ok]'), 900); ok('안 본 새 판은 확인되지 않고 화면이 새로 그려짐', /1-03:need/.test(st()) && /새 판으로 바뀌었어요/.test(s.w.document.body.textContent) && top('1-03').querySelector('a').href.endsWith('v2'));
await s.click(top('1-03').querySelector('[data-rv=ok]'), 900); ok('다시 누르면 확인됨', /1-03:ok/.test(st()));
psql(DB, ['-c', `update public.materials set url = url || 'v3' where title like 'Zero. 화학 _ 1-0_.%'`]); await s.go('#home'); await s.go(CH);
ok('새 판이 올라오면 다시 확인 필요', st().startsWith('1-01:again 1-02:again 1-03:again') && /지난번 고칠 점: 23장/.test(top('1-02').textContent) && /확인하신 뒤 새 판/.test(top('1-01').textContent)); s.shot('쌤_수업PPT');
await s.click(top('1-02').querySelector('[data-rv=fix]')); await s.answer('23장 그림을 더 크게');
await s.go('#files'); ok('쌤: 자료 목록 맨 위', s.$$('#mat-rv [data-rv=ok]').length === 1); s.shot('쌤_자료목록'); await s.click(s.$('#mat-rv [data-rv=ok]'), 900); ok('다른 자료 확인', s.$('#mat-rv').hidden && /쌤 확인함/.test(s.tx('#mat-list'))); s.w.close();

s = await open(U.seo, '#home'); await sleep(500); ok('서진 홈: 고칠 점 1개', /고칠 점을 남긴 파일 1개/.test(s.tx('#rv-home'))); s.shot('서진_홈');
await s.go(CH); ok('서진: 고칠 점이 맨 위', /1-02/.test(s.tx('#ppt-rv .rv-u')) && /23장/.test(s.tx('#ppt-rv .rv-u'))); s.shot('서진_수업PPT');
await s.click(s.$('#ppt-rv .rv-u [data-rv=ask]')); await s.answer(''); ok('다시 확인 부탁하기', /1-02:again/.test(st())); s.w.close();

s = await open(U.ta, CH); ok('조교: 표시·버튼 안 보임', s.$('#ppt-rv').hidden && !s.$('.rv-need,.rv-again,.rv-ok,[data-rv],[data-a=ask]') && s.$$('#ppt-d li').length === 12);
await s.go('#files'); ok('조교: 자료 목록도 안 보임', s.$('#mat-rv').hidden && !s.$('[data-a=rv-ask],[data-rv]')); s.w.close();
NODB = true; s = await open(U.seo, CH); ok('DB 반영 전: 예전 화면 그대로', s.$('#ppt-rv').hidden && !s.$('[data-a=ask]') && s.$$('#ppt-d [data-a=edit]').length === 12); s.w.close();
ok('화면 오류 없음' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ').slice(0, 600) : ''), !errs.length);
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
