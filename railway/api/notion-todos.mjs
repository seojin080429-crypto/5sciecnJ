// 할 일(public.todos) → 선생님 노션 데이터베이스 (정서진 요청 2026-12-09)
//
// 변수 (api 서비스, Railway에만 둬요. 저장소·채팅에 두지 않아요)
//   NOTION_TOKEN      노션 내부 통합(Internal integration) 비밀 키
//   NOTION_TODO_PAGE  데이터베이스를 만들 노션 페이지 주소나 ID (그 페이지를 통합에 '연결'해 둬야 해요)
// 처음 한 번 그 페이지 안에 '5CIENCE 할 일' 데이터베이스를 만들고 ID를 ops.notion_state에 기억해요.
// 그 뒤 1분마다 새로 생기거나 바뀐 할 일만 보내고, 앱에서 지운 할 일은 노션에서도 보관(archive)해요.
// 한 방향이에요: 노션에서 고친 내용은 앱으로 돌아오지 않아요(다른 AI가 읽는 용도).

const NOTION = 'https://api.notion.com/v1';
const VERSION = '2022-06-28';
const BATCH = 40;

export function pageIdOf(raw) {
  const s = String(raw || '').trim();
  const m = s.replace(/-/g, '').match(/([0-9a-f]{32})(?:\?|#|$)/i) || s.replace(/-/g, '').match(/([0-9a-f]{32})/i);
  if (!m) return '';
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const text = s => [{ type: 'text', text: { content: String(s ?? '').slice(0, 1900) } }];
const sel = s => (s ? { select: { name: String(s).replace(/,/g, ' ').slice(0, 100) } } : { select: null });
const kst = d => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString().slice(0, 19) + '+09:00';
const day = d => (d instanceof Date ? new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10) : String(d).slice(0, 10));

/** 분야: 노션에서 분야별로 묶어 보거나 거를 때 써요 */
export function areaOf(t) {
  const x = String(t.title || '');
  if (t.per_person || /근무/.test(x)) return '근무';
  if (t.auto === 'attend' || /출석|출결/.test(x)) return '출결';
  if (t.auto === 'grade' || /채점/.test(x)) return '채점';
  if (t.auto === 'homework' || /숙제\s*검사/.test(x)) return '숙제 검사';
  if (t.auto === 'message' || /문자|알림톡/.test(x)) return '문자';
  if (/칠판|정리|청소/.test(x)) return '정리';
  if (/배부|나눠/.test(x)) return '배부';
  if (/출력|세팅|분필|스캐너|준비|인쇄/.test(x)) return '수업 준비';
  return '기타';
}
export const AREAS = ['수업 준비', '출결', '숙제 검사', '채점', '정리', '배부', '문자', '근무', '기타'];

export const SCHEMA = {
  '할 일': { title: {} },
  '분야': { select: { options: AREAS.map(name => ({ name })) } },
  '반': { select: {} },
  '지점': { select: {} },
  '날짜': { date: {} },
  '완료': { checkbox: {} },
  '상태': { select: { options: [{ name: '할 일', color: 'red' }, { name: '완료', color: 'green' }] } },
  '완료한 사람': { rich_text: {} },
  '완료 시각': { date: {} },
  '운영실 ID': { rich_text: {} },
};

export function props(t) {
  const cls = [t.branch_name ? String(t.branch_name).replace('러셀 ', '') : '', t.class_name || ''].join(' ').trim() || '지난 반';
  return {
    '할 일': { title: text(t.title) },
    '분야': sel(areaOf(t)),
    '반': sel(cls),
    '지점': sel(t.branch_name),
    '날짜': { date: { start: day(t.day) } },
    '완료': { checkbox: !!t.done_at },
    '상태': sel(t.done_at ? '완료' : '할 일'),
    '완료한 사람': { rich_text: t.per_person && t.checks ? text(t.checks) : t.done_at ? text(t.done_by_name || '') : [] },
    '완료 시각': { date: t.done_at ? { start: kst(t.done_at) } : null },
    '운영실 ID': { rich_text: text(t.id) },
  };
}

/** 노션 API 부르기 (429·5xx 는 조금 쉬었다 다시). 기록 동기화(notion-records.mjs)도 같이 써요. */
export function notionCaller({ token, fetchImpl = fetch, pause = 350 }) {
  return async (method, path, body) => {
    for (let i = 0; i < 3; i++) {
      const r = await fetchImpl(NOTION + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000),
      });
      if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 1000 * (i + 1) * (Number(r.headers?.get?.('retry-after')) || 1))); continue; }
      const out = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(`노션 ${r.status} ${out.code || ''} ${out.message || ''}`.trim()); e.status = r.status; e.code = out.code; throw e; }
      if (pause) await new Promise(s => setTimeout(s, pause));
      return out;
    }
    throw new Error('노션이 바빠요(429/5xx)');
  };
}

