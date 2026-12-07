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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST만 돼요" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "로그인이 필요해요" }, 401);
  const { data: who, error: whoErr } = await admin.auth.getUser(jwt);
  if (whoErr || !who?.user) return json({ error: "로그인이 만료됐어요" }, 401);
  const { data: me } = await admin.from("profiles").select("role, active").eq("id", who.user.id).single();
  if (!me || me.role !== "admin" || !me.active) return json({ error: "관리자만 할 수 있어요" }, 403);

  let b: Record<string, any>;
  try { b = await req.json(); } catch { return json({ error: "요청 형식이 잘못됐어요" }, 400); }

  const cfgRes = await admin.from("notion_config").select("*").eq("id", 1).maybeSingle();
  if (cfgRes.error) return json({ error: "노션 설정 표가 아직 없어요. 017_notion_sync.sql을 먼저 실행해 주세요." }, 500);
  const cfg = cfgRes.data ?? { id: 1, token: null, parent_page_id: null, page_title: null, page_url: null, databases: {} };
  const save = (patch: Record<string, unknown>) =>
    admin.from("notion_config").upsert({ ...cfg, ...patch, id: 1, updated_at: new Date().toISOString() });
  const status = (c = cfg) => ({
    connected: !!(c.token && c.parent_page_id),
    page_title: c.page_title ?? "", page_url: c.page_url ?? "",
    databases: Object.fromEntries(Object.entries(c.databases ?? {}).map(([k, v]: [string, any]) => [k, v?.url ?? ""])),
  });

  try {
    if (b.action === "status") return json(status());

    if (b.action === "disconnect") {
      const r = await save({ token: null });
      if (r.error) throw r.error;
      return json(status({ ...cfg, token: null }));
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
      const next = { token, parent_page_id: pid, page_title: pageTitle(page) || "노션 페이지", page_url: page.url ?? "", databases: samePage ? cfg.databases ?? {} : {} };
      const r = await save(next);
      if (r.error) throw r.error;
      if (!samePage) await admin.from("notion_sync_map").delete().neq("sheet", "");
      return json(status({ ...cfg, ...next }));
    }

    if (b.action === "push") {
      if (!cfg.token || !cfg.parent_page_id) return json({ error: "먼저 노션을 연결해 주세요" }, 400);
      const token = cfg.token as string;
      const sheet = String(b.sheet ?? "").trim().slice(0, 80);
      const header: string[] = Array.isArray(b.header) ? b.header.map((h: unknown) => propName(String(h ?? ""))) : [];
      const types: Kind[] = header.map((_, i) => (["date", "number", "select", "text"].includes(b.types?.[i]) ? b.types[i] : "text"));
      const rows: { key: string; title: string; cells: unknown[] }[] = Array.isArray(b.rows) ? b.rows.slice(0, MAX_ROWS) : [];
      if (!sheet || !header.length) return json({ error: "보낼 표가 비었어요" }, 400);
      if (new Set(header).size !== header.length) return json({ error: `${sheet}: 열 이름이 겹쳐요` }, 400);

      // 1) 시트마다 노션 데이터베이스 하나. 없거나 지워졌으면 새로 만들어요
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
        // 새로 생긴 열은 데이터베이스에 추가해요 (이미 있는 열은 사용자가 바꾼 대로 둬요)
        const have = db.properties ?? {};
        const add: Record<string, unknown> = {};
        header.forEach((h, i) => { if (!have[h]) add[h] = schemaOf(types[i]); });
        if (Object.keys(add).length) db = await notion(token, "PATCH", `/databases/${db.id}`, { properties: add });
      }
      // 사용자가 노션에서 열 종류를 바꿨으면 그 종류에 맞춰 넣어요
      const actual = db.properties ?? {};
      const kinds: Kind[] = header.map((h, i) => {
        const t = actual[h]?.type;
        return t === "date" ? "date" : t === "number" ? "number" : t === "select" ? "select" : t === "rich_text" ? "text" : types[i];
      });
      const titleProp = Object.entries(actual).find(([, v]: [string, any]) => v?.type === "title")?.[0] ?? TITLE_PROP;

      // 2) 이미 보낸 줄은 고치고, 새 줄은 만들어요
      const keys = rows.map((r) => String(r.key ?? "").slice(0, 500));
      const { data: mapped, error: mapErr } = await admin.from("notion_sync_map").select("key, page_id").eq("sheet", sheet).in("key", keys);
      if (mapErr) throw mapErr;
      const known = new Map((mapped ?? []).map((m) => [m.key, m.page_id]));
      let created = 0, updated = 0;
      const failed: string[] = [];
      const newMaps: { sheet: string; key: string; page_id: string }[] = [];
      await pool(rows.map((r, i) => ({ r, key: keys[i] })), 3, async ({ r, key }) => {
        const properties: Record<string, unknown> = { [titleProp]: { title: [{ type: "text", text: { content: text(r.title) || "-" } }] } };
        header.forEach((h, i) => { if (typeName(kinds[i]) === (actual[h]?.type ?? typeName(kinds[i]))) properties[h] = value(kinds[i], r.cells?.[i]); });
        try {
          const old = key ? known.get(key) : undefined;
          if (old) {
            try { await notion(token, "PATCH", `/pages/${old}`, { properties }); updated++; return; }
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
      return json({ created, updated, failed: failed.slice(0, 5), failed_count: failed.length, url: db.url });
    }

    return json({ error: "알 수 없는 요청이에요" }, 400);
  } catch (e) {
    if (e instanceof NotionError && e.status === 401) return json({ error: "노션 토큰이 만료됐거나 지워졌어요. 다시 연결해 주세요." }, 400);
    if (e instanceof NotionError && e.status === 404) return json({ error: "노션 페이지에 접근할 수 없어요. 페이지 연결에 통합이 있는지 확인해 주세요." }, 400);
    return json({ error: (e as Error).message ?? String(e) }, 500);
  }
});
