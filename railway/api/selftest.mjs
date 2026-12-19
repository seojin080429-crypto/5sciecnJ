// 오답노트 081 시험 (WRONG_NOTE_SELFTEST=1 일 때 서버 시작 뒤 한 번, 모두 되돌림).
// 실제 오답노트 하나를 골라 트랜잭션 안에서 ① 첫 문제에 표시를 달고 ② 문제 순서를 뒤집어 다시 저장(예전 앱처럼 checks:{} 도 함께 보냄)
// → 표시가 같은 문제의 새 자리로 옮겨졌는지 보고, 끝나면 rollback 해요. 학생 기록은 바뀌지 않아요.
export async function wrongNoteSelfTest(db, log = console) {
  const c = await db.connect();
  try {
    const trg = (await c.query(`select count(*)::int n from pg_trigger where tgname = 'bank_notes_keep_checks' and not tgisinternal`)).rows[0].n;
    await c.query('begin');
    let n = (await c.query(`select id, jsonb_array_length(items) len from public.bank_notes
       where jsonb_typeof(items) = 'array' and jsonb_array_length(items) >= 2 order by created_at desc limit 1`)).rows[0];
    let made = false;
    if (!n) { // 오답노트가 아직 없으면 이 트랜잭션 안에서만 임시 노트를 만들어요(rollback 으로 사라져요)
      const st = (await c.query(`select id from public.students limit 1`)).rows[0];
      const qs = (await c.query(`select id from public.bank_questions limit 3`)).rows;
      if (!st || qs.length < 2) { log.log(`오답노트 시험: 트리거 ${trg}개, 학생이나 문제가 없어 시험 못 함`); return; }
      const items = qs.map((q, i) => ({ q: q.id, no: i + 1, why: 'wrong' }));
      n = (await c.query(`insert into public.bank_notes(student_id, title, items) values ($1, '시험(되돌림)', $2) returning id, jsonb_array_length(items) len`, [st.id, JSON.stringify(items)])).rows[0];
      made = true;
    }
    await c.query(`update public.bank_notes set checks = '{"0":"selftest"}'::jsonb where id = $1`, [n.id]);
    const r = (await c.query(`update public.bank_notes set items = (select jsonb_agg(v order by o desc) from jsonb_array_elements(items) with ordinality t(v, o)), checks = '{}'::jsonb
       where id = $1 returning checks`, [n.id])).rows[0];
    const ok = trg === 1 && r.checks?.[String(n.len - 1)] === 'selftest';
    log.log(`오답노트 시험(되돌림): ${ok ? 'ok' : 'fail'} · 트리거 ${trg}개 · 문제 ${n.len}개${made ? ' (임시 노트)' : ''} · 뒤집은 뒤 표시 ${JSON.stringify(r.checks)}`);
  } catch (e) { log.warn('오답노트 시험 실패:', e.message); }
  finally { await c.query('rollback').catch(() => {}); c.release(); }
}

// 읽기만 하는 개수 세기 (정서진 2026-12-19 "개수 세어 봐"). READONLY_COUNT=1 일 때 서버 시작 뒤 한 번, read only 트랜잭션.
// 쌤 주간지(memo '묶음:…')는 지울 후보에서 빼요.
export async function readonlyCount(db, log = console) {
  const c = await db.connect();
  const q = async (sql) => { await c.query('savepoint s'); try { const r = (await c.query(sql)).rows; await c.query('release savepoint s'); return r; } catch (e) { await c.query('rollback to savepoint s'); return [{ error: e.message.slice(0, 120) }]; } };
  try {
    await c.query('begin read only');
    const out = {
      bank_all: await q(`select count(*)::int n from public.bank_questions`),
      bank_split: await q(`select (coalesce(memo,'') like '묶음:%') jugan, coalesce(category,'-') category, created_at::date d, count(*)::int n from public.bank_questions group by 1,2,3 order by 1,3,2`),
      bank_files_old: await q(`select count(*)::int n from public.bank_files where question_id in (select id from public.bank_questions where coalesce(memo,'') not like '묶음:%')`),
      variants_pointing_old: await q(`select (coalesce(v.memo,'') like '묶음:%') child_jugan, count(*)::int n from public.bank_questions v join public.bank_questions o on o.id = v.origin_id where coalesce(o.memo,'') not like '묶음:%' group by 1`),
      notes: await q(`select count(*)::int notes, count(*) filter (where exists (select 1 from jsonb_array_elements(case when jsonb_typeof(items)='array' then items else '[]' end) it where it.value->>'q' in (select id::text from public.bank_questions where coalesce(memo,'') not like '묶음:%')))::int notes_using_old, count(*) filter (where student_id::text like '5eed%')::int notes_5eed from public.bank_notes`),
      papers: await q(`select count(*)::int papers, count(*) filter (where exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(items)='array' then items else '[]' end) x where x in (select id::text from public.bank_questions where coalesce(memo,'') not like '묶음:%')))::int papers_using_old, count(*) filter (where test_id is not null)::int papers_with_test from public.bank_papers`),
      ai_rules_old: await q(`select count(*)::int n from public.bank_ai_rules where question_id in (select id from public.bank_questions where coalesce(memo,'') not like '묶음:%')`),
      drive_files: await q(`select kind, count(*)::int n from ops.drive_files group by 1`),
      practice: await q(`select (select count(*) from public.classes where id like 'practice-%')::int classes,
        (select count(*) from public.students where id::text like '5eed%')::int students,
        (select count(*) from public.tests where id::text like '5eed%')::int tests,
        (select count(*) from public.rounds where id::text like '5eed%')::int rounds,
        (select count(*) from public.results where round_id::text like '5eed%')::int results,
        (select count(*) from public.attendance where student_id::text like '5eed%')::int attendance,
        (select count(*) from public.homework_records where student_id::text like '5eed%')::int homework,
        (select count(*) from public.monthly_reports where id::text like '5eed%' or student_id::text like '5eed%')::int monthly,
        (select count(*) from public.clinic_sessions where id::text like '5eed%')::int clinic_sessions,
        (select count(*) from ops.practice_lessons)::int practice_lessons`),
      practice_class_other_rows: await q(`select (select count(*) from public.enrollments e where e.class_id like 'practice-%' and e.student_id::text not like '5eed%')::int non5eed_students_in_practice, (select count(*) from public.rounds r where r.class_id like 'practice-%' and r.id::text not like '5eed%')::int non5eed_rounds_in_practice`),
      tests: await q(`select (id::text like '5eed%') practice, count(*)::int n, count(*) filter (where material_id is not null)::int with_material, (select count(*) from public.rounds r where r.test_id in (select id from public.tests t2 where (t2.id::text like '5eed%') = (t.id::text like '5eed%')))::int rounds from public.tests t group by 1`),
      tests_real: await q(`select title, subject, jsonb_array_length(answers) n, (select count(*) from public.rounds r where r.test_id = t.id)::int rounds from public.tests t where id::text not like '5eed%' order by title limit 60`),
    };
    log.log('개수 세기(읽기만): ' + JSON.stringify(out));
  } catch (e) { log.warn('개수 세기 실패:', e.message); }
  finally { await c.query('rollback').catch(() => {}); c.release(); }
}