export function makeNotionSync({ db, token, page, fetchImpl = fetch, log = console, pause = 350 }) {
  const call = notionCaller({ token, fetchImpl, pause });

  async function databaseId() {
    const { rows } = await db.query(`select value from ops.notion_state where key = 'todo_db'`);
    if (rows[0]?.value) return rows[0].value;
    const parent = pageIdOf(page);
    if (!parent) throw new Error('NOTION_TODO_PAGE 가 노션 페이지 주소가 아니에요');
    const made = await call('POST', '/databases', {
      parent: { type: 'page_id', page_id: parent },
      title: text('5CIENCE 할 일'),
      description: text('5CIENCE 운영실 앱의 반·날짜별 할 일이 1분마다 자동으로 채워져요. 한 줄 = 할 일 하나. 완료/상태/완료한 사람/완료 시각은 앱 기준이고, 여기서 고쳐도 앱에는 돌아가지 않아요.'),
      is_inline: true,
      properties: SCHEMA,
    });
    await db.query(`insert into ops.notion_state(key, value) values ('todo_db', $1) on conflict (key) do update set value = excluded.value, updated_at = now()`, [made.id]);
    log.log?.(`노션 할 일 데이터베이스를 만들었어요: ${made.id}`);
    return made.id;
  }
  // 예전에 만든 데이터베이스에 없는 칸(분야 등)을 한 번 채워 넣어요
  let checked = '';
  async function ensureSchema(id) {
    if (checked === id) return;
    const { '할 일': _title, ...rest } = SCHEMA;
    const cur = await call('GET', `/databases/${id}`);
    const props = { ...rest };
    if (cur?.properties?.['자동 체크']) props['자동 체크'] = null;   // '자동 체크' 칸은 '분야'로 바뀌었어요
    await call('PATCH', `/databases/${id}`, { properties: props });
    if (cur?.properties && !cur.properties['분야']) await db.query(`update ops.todo_notion set synced_at = '-infinity'`);   // 새 칸을 채우려고 한 번 다시 보내요
    checked = id;
  }

  async function tick() {
    const dbId = await databaseId();
    await ensureSchema(dbId);
    const { rows } = await db.query(`
      select t.*, t.updated_at::text as updated_at_text, c.name as class_name, b.name as branch_name, n.page_id,
             case when t.per_person then (select string_agg(k.name || ' ' || to_char(k.done_at at time zone 'Asia/Seoul', 'HH24:MI'), ', ' order by k.done_at)
               from public.todo_checks k where k.todo_id = t.id) end as checks
        from public.todos t
        left join public.classes c on c.id = t.class_id
        left join public.branches b on b.id = c.branch_id
        left join ops.todo_notion n on n.todo_id = t.id
       where n.todo_id is null or t.updated_at > n.synced_at
       order by t.updated_at limit ${BATCH}`);
    let sent = 0, gone = 0;
    for (const t of rows) {
      let pageId = t.page_id;
      if (pageId) {
        try { await call('PATCH', `/pages/${pageId}`, { properties: props(t), archived: false }); }
        catch (e) { if (e.status === 404 || e.code === 'object_not_found') pageId = null; else throw e; }
      }
      if (!pageId) pageId = (await call('POST', '/pages', { parent: { database_id: dbId }, properties: props(t) })).id;
      // 보낸 순간의 고친 시각을 DB 값 그대로(마이크로초까지) 기억해요. JS Date로 옮기면 밀리초로 잘려 매번 다시 보내요.
      await db.query(`insert into ops.todo_notion(todo_id, page_id, synced_at) values ($1, $2, $3::text::timestamptz)
        on conflict (todo_id) do update set page_id = excluded.page_id, synced_at = excluded.synced_at`, [t.id, pageId, t.updated_at_text]);
      sent++;
    }
    const { rows: orphans } = await db.query(`select n.todo_id, n.page_id from ops.todo_notion n
      where not exists (select 1 from public.todos t where t.id = n.todo_id) limit ${BATCH}`);
    for (const o of orphans) {
      try { await call('PATCH', `/pages/${o.page_id}`, { archived: true }); }
      catch (e) { if (!(e.status === 404 || e.code === 'object_not_found' || e.status === 400)) throw e; }
      await db.query(`delete from ops.todo_notion where todo_id = $1`, [o.todo_id]);
      gone++;
    }
    if (sent || gone) log.log?.(`노션 할 일 동기화: 보냄 ${sent} · 보관 ${gone}`);
    return { sent, gone };
  }
  return { tick, databaseId };
}

/** api 서버에서 1분마다 돌려요. 변수가 없으면 아무것도 안 해요. */
export async function startNotionTodos(env) {
  const token = env('NOTION_TOKEN'), page = env('NOTION_TODO_PAGE'), url = env('DATABASE_URL');
  if (!token || !page || !url) { console.log('노션 할 일 동기화: 꺼짐 (NOTION_TOKEN·NOTION_TODO_PAGE 변수 없음)'); return null; }
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  pool.on('error', e => console.warn('노션 동기화 DB 연결 오류:', e.message));
  const sync = makeNotionSync({ db: pool, token, page });
  let busy = false, lastErr = '';
  const run = async () => {
    if (busy) return; busy = true;
    try {
      for (let i = 0; i < 5; i++) { const r = await sync.tick(); if (r.sent < BATCH && r.gone < BATCH) break; }
      lastErr = '';
    } catch (e) { if (e.message !== lastErr) console.warn('노션 할 일 동기화 실패:', e.message); lastErr = e.message; }
    finally { busy = false; }
  };
  setTimeout(run, 10000).unref();
  setInterval(run, 60000).unref();
  console.log('노션 할 일 동기화: 켜짐 (1분마다)');
  return sync;
}
