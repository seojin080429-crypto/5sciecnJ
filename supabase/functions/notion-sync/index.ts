// 오준석T 운영실 · 기록을 Notion 데이터베이스로 보내기 (관리자 전용)
// 배포: supabase functions deploy notion-sync --no-verify-jwt
//   (호출한 사람이 관리자인지는 아래 코드에서 직접 확인해요)
// 필요한 표: migrations/017_notion_sync.sql (notion_config, notion_sync_map · service_role만 읽고 써요)
// Notion 토큰은 이 함수 안에서만 써요. 브라우저로는 절대 돌려보내지 않아요.
//
// 요청 (POST JSON, Authorization: Bearer <로그인한 관리자의 access token>)
//   { action: "status" }
//   { action: "connect", token, page }       page = 노션 페이지 주소나 ID
//   { action: "disconnect" }
//   { action: "push", sheet, header: string[], types: ("date"|"number"|"select"|"text")[],
//     rows: { key: string, title: string, cells: unknown[] }[] }   한 번에 50줄까지
//   { action: "auto_set", on: boolean, backfill?: boolean }   자동 올리기 켜기/끄기
//   { action: "auto" }   대기열(notion_queue)을 노션에 반영. pg_cron이 5분마다 x-cron-secret 헤더로 불러요.
import { createClient } from "npm:@supabase/supabase-js@2";

const NOTION = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";
const TITLE_PROP = "기록";
const MAX_ROWS = 50;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function secretKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const m = JSON.parse(raw);
      const v = m.default ?? Object.values(m)[0];
      if (typeof v === "string" && v) return v;
    } catch { /* fall through */ }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class NotionError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

async function notion(token: string, method: string, path: string, body?: unknown): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(NOTION + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if ((res.status === 429 || res.status === 409 || res.status >= 500) && attempt < 4) {
      const wait = Number(res.headers.get("Retry-After")) * 1000 || 600 * (attempt + 1);
      await sleep(Math.min(wait, 5000));
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new NotionError(res.status, data.code ?? "", data.message ?? `Notion 오류 ${res.status}`);
    return data;
  }
}

