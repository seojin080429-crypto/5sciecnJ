// 배포 때 자동으로 DB 를 맞추는 스크립트 (Railway pre-deploy 명령)
//   1) bootstrap.sql: Supabase 와 같은 역할·스키마·확장 (여러 번 실행해도 안전)
//   2) supabase/migrations/*.sql 중 아직 적용하지 않은 파일만 번호 순서대로 실행
//      파일마다 트랜잭션이라, 하나가 실패하면 그 파일은 되돌려지고 배포가 멈춰요 (이전 서버가 계속 돌아가요)
//
// 환경 변수
//   DATABASE_URL            Postgres (superuser)
//   AUTHENTICATOR_PASSWORD  PostgREST 접속 비밀번호
//   AUTH_DB_PASSWORD        GoTrue 접속 비밀번호
//   MIGRATIONS_BASELINE     이관한 DB 에 이미 들어 있는 마지막 번호 (예: 018). 처음 한 번 기록할 때만 써요
//   MIGRATIONS_DIR          (선택) 기본 ../../supabase/migrations
//
// 이관 전(빈 DB)에는 public 에 표가 없어서 파일 마이그레이션을 건너뛰어요.
// 표는 transfer/transfer.sh 가 Supabase 에서 통째로 옮겨 와요.
import pg from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.MIGRATIONS_DIR || path.resolve(here, '../../supabase/migrations');
// 저장소에는 있지만 실제 DB 에는 적용하지 않은 파일 (적용하지 않고 '건너뜀'으로 기록)
const SKIP = new Set((process.env.MIGRATIONS_SKIP ?? '010_report_v3.sql').split(',').map(s => s.trim()).filter(Boolean));

const lit = v => "'" + String(v).replace(/'/g, "''") + "'";
const need = k => { const v = process.env[k]; if (!v) throw new Error(`환경 변수 ${k} 가 비어 있어요`); return v; };

// 비밀값이 제대로 만들어졌는지 확인 (값은 찍지 않고 길이만). Railway 변수 함수가 안 풀렸으면 배포를 멈춰요
export function checkSecrets(log = console.log) {
  for (const k of ['JWT_SECRET', 'AUTHENTICATOR_PASSWORD', 'AUTH_DB_PASSWORD', 'STAFF_DATA_KEY']) {
    const v = process.env[k] ?? '';
    if (!v) continue;
    if (v.includes('${{') || v.includes('secret(')) throw new Error(`환경 변수 ${k} 가 풀리지 않았어요 (\${{…}} 그대로)`);
    if (v.length < 24) throw new Error(`환경 변수 ${k} 가 너무 짧아요 (${v.length}자)`);
    log(`비밀값 ${k}: ${v.length}자 확인`);
  }
}

export async function bootstrap(client) {
  let sql = await readFile(path.join(here, 'bootstrap.sql'), 'utf8');
  sql = sql.replace('{{AUTHENTICATOR_PASSWORD}}', lit(need('AUTHENTICATOR_PASSWORD')))
           .replace('{{AUTH_DB_PASSWORD}}', lit(need('AUTH_DB_PASSWORD')));
  await client.query(sql);
}

export async function migrate(client, { log = console.log } = {}) {
  checkSecrets(log);
  await bootstrap(client);
  log('기본 설정(bootstrap) 완료');

  const { rows: [{ n: tables }] } = await client.query(
    `select count(*)::int n from pg_tables where schemaname = 'public'`);
  if (!tables) { log('public 에 표가 없어요 (이관 전). 파일 마이그레이션은 건너뜀'); return { applied: [] }; }

  const files = (await readdir(DIR)).filter(f => /^\d+_.+\.sql$/.test(f)).sort();
  const done = new Set((await client.query('select name from ops.schema_migrations')).rows.map(r => r.name));

  if (!done.size) {
    const base = process.env.MIGRATIONS_BASELINE;
    if (!base) throw new Error('이관한 DB 인데 마이그레이션 기록이 없어요. MIGRATIONS_BASELINE(예: 018)을 정해 주세요');
    const marked = files.filter(f => f.split('_')[0] <= base);
    for (const f of marked)
      await client.query('insert into ops.schema_migrations(name, note) values ($1, $2)',
        [f, SKIP.has(f) ? 'baseline: 적용 안 됨(건너뜀)' : 'baseline: Supabase 에서 이관']);
    marked.forEach(f => done.add(f));
    log(`기준점 기록: ${marked.length}개 (${base} 까지)`);
  }

  const applied = [];
  for (const f of files) {
    if (done.has(f)) continue;
    if (SKIP.has(f)) {
      await client.query('insert into ops.schema_migrations(name, note) values ($1, $2)', [f, '건너뜀']);
      log(`건너뜀: ${f}`); continue;
    }
    const sql = await readFile(path.join(DIR, f), 'utf8');
    log(`적용 중: ${f}`);
    const onNotice = n => log(`  알림(${f}): ${n.message}`);
    client.on('notice', onNotice);
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into ops.schema_migrations(name) values ($1)', [f]);
      await client.query('commit');
    } catch (e) {
      await client.query('rollback').catch(() => {});
      throw new Error(`${f} 실패: ${e.message}`);
    } finally {
      client.off('notice', onNotice);
    }
    applied.push(f);
  }
  await client.query(`notify pgrst, 'reload schema'`);
  log(applied.length ? `적용 완료: ${applied.join(', ')}` : '새 마이그레이션 없음');
  return { applied };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const client = new pg.Client({ connectionString: need('DATABASE_URL') });
  try {
    await client.connect();
    await migrate(client);
  } catch (e) {
    console.error('마이그레이션 실패:', e.message || e.code || String(e), e.errors ? e.errors.map(x => x.message || x.code).join(' / ') : '');
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}
