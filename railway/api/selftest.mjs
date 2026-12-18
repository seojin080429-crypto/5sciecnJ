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
