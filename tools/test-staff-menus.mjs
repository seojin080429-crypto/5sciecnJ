// 조교 메뉴 네 개 권한 시험 (DB 114): 시험지·정답, 상담일지, 첫 수업 설문, 내보내기가 쓰는 표
// 마이그레이션을 다 적용한 시험용 DB 에서만: DATABASE_URL=postgres://… NODE_MODULES=/pg가 있는 폴더 node tools/test-staff-menus.mjs
// 모두 한 트랜잭션 안에서 하고 되돌려요. 가상 이름과 가짜 번호만 써요.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const url = process.env.DATABASE_URL || '';
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) { console.error('이 컴퓨터의 시험용 DB 에서만 돌려요 (DATABASE_URL)'); process.exit(1); }
const pg = createRequire(process.env.NODE_MODULES ? process.env.NODE_MODULES.replace(/\/?$/, '/') : import.meta.url)('pg');
const c = new pg.Client({ connectionString: url }); await c.connect();
let n = 0; const ok = (v, m) => { assert.ok(v, m); n++; console.log('✓', m); };
const TA = '00000000-0000-4000-8000-0000000000b1', T2 = '00000000-0000-4000-8000-0000000000b2', AD = '00000000-0000-4000-8000-0000000000b3', OFF = '00000000-0000-4000-8000-0000000000b4';
const as = async (uid, sql, args = []) => {   // uid 가 null 이면 로그인 안 한 사람
  await c.query('savepoint s');
  try {
    await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify(uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' }), uid || '']);
    await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    const r = await c.query(sql, args); await c.query('reset role'); await c.query('release savepoint s'); return r;
  } catch (e) { await c.query('rollback to savepoint s'); await c.query('reset role'); return { error: e.code, rows: [], rowCount: 0 }; }
};
const one = async (sql, a) => (await c.query(sql, a)).rows[0];
await c.query('begin');
try {
  for (const [id, role, on] of [[TA, 'ta', true], [T2, 'ta', true], [AD, 'admin', true], [OFF, 'ta', false]]) {
    await c.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"name":"시험"}')`, [id]);
    await c.query(`insert into public.profiles (id, name) values ($1, '시험') on conflict (id) do nothing`, [id]);
    await c.query(`update public.profiles set active = $3, role = $2 where id = $1`, [id, role, on]);
  }
  const [k1, k2] = (await c.query('select id from public.classes order by id limit 2')).rows.map(x => x.id), s = [];
  for (const [name, k] of [['내학생', k1], ['남학생', k2]]) { const id = (await one(`insert into public.students (name) values ($1) returning id`, [name])).id; await c.query('insert into public.enrollments (class_id, student_id) values ($1, $2)', [k, id]); s.push(id); }
  for (const [k, u] of [[k1, TA], [k2, T2], [k1, OFF]]) await c.query('insert into public.class_staff (class_id, user_id) values ($1, $2)', [k, u]);

  /* 시험지 */
  const NEW = `insert into public.tests (title, answers) values ('시험지', '["1","2"]') returning id`;
  const made = await as(TA, NEW); ok(made.rowCount === 1, '시험지: 조교가 새로 넣음'); const t = made.rows[0].id;
  ok((await as(OFF, NEW)).error && (await as(null, NEW)).error, '시험지: 꺼진 계정과 비로그인은 못 넣음');
  ok((await as(TA, `update public.tests set title = '고침' where id = $1`, [t])).rowCount === 1, '시험지: 아직 안 쓴 것은 조교가 고침');
  await c.query('insert into public.rounds (class_id, test_id, round_no) values ($1, $2, 901)', [k2, t]);
  ok((await as(TA, `update public.tests set answers = '["3","3"]' where id = $1`, [t])).rowCount === 0, '시험지: 다른 반이 쓴 것도 조교는 못 고침');
  ok((await as(TA, 'select * from public.tests_in_use()')).rows.some(x => x.test_id === t), '시험지: 안 보이는 반이 쓴 것도 쓴 것으로 알려 줌');
  ok(!(await as(OFF, 'select * from public.tests_in_use()')).rowCount && (await as(null, 'select * from public.tests_in_use()')).error, '시험지: 꺼진 계정은 빈 목록, 비로그인은 거절');
  ok((await as(TA, 'delete from public.tests where id = $1', [t])).rowCount === 0, '시험지: 조교는 못 지움');
  ok((await as(AD, `update public.tests set answers = '["3","3"]' where id = $1`, [t])).rowCount === 1, '시험지: 관리자는 쓴 것도 고침');

  /* 상담일지 */
  const CS = `insert into public.student_consultations (student_id, class_id, day, content, created_by) values ($1, $2, current_date, '내용', $3) returning id`;
  const own = await as(TA, CS, [s[0], k1, TA]); ok(own.rowCount === 1, '상담: 담당 반 학생에게 씀');
  ok((await as(TA, CS, [s[1], k2, TA])).error === '42501', '상담: 다른 반에는 못 씀');
  ok((await as(TA, CS, [s[1], k1, TA])).error === '42501', '상담: 다른 반 학생을 내 반으로 적어도 못 씀');
  ok((await as(TA, CS, [s[0], k1, AD])).error === '42501', '상담: 남의 이름으로 못 씀');
  const boss = (await as(AD, CS, [s[0], k1, AD])).rows[0].id, far = (await as(AD, CS, [s[1], k2, AD])).rows[0].id;
  const seen = (await as(TA, 'select id from public.student_consultations')).rows.map(x => x.id);
  ok(seen.includes(own.rows[0].id) && seen.includes(boss) && !seen.includes(far), '상담: 담당 반 것만 보임(관리자가 쓴 것 포함)');
  ok(!(await as(OFF, 'select id from public.student_consultations')).rowCount && !(await as(null, 'select id from public.student_consultations')).rowCount, '상담: 꺼진 계정과 비로그인은 안 보임');
  const UP = `update public.student_consultations set content = '고침' where id = $1`;
  ok((await as(TA, UP, [own.rows[0].id])).rowCount === 1 && (await as(TA, UP, [boss])).rowCount === 0, '상담: 내 것만 고침');
  ok((await as(TA, 'update public.student_consultations set student_id = $2, class_id = $3 where id = $1', [own.rows[0].id, s[1], k2])).error === '42501', '상담: 다른 반으로 못 옮김');
  ok((await as(TA, 'delete from public.student_consultations where id = $1', [boss])).rowCount === 0, '상담: 남의 것은 못 지움');
  ok((await as(TA, 'delete from public.student_consultations where id = $1', [own.rows[0].id])).rowCount === 1, '상담: 내 것은 지움');

  /* 설문 */
  await c.query('update public.survey_links set open = false where open'); await c.query('update public.survey_answers set reopened = true');
  const L = {}; for (const k of [k1, k2]) L[k] = (await one(`insert into public.survey_links (class_id, owner_text, ask_text, closes_on) values ($1, '시험 학원', 'test@example.com', current_date + 7) returning id`, [k])).id;
  for (const [k, sid] of [[k1, s[0]], [k2, s[1]]]) await c.query(`insert into public.survey_answers (link_id, class_id, student_id, before, changes, hold, hold_state, message, consent) values ($1, $2, $3, '{"parent_phone":"01000001111","phone":null}', '{"school":"새학교","parent_name":"가짜이름"}', '{"parent_phone":"01000002222"}', 'wait', '비밀말', '{"more":true,"year":false,"text":["긴 글"]}')`, [L[k], k, sid]);
  const a = (await as(TA, 'select * from public.survey_answers_staff() where not reopened')).rows, txt = JSON.stringify(a);
  ok(a.length === 1 && a[0].class_id === k1 && a[0].changes.school === '새학교', '설문: 담당 반 답만 보임');
  ok(!/0100000|가짜이름/.test(txt) && a[0].hold.parent_phone === '(가림)' && a[0].before.phone === null, '설문: 번호와 보호자 이름은 가려짐');
  ok(!/비밀말|message|긴 글/.test(txt), '설문: 쌤께 하고 싶은 말은 있는지도 안 알려 줌');
  ok(!(await as(TA, 'select * from public.survey_answers')).rowCount, '설문: 답 표를 바로 읽으면 아무것도 안 나옴');
  ok((await as(TA, 'select id from public.survey_links where open')).rows.map(x => x.id).join() === L[k1], '설문: 담당 반 링크만 보임');
  ok((await as(TA, 'delete from public.survey_links where id = $1', [L[k1]])).rowCount === 0, '설문: 조교는 링크를 못 지움');
  ok(!(await as(OFF, 'select * from public.survey_answers_staff()')).rowCount && (await as(null, 'select * from public.survey_answers_staff()')).error && (await as(TA, `select public.survey_hide('{}')`)).error, '설문: 꺼진 계정, 비로그인, 안쪽 함수 막힘');
  ok((await as(AD, 'select message from public.survey_answers where not reopened')).rowCount === 2, '설문: 관리자는 그대로 모두 봄');

  /* 내보내기: 조교에게 번호와 인적사항은 계속 안 나옴 */
  await c.query(`insert into public.student_contacts (student_id, phone) values ($1, '01000003333')`, [s[0]]);
  for (const x of ['student_contacts', 'student_info']) ok(!(await as(TA, `select * from public.${x}`)).rowCount, `내보내기: 조교는 ${x} 를 못 읽음`);
  console.log(`\n${n}개 통과`);
} finally { await c.query('rollback'); await c.end(); }
