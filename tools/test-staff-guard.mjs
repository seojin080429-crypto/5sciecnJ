// 직원 권한 시험 (DB 109): 첫 비밀번호를 안 바꾼 계정 막기, 리포트 줄의 학생 바꿔치기 막기
// 마이그레이션을 다 적용한 시험용 DB 에서만: DATABASE_URL=postgres://… NODE_MODULES=/pg가 있는 폴더 node tools/test-staff-guard.mjs
// 모두 한 트랜잭션 안에서 하고 되돌려요. 가상 이름만 써요.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const url = process.env.DATABASE_URL || '';
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) { console.error('이 컴퓨터의 시험용 DB 에서만 돌려요 (DATABASE_URL)'); process.exit(1); }
const pg = createRequire(process.env.NODE_MODULES ? process.env.NODE_MODULES.replace(/\/?$/, '/') : import.meta.url)('pg');
const c = new pg.Client({ connectionString: url }); await c.connect();
let n = 0; const ok = (v, m) => { assert.ok(v, m); n++; console.log('✓', m); };
const TA = '00000000-0000-4000-8000-0000000000a1', AD = '00000000-0000-4000-8000-0000000000a2';
const as = async (uid, sql, args = []) => {   // 그 사람으로 한 번 불러 보고 결과나 오류 코드를 돌려줘요
  await c.query('savepoint s');
  try {
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })]); await c.query('set local role authenticated');
    const r = await c.query(sql, args); await c.query('reset role'); await c.query('release savepoint s'); return r;
  } catch (e) { await c.query('rollback to savepoint s'); await c.query('reset role'); return { error: e.code, rows: [], rowCount: 0 }; }
};
const flag = async id => (await c.query(`select raw_app_meta_data->>'ops_initial_password' f from auth.users where id = $1`, [id])).rows[0].f;
const setPw = (id, pw) => c.query(`update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf', 4)) where id = $1`, [id, pw]);
await c.query('begin');
try {
  for (const [id, role] of [[TA, 'ta'], [AD, 'admin']]) {
    await c.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"name":"시험"}')`, [id]);
    await c.query(`insert into public.profiles (id, name) values ($1, '시험') on conflict (id) do nothing`, [id]);
    await c.query(`update public.profiles set active = true, role = $2 where id = $1`, [id, role]); await setPw(id, 'good-pass-9');
  }
  const cl = (await c.query('select id from public.classes order by id limit 2')).rows.map(x => x.id), s = [];
  for (const [name, k] of [['내학생', cl[0]], ['남학생', cl[1]]]) { const id = (await c.query(`insert into public.students (name) values ($1) returning id`, [name])).rows[0].id; await c.query('insert into public.enrollments (class_id, student_id) values ($1, $2)', [k, id]); s.push(id); }
  await c.query('insert into public.class_staff (class_id, user_id) values ($1, $2)', [cl[0], TA]);
  const see = async uid => (await as(uid, 'select count(*)::int n from public.students where id = any($1)', [s])).rows[0].n;

  ok(await see(TA) === 1 && await see(AD) === 2, '비밀번호를 바꾼 계정: 조교는 담당 반만, 관리자는 모두');
  for (const t of ['weekly', 'monthly']) {
    const key = t === 'weekly' ? 'day' : 'month';
    const ins = await as(TA, `insert into public.${t}_reports (class_id, student_id, ${key}) values ($1, $2, '2027-01-01') on conflict (class_id, student_id, ${key}) do nothing returning id, token`, [cl[0], s[0]]);
    ok(ins.rowCount === 1, `${t}: 담당 반 학생의 링크는 만들 수 있어요`);
    const id = ins.rows[0].id;
    for (const [col, v] of [['student_id', s[1]], ['class_id', cl[1]], ['token', TA]]) {
      ok((await as(TA, `update public.${t}_reports set ${col} = $1 where id = $2`, [v, id])).error === '42501', `${t}: 조교가 ${col} 을 바꾸지 못해요`);
      ok((await as(AD, `update public.${t}_reports set ${col} = $1 where id = $2`, [v, id])).error === '42501', `${t}: 관리자도 ${col} 은 못 바꿔요`);
    }
    ok((await as(TA, `update public.${t}_reports set sent_at = now() where id = $1`, [id])).rowCount === 1, `${t}: 보낸 시각은 적을 수 있어요`);
    if (t === 'monthly') ok((await as(AD, `update public.monthly_reports set comment = '좋아요', updated_at = now() where id = $1`, [id])).rowCount === 1, 'monthly: 선생님 한마디는 고칠 수 있어요');
  }

  for (const id of [TA, AD]) await setPw(id, '1234');
  ok(await flag(TA) === 'true' && await flag(AD) === 'true', '비밀번호를 1234 로 바꾸면 표시가 켜져요');
  ok(await see(TA) === 0 && await see(AD) === 0, '첫 비밀번호 상태에서는 학생이 안 보여요');
  ok((await as(AD, 'select public.is_admin() a, public.is_staff() s')).rows[0].a === false, '관리자 기능도 꺼져요');
  ok((await as(TA, 'select public.can_see_class($1) v', [cl[0]])).rows[0].v === false, '담당 반도 안 보여요');
  ok((await as(TA, 'select public.must_change_initial_password() v')).rows[0].v === true, '바꿔야 하는지는 물을 수 있어요');
  ok((await as(TA, 'select id from public.profiles where id = $1', [TA])).rowCount === 1, '자기 계정 줄은 볼 수 있어요 (비밀번호 바꾸는 화면)');
  ok((await as(TA, 'select public.ops_password_ready($1)', [AD])).error === '42501', '남의 비밀번호 상태는 못 물어봐요');
  await setPw(TA, 'new-pass-77'); ok(await flag(TA) === null && await see(TA) === 1, '새 비밀번호로 바꾸면 바로 다시 보여요');
  await c.query('select public.admin_set_password($1, $2)', [TA, 'temp-5678']); ok(await flag(TA) === 'true' && await see(TA) === 0, '관리자가 초기화하면 다시 바꿀 때까지 막혀요');
  await c.query('set local role anon'); await c.query('savepoint a'); let e; try { await c.query('select 1 from public.weekly_reports'); } catch (x) { e = x.code; } await c.query('rollback to savepoint a'); await c.query('reset role');
  ok(e === '42501', '로그인하지 않으면 리포트 표를 못 봐요');
} finally { await c.query('rollback'); await c.end(); }
console.log(`직원 권한 시험 ${n}개 통과`);