// 노션 주소(…-1a2b3c…?pvs=4)나 ID에서 32자리 ID를 꺼내요
function pageId(raw: unknown): string {
  const s = String(raw ?? "").trim();
  const last = s.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() ?? "";
  const uuid = last.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  const m = uuid ? uuid[0].replace(/-/g, "") : last.match(/[0-9a-f]{32}$/i)?.[0];
  if (!m) return "";
  const h = m.toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const plain = (rt: any[] | undefined) => (rt ?? []).map((t) => t.plain_text ?? "").join("");
function pageTitle(p: any): string {
  for (const v of Object.values(p?.properties ?? {}) as any[]) if (v?.type === "title") return plain(v.title);
  return "";
}

type Kind = "date" | "number" | "select" | "text";
const schemaOf = (k: Kind) =>
  k === "date" ? { date: {} } : k === "number" ? { number: { format: "number" } } : k === "select" ? { select: {} } : { rich_text: {} };
const typeName = (k: Kind) => (k === "text" ? "rich_text" : k);
const text = (v: unknown) => String(v ?? "").slice(0, 2000);
function value(k: Kind, v: unknown) {
  const empty = v === null || v === undefined || v === "";
  if (k === "date") return { date: !empty && /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? { start: String(v).slice(0, 10) } : null };
  if (k === "number") return { number: !empty && Number.isFinite(Number(v)) ? Number(v) : null };
  if (k === "select") return { select: empty ? null : { name: String(v).replace(/,/g, " ").slice(0, 100) } };
  return { rich_text: empty ? [] : [{ type: "text", text: { content: text(v) } }] };
}
const propName = (h: string) => (h === TITLE_PROP ? h + " " : h).slice(0, 100) || "-";

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

type Row = { key: string; title: string; cells: unknown[] };
type Cfg = Record<string, any>;
type Admin = ReturnType<typeof createClient>;

// ---------- 시트 → 노션 데이터베이스 ----------
async function ensureDb(admin: Admin, cfg: Cfg, save: (p: Record<string, unknown>) => Promise<any>, sheet: string, header: string[], types: Kind[]) {
  const token = cfg.token as string;
  const dbs = { ...(cfg.databases ?? {}) };
  let db: any = null;
  if (dbs[sheet]?.id) {
    try {
      db = await notion(token, "GET", `/databases/${dbs[sheet].id}`);
      if (db.archived || db.in_trash) db = null;
    } catch (e) { if (!(e instanceof NotionError && (e.status === 404 || e.status === 400))) throw e; db = null; }
  }
  if (!db) {
    const properties: Record<string, unknown> = { [TITLE_PROP]: { title: {} } };
    header.forEach((h, i) => properties[h] = schemaOf(types[i]));
    db = await notion(token, "POST", "/databases", {
      parent: { type: "page_id", page_id: cfg.parent_page_id },
      title: [{ type: "text", text: { content: `운영실 · ${sheet}` } }],
      properties,
    });
    dbs[sheet] = { id: db.id, url: db.url };
    await admin.from("notion_sync_map").delete().eq("sheet", sheet);
    const r = await save({ databases: dbs });
    if (r.error) throw r.error;
    cfg.databases = dbs;
  } else {
    // 새로 생긴 열은 추가해요 (이미 있는 열은 사용자가 노션에서 바꾼 대로 둬요)
    const have = db.properties ?? {};
    const add: Record<string, unknown> = {};
    header.forEach((h, i) => { if (!have[h]) add[h] = schemaOf(types[i]); });
    if (Object.keys(add).length) db = await notion(token, "PATCH", `/databases/${db.id}`, { properties: add });
  }
  return db;
}

async function pushRows(admin: Admin, cfg: Cfg, save: (p: Record<string, unknown>) => Promise<any>, sheet: string, rawHeader: string[], rawTypes: unknown[], rows: Row[]) {
  const token = cfg.token as string;
  const header = rawHeader.map((h) => propName(String(h ?? "")));
  const types: Kind[] = header.map((_, i) => (["date", "number", "select", "text"].includes(rawTypes?.[i] as string) ? rawTypes[i] as Kind : "text"));
  if (new Set(header).size !== header.length) throw new Error(`${sheet}: 열 이름이 겹쳐요`);
  const db = await ensureDb(admin, cfg, save, sheet, header, types);
  const actual = db.properties ?? {};
  const kinds: Kind[] = header.map((h, i) => {
    const t = actual[h]?.type;
    return t === "date" ? "date" : t === "number" ? "number" : t === "select" ? "select" : t === "rich_text" ? "text" : types[i];
  });
  const titleProp = Object.entries(actual).find(([, v]: [string, any]) => v?.type === "title")?.[0] ?? TITLE_PROP;

  const keys = rows.map((r) => String(r.key ?? "").slice(0, 500));
  const known = new Map<string, string>();
  for (let i = 0; i < keys.length; i += 100) {
    const { data, error } = await admin.from("notion_sync_map").select("key, page_id").eq("sheet", sheet).in("key", keys.slice(i, i + 100));
    if (error) throw error;
    (data ?? []).forEach((m: any) => known.set(m.key, m.page_id));
  }
  let created = 0, updated = 0;
  const failed: string[] = [];
  const newMaps: { sheet: string; key: string; page_id: string }[] = [];
  await pool(rows.map((r, i) => ({ r, key: keys[i] })), 3, async ({ r, key }) => {
    const properties: Record<string, unknown> = { [titleProp]: { title: [{ type: "text", text: { content: text(r.title) || "-" } }] } };
    header.forEach((h, i) => { if (typeName(kinds[i]) === (actual[h]?.type ?? typeName(kinds[i]))) properties[h] = value(kinds[i], r.cells?.[i]); });
    try {
      const old = key ? known.get(key) : undefined;
      if (old) {
        try { await notion(token, "PATCH", `/pages/${old}`, { properties, archived: false }); updated++; return; }
        catch (e) { if (!(e instanceof NotionError && (e.status === 404 || e.status === 400))) throw e; }
      }
      const p = await notion(token, "POST", "/pages", { parent: { database_id: db.id }, properties });
      created++;
      if (key) newMaps.push({ sheet, key, page_id: p.id });
    } catch (e) {
      failed.push(`${r.title || key}: ${(e as Error).message}`);
    }
  });
  if (newMaps.length) {
    const r = await admin.from("notion_sync_map").upsert(newMaps, { onConflict: "sheet,key" });
    if (r.error) throw r.error;
  }
  return { created, updated, failed, url: db.url as string };
}

// 지워진 기록은 노션에서도 휴지통으로 옮겨요
async function archiveKeys(admin: Admin, cfg: Cfg, sheet: string, keys: string[]) {
  if (!keys.length) return 0;
  const { data } = await admin.from("notion_sync_map").select("key, page_id").eq("sheet", sheet).in("key", keys);
  let n = 0;
  await pool(data ?? [], 3, async (m: any) => {
    try { await notion(cfg.token, "PATCH", `/pages/${m.page_id}`, { archived: true }); n++; }
    catch (e) { if (!(e instanceof NotionError && (e.status === 404 || e.status === 400))) throw e; }
    await admin.from("notion_sync_map").delete().eq("sheet", sheet).eq("key", m.key);
  });
  return n;
}

// ---------- 자동 올리기: 대기열의 키로 지금 기록을 다시 읽어 엑셀 내보내기와 같은 모양으로 만들어요 ----------
const ATT: Record<string, string> = { present: "출석", late: "지각", early: "조퇴", absent: "결석", excused: "사유" };
const CLN: Record<string, string> = { booked: "예약", attended: "참석", absent: "불참", canceled: "취소" };
const WD = "일월화수목금토";
const hm = (t: unknown) => (t ? String(t).slice(0, 5) : "");
const fmtPhone = (raw: unknown) => {
  const d = String(raw ?? "").replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d;
};
const seoul = (t: unknown) => (t ? new Date(String(t)).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "");

type Sheet = { header: string[]; types: Kind[]; build: (keys: string[]) => Promise<Row[]> };

async function lookups(admin: Admin) {
  const [cl, br] = await Promise.all([admin.from("classes").select("id, branch_id, name"), admin.from("branches").select("id, name")]);
  const classes = new Map<string, any>((cl.data ?? []).map((c: any) => [c.id, c]));
  const branches = new Map<string, string>((br.data ?? []).map((b: any) => [b.id, b.name as string]));
  const br_ = (cid: string) => branches.get(classes.get(cid)?.branch_id) ?? "";
  const cn = (cid: string) => classes.get(cid)?.name ?? "지난 반";
  const clsName = (cid: string) => { const c = classes.get(cid); return c ? `${(branches.get(c.branch_id) ?? "").replace("러셀 ", "")} ${c.name}`.trim() : "지난 반"; };
  const stuCache = new Map<string, any>();
  const students = async (ids: string[]) => {
    const need = [...new Set(ids)].filter((id) => id && !stuCache.has(id));
    for (let i = 0; i < need.length; i += 100) {
      const { data } = await admin.from("students").select("id, name, school").in("id", need.slice(i, i + 100));
      (data ?? []).forEach((s: any) => stuCache.set(s.id, s));
    }
    return (id: string) => stuCache.get(id) ?? {};
  };
  return { br: br_, cn, clsName, students };
}

function sheets(admin: Admin, L: Awaited<ReturnType<typeof lookups>>): Record<string, Sheet> {
  const split = (keys: string[]) => keys.map((k) => k.split("|"));
  return {
    "출결": {
      header: ["날짜", "지점", "반", "이름", "학교", "출결", "메모"],
      types: ["date", "select", "select", "text", "select", "select", "text"],
      build: async (keys) => {
        const out: Row[] = [];
        for (const [cid, sid, day] of split(keys)) {
          const { data: a } = await admin.from("attendance").select("*").eq("class_id", cid).eq("student_id", sid).eq("day", day).maybeSingle();
          if (!a) continue;
          const st = (await L.students([sid]))(sid);
          out.push({ key: `${cid}|${sid}|${day}`, title: [st.name, day].filter(Boolean).join(" · "), cells: [day, L.br(cid), L.cn(cid), st.name ?? "", st.school ?? "", ATT[a.status] ?? a.status, a.memo ?? ""] });
        }
        return out;
      },
    },
    "성적": {
      header: ["날짜", "지점", "반", "회차", "시험지", "이름", "학교", "점수", "맞은 수", "문항 수", "결시", "반 평균", "석차", "응시 인원"],
      types: ["date", "select", "select", "number", "text", "text", "select", "number", "number", "number", "select", "number", "number", "number"],
      // 한 학생 점수가 바뀌면 반 평균·석차가 다 바뀌니 그 회차 전체를 다시 보내요
      build: async (keys) => {
        const out: Row[] = [];
        for (const rid of [...new Set(split(keys).map((k) => k[0]))]) {
          const { data: r } = await admin.from("rounds").select("*, tests(title, answers)").eq("id", rid).maybeSingle();
          if (!r) continue;
          const { data: rs } = await admin.from("results").select("student_id, correct, score, absent").eq("round_id", rid);
          const list = rs ?? [];
          const S = await L.students(list.map((x: any) => x.student_id));
          const tk = list.filter((x: any) => !x.absent && x.score != null);
          const av = tk.length ? Math.round(tk.reduce((a: number, b: any) => a + Number(b.score), 0) / tk.length * 10) / 10 : "";
          for (const x of list as any[]) {
            const st = S(x.student_id);
            out.push({ key: `${rid}|${x.student_id}`, title: [st.name, r.held_on].filter(Boolean).join(" · "), cells: [
              r.held_on, L.br(r.class_id), L.cn(r.class_id), r.round_no, r.tests?.title ?? "", st.name ?? "", st.school ?? "",
              x.absent ? "" : Number(x.score), x.absent ? "" : x.correct, (r.tests?.answers ?? []).length, x.absent ? "결시" : "", av,
              x.absent ? "" : tk.filter((y: any) => Number(y.score) > Number(x.score)).length + 1, tk.length] });
          }
        }
        return out;
      },
    },
    "숙제 이행 기록": {
      header: ["날짜", "반", "학생", "숙제", "이행 여부"],
      types: ["date", "select", "text", "text", "select"],
      build: async (keys) => {
        const out: Row[] = [];
        for (const k of keys) {
          const [cid, sid, day, ...t] = k.split("|"); const title = t.join("|");
          const { data: x } = await admin.from("homework_records").select("*").eq("class_id", cid).eq("student_id", sid).eq("day", day).eq("title", title).maybeSingle();
          if (!x) continue;
          const st = (await L.students([sid]))(sid);
          out.push({ key: k, title: [st.name, day].filter(Boolean).join(" · "), cells: [day, L.clsName(cid), st.name ?? "", title, x.completed ? "완료" : "미완료"] });
        }
        return out;
      },
    },
    "내신 성적": {
      header: ["날짜", "반", "학생", "과목", "시험", "원점수", "만점"],
      types: ["date", "select", "text", "select", "text", "number", "number"],
      build: async (keys) => {
        const { data } = await admin.from("school_exam_scores").select("*").in("id", keys);
        const S = await L.students((data ?? []).map((x: any) => x.student_id));
        return (data ?? []).map((x: any) => ({ key: String(x.id), title: [S(x.student_id).name, x.day].filter(Boolean).join(" · "),
          cells: [x.day, L.clsName(x.class_id), S(x.student_id).name ?? "", x.subject, x.title, Number(x.score), Number(x.max_score)] }));
      },
    },
    "클리닉": {
      header: ["날짜", "요일", "시작", "끝", "지점", "반", "내용", "장소", "담당", "정원", "이름", "학교", "상태", "메모"],
      types: ["date", "select", "text", "text", "select", "select", "text", "select", "select", "number", "text", "select", "select", "text"],
      build: async (keys) => {
        const out: Row[] = [];
        for (const [ssid, sid] of split(keys)) {
          if (!sid) continue;
          const [{ data: x }, { data: b }] = await Promise.all([
            admin.from("clinic_sessions").select("*").eq("id", ssid).maybeSingle(),
            admin.from("clinic_bookings").select("*").eq("session_id", ssid).eq("student_id", sid).maybeSingle(),
          ]);
          if (!x || !b) continue;
          const st = (await L.students([sid]))(sid);
          out.push({ key: `${ssid}|${sid}`, title: [st.name, x.day].filter(Boolean).join(" · "), cells: [
            x.day, WD[new Date(String(x.day) + "T00:00:00Z").getUTCDay()], hm(x.start_time), hm(x.end_time), x.class_id ? L.br(x.class_id) : "", x.class_id ? L.cn(x.class_id) : "모든 반",
            x.title ?? "", x.place ?? "", x.staff_name ?? "", x.capacity ?? "", st.name ?? "", st.school ?? "", CLN[b.status] ?? b.status, b.note ?? ""] });
        }
        return out;
      },
    },
    "문자 발송 기록": {
      header: ["보낸 시각", "반", "이름", "받는 사람", "번호", "템플릿", "내용"],
      types: ["text", "select", "text", "select", "text", "select", "text"],
      build: async (keys) => {
        const { data } = await admin.from("message_log").select("*").in("id", keys);
        const S = await L.students((data ?? []).map((m: any) => m.student_id));
        return (data ?? []).map((m: any) => ({ key: String(m.id), title: [S(m.student_id).name, seoul(m.sent_at)].filter(Boolean).join(" · "),
          cells: [seoul(m.sent_at), m.class_id ? L.clsName(m.class_id) : "", S(m.student_id).name ?? "", m.target ?? "", fmtPhone(m.phone), m.template ?? "", m.body ?? ""] }));
      },
    },
  };
}

async function runAuto(admin: Admin, cfg: Cfg, save: (p: Record<string, unknown>) => Promise<any>) {
  const started = Date.now();
  // 두 번 겹쳐 돌면 같은 줄이 두 번 생길 수 있어서 잠가요 (3분 지나면 풀려요)
  const now = new Date().toISOString(), stale = new Date(Date.now() - 180_000).toISOString();
  const lock = await admin.from("notion_config").update({ sync_lock: now }).eq("id", 1).or(`sync_lock.is.null,sync_lock.lt.${stale}`).select("id");
  if (lock.error) throw lock.error;
  if (!lock.data?.length) return { busy: true };
  const res = { sent: 0, archived: 0, failed: 0, left: 0, errors: [] as string[] };
  try {
    const L = await lookups(admin);
    const S = sheets(admin, L);
    while (Date.now() - started < 90_000) {
      const { data: q, error } = await admin.from("notion_queue").select("*").order("at").limit(60);
      if (error) throw error;
      if (!q?.length) break;
      const bySheet = new Map<string, any[]>();
      q.forEach((x: any) => { if (!bySheet.has(x.sheet)) bySheet.set(x.sheet, []); bySheet.get(x.sheet)!.push(x); });
      for (const [sheet, items] of bySheet) {
        const def = S[sheet];
        try {
          if (def) {
            const del = items.filter((x) => x.deleted).map((x) => x.key);
            const up = items.filter((x) => !x.deleted).map((x) => x.key);
            if (del.length) res.archived += await archiveKeys(admin, cfg, sheet, del);
            if (up.length) {
              const rows = await def.build(up);
              if (rows.length) {
                const r = await pushRows(admin, cfg, save, sheet, def.header, def.types, rows);
                res.sent += r.created + r.updated; res.failed += r.failed.length;
                if (r.failed.length && res.errors.length < 3) res.errors.push(r.failed[0]);
              }
            }
          }
          // 처리하는 동안 또 바뀐 줄(at이 달라진 줄)은 남겨 두고 다음에 다시 보내요
          for (const x of items) await admin.from("notion_queue").delete().eq("id", x.id).eq("at", x.at);
        } catch (e) {
          res.errors.push(`${sheet}: ${(e as Error).message}`);
          if (e instanceof NotionError && (e.status === 401 || e.status === 404)) throw e;
          // 한 시트가 계속 실패해도 다른 시트는 진행되게, 실패한 줄은 뒤로 미뤄요
          for (const x of items) await admin.from("notion_queue").update({ at: new Date().toISOString(), tries: (x.tries ?? 0) + 1 }).eq("id", x.id).eq("at", x.at);
          await admin.from("notion_queue").delete().gte("tries", 5);
        }
      }
    }
    const { count } = await admin.from("notion_queue").select("id", { count: "exact", head: true });
    res.left = count ?? 0;
  } finally {
    await save({ sync_lock: null, last_sync: new Date().toISOString(), last_result: res });
  }
  return res;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST만 돼요" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });

  let b: Record<string, any>;
  try { b = await req.json(); } catch { return json({ error: "요청 형식이 잘못됐어요" }, 400); }

  const cfgRes = await admin.from("notion_config").select("*").eq("id", 1).maybeSingle();
  if (cfgRes.error) return json({ error: "노션 설정 표가 아직 없어요. 017_notion_sync.sql을 먼저 실행해 주세요." }, 500);
  const cfg: Cfg = cfgRes.data ?? { id: 1, token: null, parent_page_id: null, page_title: null, page_url: null, databases: {}, auto: false };
  const save = (patch: Record<string, unknown>) => {
    Object.assign(cfg, patch);
    return admin.from("notion_config").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1);
  };
  if (!cfgRes.data) await admin.from("notion_config").insert({ id: 1 });

  // pg_cron이 부르는 자동 올리기: 로그인 대신 DB에 있는 비밀값으로 확인해요
  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret) {
    if (!cfg.cron_secret || cronSecret !== cfg.cron_secret) return json({ error: "권한이 없어요" }, 403);
    if (!cfg.auto || !cfg.token || !cfg.parent_page_id) return json({ skipped: true });
    try { return json(await runAuto(admin, cfg, save)); }
    catch (e) { return json({ error: (e as Error).message }, 500); }
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "로그인이 필요해요" }, 401);
  const { data: who, error: whoErr } = await admin.auth.getUser(jwt);
  if (whoErr || !who?.user) return json({ error: "로그인이 만료됐어요" }, 401);
  const { data: me } = await admin.from("profiles").select("role, active").eq("id", who.user.id).single();
  if (!me || me.role !== "admin" || !me.active) return json({ error: "관리자만 할 수 있어요" }, 403);

  const status = async () => {
    const { count } = await admin.from("notion_queue").select("id", { count: "exact", head: true });
    return {
      connected: !!(cfg.token && cfg.parent_page_id),
      page_title: cfg.page_title ?? "", page_url: cfg.page_url ?? "",
      databases: Object.fromEntries(Object.entries(cfg.databases ?? {}).map(([k, v]: [string, any]) => [k, v?.url ?? ""])),
      auto: !!cfg.auto, last_sync: cfg.last_sync ?? null, last_result: cfg.last_result ?? null, queued: count ?? 0,
    };
  };

  try {
    if (b.action === "status") return json(await status());

    if (b.action === "disconnect") {
      const r = await save({ token: null, auto: false });
      if (r.error) throw r.error;
      return json(await status());
    }

    if (b.action === "connect") {
      const token = String(b.token ?? "").trim();
      const pid = pageId(b.page);
      if (!token) return json({ error: "노션 통합 토큰을 넣어 주세요" }, 400);
      if (!pid) return json({ error: "노션 페이지 주소를 확인해 주세요" }, 400);
      let page: any;
      try { page = await notion(token, "GET", `/pages/${pid}`); }
      catch (e) {
        if (e instanceof NotionError && e.status === 401) return json({ error: "토큰이 맞지 않아요. 노션 통합의 '내부 통합 시크릿'을 다시 복사해 주세요." }, 400);
        if (e instanceof NotionError && e.status === 404) return json({ error: "페이지를 찾지 못했어요. 그 페이지 ··· 메뉴 > 연결에서 이 통합을 추가했는지 확인해 주세요." }, 400);
        throw e;
      }
      const samePage = cfg.parent_page_id === pid;
      const r = await save({ token, parent_page_id: pid, page_title: pageTitle(page) || "노션 페이지", page_url: page.url ?? "", databases: samePage ? cfg.databases ?? {} : {} });
      if (r.error) throw r.error;
      if (!samePage) await admin.from("notion_sync_map").delete().neq("sheet", "");
      return json(await status());
    }

    if (b.action === "auto_set") {
      if (b.on && !(cfg.token && cfg.parent_page_id)) return json({ error: "먼저 노션을 연결해 주세요" }, 400);
      const r = await save({ auto: !!b.on });
      if (r.error) throw r.error;
      if (b.on && b.backfill) { const q = await admin.rpc("notion_enqueue_all"); if (q.error) throw q.error; }
      if (!b.on) await admin.from("notion_queue").delete().neq("sheet", "");
      return json(await status());
    }

    if (b.action === "auto") {
      if (!cfg.token || !cfg.parent_page_id) return json({ error: "먼저 노션을 연결해 주세요" }, 400);
      const r = await runAuto(admin, cfg, save);
      return json({ ...(await status()), run: r });
    }

    if (b.action === "push") {
      if (!cfg.token || !cfg.parent_page_id) return json({ error: "먼저 노션을 연결해 주세요" }, 400);
      const sheet = String(b.sheet ?? "").trim().slice(0, 80);
      const header: string[] = Array.isArray(b.header) ? b.header : [];
      const rows: Row[] = Array.isArray(b.rows) ? b.rows.slice(0, MAX_ROWS) : [];
      if (!sheet || !header.length) return json({ error: "보낼 표가 비었어요" }, 400);
      const r = await pushRows(admin, cfg, save, sheet, header, b.types ?? [], rows);
      return json({ created: r.created, updated: r.updated, failed: r.failed.slice(0, 5), failed_count: r.failed.length, url: r.url });
    }

    return json({ error: "알 수 없는 요청이에요" }, 400);
  } catch (e) {
    if (e instanceof NotionError && e.status === 401) return json({ error: "노션 토큰이 만료됐거나 지워졌어요. 다시 연결해 주세요." }, 400);
    if (e instanceof NotionError && e.status === 404) return json({ error: "노션 페이지에 접근할 수 없어요. 페이지 연결에 통합이 있는지 확인해 주세요." }, 400);
    return json({ error: (e as Error).message ?? String(e) }, 500);
  }
});
