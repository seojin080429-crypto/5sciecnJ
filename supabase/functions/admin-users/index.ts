// 오준석T 운영실 · 조교 계정 관리 (관리자 전용)
// 배포: supabase functions deploy admin-users --no-verify-jwt
//   (호출한 사람이 관리자인지는 아래 코드에서 직접 확인해요)
//
// 요청 (POST JSON, Authorization: Bearer <로그인한 관리자의 access token>)
//   { action: "create",   phone, password?(비우면 1234), name, role?: "ta"|"admin", classes?: string[] }
//   { action: "password", user_id, password?(비우면 1234) }
//   { action: "active",   user_id, active: boolean }
//   { action: "classes",  user_id, classes: string[] }
//   { action: "role",     user_id, role: "ta"|"admin" }
//   { action: "delete",   user_id }
import { createClient } from "npm:@supabase/supabase-js@2";

const LOGIN_DOMAIN = "ta.example.com"; // 웹 화면과 똑같아야 해요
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
const digits = (p: unknown) => String(p ?? "").replace(/\D/g, "");
// 비밀번호를 비워 보내면 임시 비밀번호 1234로 정해요
const DEFAULT_PASSWORD = "1234";
const pw = (v: unknown) => String(v ?? "").trim() || DEFAULT_PASSWORD;
const validPhone = (d: string) => /^01\d{8,9}$/.test(d);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST만 돼요" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });

  // 1) 호출한 사람 확인
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "로그인이 필요해요" }, 401);
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: "로그인이 만료됐어요" }, 401);
  const { data: me } = await admin.from("profiles").select("role, active").eq("id", who.user.id).single();
  if (!me || me.role !== "admin" || !me.active) return json({ error: "관리자만 할 수 있어요" }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "요청 형식이 잘못됐어요" }, 400); }

  const setClasses = async (uid: string, classes: unknown) => {
    if (!Array.isArray(classes)) return;
    await admin.from("class_staff").delete().eq("user_id", uid);
    const rows = classes.map((c) => ({ class_id: String(c), user_id: uid }));
    if (rows.length) {
      const { error } = await admin.from("class_staff").insert(rows);
      if (error) throw error;
    }
  };

  try {
    switch (b.action) {
      case "create": {
        const phone = digits(b.phone), password = pw(b.password), name = String(b.name ?? "").trim();
        if (!validPhone(phone)) return json({ error: "휴대폰 번호를 확인해 주세요" }, 400);
        if (password.length < 4) return json({ error: "비밀번호는 4자 이상이어야 해요" }, 400);
        // Auth는 6자 미만을 거부해서, 일단 긴 임의 비밀번호로 만들고 바로 진짜 비밀번호로 바꿔요
        const { data, error } = await admin.auth.admin.createUser({
          email: `${phone}@${LOGIN_DOMAIN}`, password: crypto.randomUUID(), email_confirm: true,
          user_metadata: { name, phone },
        });
        if (error) return json({ error: /already/i.test(error.message) ? "이미 등록된 번호예요" : error.message }, 400);
        const uid = data.user!.id;
        const { error: pwErr } = await admin.rpc("admin_set_password", { uid, pw: password });
        if (pwErr) { await admin.auth.admin.deleteUser(uid); throw pwErr; }
        const role = b.role === "admin" ? "admin" : "ta";
        await admin.from("profiles").upsert({ id: uid, name, phone, role, active: true });
        await setClasses(uid, b.classes);
        return json({ ok: true, user_id: uid });
      }
      case "password": {
        const password = pw(b.password);
        if (password.length < 4) return json({ error: "비밀번호는 4자 이상이어야 해요" }, 400);
        const { error } = await admin.rpc("admin_set_password", { uid: String(b.user_id), pw: password });
        if (error) throw error;
        return json({ ok: true });
      }
      case "active": {
        const uid = String(b.user_id), active = !!b.active;
        if (uid === who.user.id && !active) return json({ error: "본인 계정은 끌 수 없어요" }, 400);
        await admin.from("profiles").update({ active }).eq("id", uid);
        // 끈 계정은 로그인도 막아요 (약 100년)
        await admin.auth.admin.updateUserById(uid, { ban_duration: active ? "none" : "876000h" });
        return json({ ok: true });
      }
      case "classes": {
        await setClasses(String(b.user_id), b.classes);
        return json({ ok: true });
      }
      case "role": {
        const uid = String(b.user_id), role = b.role === "admin" ? "admin" : "ta";
        if (uid === who.user.id && role !== "admin") return json({ error: "본인의 관리자 권한은 뺄 수 없어요" }, 400);
        const { error } = await admin.from("profiles").update({ role }).eq("id", uid);
        if (error) throw error;
        return json({ ok: true });
      }
      case "delete": {
        const uid = String(b.user_id);
        if (uid === who.user.id) return json({ error: "본인 계정은 지울 수 없어요" }, 400);
        const { error } = await admin.auth.admin.deleteUser(uid);
        if (error) throw error;
        return json({ ok: true });
      }
      default:
        return json({ error: "알 수 없는 요청이에요" }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message ?? "처리하지 못했어요" }, 500);
  }
});
