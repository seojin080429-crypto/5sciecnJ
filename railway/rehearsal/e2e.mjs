// 리허설 확인: 화면(index.html)·앱이 쓰는 호출을 새 입구 서버에 그대로 해 봐요
import { createClient } from '@supabase/supabase-js';
import { signJwt } from '../api/server.mjs';
import assert from 'node:assert/strict';

const URL_ = process.env.API_URL ?? 'http://localhost:18080';
const SECRET = process.env.JWT_SECRET ?? 'rehearsal-jwt-secret-0123456789-abcdefghijklmnop';
const ANON = signJwt({ role: 'anon', iss: '5cience', iat: 1765152000, exp: 2080512000 }, SECRET);
const mk = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false, autoRefreshToken: false } });
const email = p => `${p}@ta.example.com`;
let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('  ✓', name); }
  catch (e) { fail++; console.log('  ✗', name, '\n     ', e.message); }
}

console.log('학부모 링크 (로그인 없음)');
const anon = mk();
await t('성적표 ?r= get_report', async () => {
  const { data, error } = await anon.rpc('get_report', { t: 'dddddddd-0000-0000-0000-000000000001' });
  assert.ifError(error); assert.ok(data, '결과 없음');
});
await t('월말 평가 ?m= get_monthly_report', async () => {
  const { data, error } = await anon.rpc('get_monthly_report', { t: 'eeeeeeee-0000-0000-0000-000000000001' });
  assert.ifError(error); assert.ok(data, '결과 없음');
});
await t('공개 키 문자열(sb_publishable_…)로도 동작', async () => {
  const { data, error } = await mk('sb_publishable_dummy').rpc('get_report', { t: 'dddddddd-0000-0000-0000-000000000001' });
  assert.ifError(error); assert.ok(data);
});
await t('로그인 없이 학생 표는 안 보임', async () => {
  const { data, error } = await anon.from('students').select('id');
  assert.ok(error || data.length === 0, `학생 ${data?.length}명이 보임`);
});

console.log('관리자 (비밀번호 1234 그대로 이관)');
const admin = mk();
await t('로그인', async () => {
  const { error } = await admin.auth.signInWithPassword({ email: email('01000000001'), password: '1234' });
  assert.ifError(error);
});
await t('학생 40명 보임', async () => {
  const { count, error } = await admin.from('students').select('*', { count: 'exact', head: true }).not('name', 'like', '%(연습)');   // 연습 학생(055) 빼고
  assert.ifError(error); assert.equal(count, 40);
});
await t('성적·출결 조인 조회', async () => {
  const { data, error } = await admin.from('results').select('score, students(name), rounds(round_no, class_id)').limit(3);
  assert.ifError(error); assert.equal(data.length, 3); assert.ok(data[0].students?.name);
});
await t('출결 입력(upsert)', async () => {
  const { data: [s] } = await admin.from('enrollments').select('class_id, student_id').limit(1);
  const { error } = await admin.from('attendance').upsert({ ...s, day: '2026-12-10', status: 'late' });
  assert.ifError(error);
});
await t('rpc is_materials_teacher', async () => {
  const { error } = await admin.rpc('is_materials_teacher'); assert.ifError(error);
});
await t('관리자 함수: 조교 만들기 (비밀번호 비우면 1234)', async () => {
  const { data, error } = await admin.functions.invoke('admin-users', { body: { action: 'create', phone: '010-0000-0009', name: '새조교', classes: ['bc-w1'] } });
  assert.ifError(error); assert.ok(data.user_id); globalThis.newId = data.user_id;
});
await t('관리자 함수: 같은 번호는 거절', async () => {
  const { error } = await admin.functions.invoke('admin-users', { body: { action: 'create', phone: '01000000009', name: 'x' } });
  assert.ok(error, '거절되지 않음');
});

console.log('조교');
const ta = mk();
await t('새 조교 로그인 (1234)', async () => {
  const { error } = await ta.auth.signInWithPassword({ email: email('01000000009'), password: '1234' });
  assert.ifError(error);
});
await t('배정된 반 학생만 보임 (20명)', async () => {
  const { count, error } = await ta.from('students').select('*', { count: 'exact', head: true });
  assert.ifError(error); assert.equal(count, 20);
});
await t('본인 비밀번호 바꾸기', async () => {
  const { error } = await ta.auth.updateUser({ password: 'newpass77' }); assert.ifError(error);
});
await t('바꾼 비밀번호로 다시 로그인', async () => {
  const { error } = await mk().auth.signInWithPassword({ email: email('01000000009'), password: 'newpass77' });
  assert.ifError(error);
});
await t('조교는 관리자 함수 못 씀', async () => {
  const { error } = await ta.functions.invoke('admin-users', { body: { action: 'delete', user_id: globalThis.newId } });
  assert.ok(error, '막히지 않음');
});
await t('조교는 자기 역할을 admin 으로 못 바꿈', async () => {
  const { data: { user } } = await ta.auth.getUser();
  const { error } = await ta.from('profiles').update({ role: 'admin' }).eq('id', user.id);
  assert.ok(error, '막히지 않음');
});
await t('관리자 함수: 비밀번호 초기화 → 1234 로그인', async () => {
  const { error } = await admin.functions.invoke('admin-users', { body: { action: 'password', user_id: globalThis.newId } });
  assert.ifError(error);
  const r = await mk().auth.signInWithPassword({ email: email('01000000009'), password: '1234' });
  assert.ifError(r.error);
});
await t('관리자 함수: 끄기 → 로그인 막힘', async () => {
  const { error } = await admin.functions.invoke('admin-users', { body: { action: 'active', user_id: globalThis.newId, active: false } });
  assert.ifError(error);
  const r = await mk().auth.signInWithPassword({ email: email('01000000009'), password: '1234' });
  assert.ok(r.error, '로그인이 됨');
});
await t('관리자 함수: 지우기', async () => {
  const { error } = await admin.functions.invoke('admin-users', { body: { action: 'delete', user_id: globalThis.newId } });
  assert.ifError(error);
});

console.log('입구 서버 보안');
await t('/auth/v1/admin 은 밖에서 막힘', async () => {
  const r = await fetch(URL_ + '/auth/v1/admin/users', { headers: { Authorization: 'Bearer ' + signJwt({ role: 'service_role' }, SECRET) } });
  assert.equal(r.status, 403);
});
await t('위조한 토큰은 anon 으로 취급', async () => {
  const fake = signJwt({ role: 'service_role' }, 'wrong-secret-wrong-secret-wrong-secret');
  const r = await fetch(URL_ + '/rest/v1/students?select=id', { headers: { Authorization: 'Bearer ' + fake, apikey: fake } });
  const body = await r.json(); assert.ok(!Array.isArray(body) || body.length === 0, '학생이 보임');
});
await t('/config 스위치', async () => {
  const c = await (await fetch(URL_ + '/config')).json(); assert.equal(c.url, URL_); assert.ok(c.key);
});

console.log(`\n결과: 통과 ${pass}, 실패 ${fail}`);
process.exitCode = fail ? 1 : 0;
