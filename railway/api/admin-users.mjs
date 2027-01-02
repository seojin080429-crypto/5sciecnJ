// 조교·관리자 계정 관리 (관리자 전용). 예전 Supabase Edge Function supabase/functions/admin-users 를 옮긴 것.
// 요청·응답 모양은 그대로라 화면 코드는 바꾸지 않아요.
//   { action: "create",   phone, password?(비우면 1234), name, role?: "ta"|"admin", classes?: string[] }
//   { action: "password", user_id, password? }
//   { action: "active",   user_id, active }
//   { action: "classes",  user_id, classes }
//   { action: "role",     user_id, role }
//   { action: "delete",   user_id }
const LOGIN_DOMAIN = 'ta.example.com'; // 화면(index.html)의 LOGIN_DOMAIN 과 같아야 해요
const DEFAULT_PASSWORD = '1234';
const digits = p => String(p ?? '').replace(/\D/g, '');
const pw = v => String(v ?? '').trim() || DEFAULT_PASSWORD;
const validPhone = d => /^01\d{8,9}$/.test(d);
const out = (status, body) => ({ status, body });

class Api {
  constructor(cfg, serviceKey) { this.cfg = cfg; this.key = serviceKey; }
  async call(base, path, { method = 'GET', body, token = this.key, headers = {} } = {}) {
    const r = await fetch(base + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, apikey: token, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!r.ok) {
      const msg = data?.msg ?? data?.message ?? data?.error_description ?? data?.error ?? `HTTP ${r.status}`;
      throw Object.assign(new Error(msg), { status: r.status, data });
    }
    return data;
  }
  auth(path, o) { return this.call(this.cfg.authUrl, path, o); }
  rest(path, o) { return this.call(this.cfg.restUrl, path, o); }
  rpc(fn, args) { return this.rest(`/rpc/${fn}`, { method: 'POST', body: args }); }
}

export async function adminUsers({ token, body: b, cfg, serviceKey }) {
  const api = new Api(cfg, serviceKey);

  // 1) 호출한 사람 확인
  if (!token) return out(401, { error: '로그인이 필요해요' });
  let who;
  try { who = await api.auth('/user', { token }); } catch { return out(401, { error: '로그인이 만료됐어요' }); }
  const [me] = await api.rest(`/profiles?id=eq.${encodeURIComponent(who.id)}&select=role,active`);
  if (!me || me.role !== 'admin' || !me.active) return out(403, { error: '관리자만 할 수 있어요' });
  let must; try { must = await api.rest('/rpc/must_change_initial_password', { method: 'POST', body: {}, token }); } catch { return out(503, { error: '계정 상태를 확인하지 못했어요. 잠시 뒤 다시 해 주세요' }); }
  if (must === true) return out(403, { error: '새 비밀번호로 바꾼 뒤에 할 수 있어요' });

  const setClasses = async (uid, classes) => {
    if (!Array.isArray(classes)) return;
    await api.rest(`/class_staff?user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' });
    const rows = classes.map(c => ({ class_id: String(c), user_id: uid }));
    if (rows.length) await api.rest('/class_staff', { method: 'POST', body: rows });
  };

  try {
    switch (b?.action) {
      case 'create': {
        const phone = digits(b.phone), password = pw(b.password), name = String(b.name ?? '').trim();
        if (!validPhone(phone)) return out(400, { error: '휴대폰 번호를 확인해 주세요' });
        if (password.length < 4) return out(400, { error: '비밀번호는 4자 이상이어야 해요' });
        // 로그인 서버는 6자 미만을 거부해서, 긴 임의 비밀번호로 만들고 바로 진짜 비밀번호로 바꿔요
        let user;
        try {
          user = await api.auth('/admin/users', { method: 'POST', body: {
            email: `${phone}@${LOGIN_DOMAIN}`, password: crypto.randomUUID(), email_confirm: true,
            user_metadata: { name, phone },
          } });
        } catch (e) {
          return out(400, { error: /already|exists|registered/i.test(e.message) ? '이미 등록된 번호예요' : e.message });
        }
        const uid = user.id;
        try { await api.rpc('admin_set_password', { uid, pw: password }); }
        catch (e) { await api.auth(`/admin/users/${uid}`, { method: 'DELETE' }).catch(() => {}); throw e; }
        const role = b.role === 'admin' ? 'admin' : 'ta';
        await api.rest('/profiles', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
          body: { id: uid, name, phone, role, active: true } });
        await setClasses(uid, b.classes);
        return out(200, { ok: true, user_id: uid });
      }
      case 'password': {
        const password = pw(b.password);
        if (password.length < 4) return out(400, { error: '비밀번호는 4자 이상이어야 해요' });
        await api.rpc('admin_set_password', { uid: String(b.user_id), pw: password });
        return out(200, { ok: true });
      }
      case 'active': {
        const uid = String(b.user_id), active = !!b.active;
        if (uid === who.id && !active) return out(400, { error: '본인 계정은 끌 수 없어요' });
        await api.rest(`/profiles?id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: { active } });
        // 끈 계정은 로그인도 막아요 (약 100년)
        await api.auth(`/admin/users/${uid}`, { method: 'PUT', body: { ban_duration: active ? 'none' : '876000h' } });
        return out(200, { ok: true });
      }
      case 'classes':
        await setClasses(String(b.user_id), b.classes);
        return out(200, { ok: true });
      case 'role': {
        const uid = String(b.user_id), role = b.role === 'admin' ? 'admin' : 'ta';
        if (uid === who.id && role !== 'admin') return out(400, { error: '본인의 관리자 권한은 뺄 수 없어요' });
        await api.rest(`/profiles?id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: { role } });
        return out(200, { ok: true });
      }
      case 'delete': {
        const uid = String(b.user_id);
        if (uid === who.id) return out(400, { error: '본인 계정은 지울 수 없어요' });
        await api.auth(`/admin/users/${uid}`, { method: 'DELETE' });
        return out(200, { ok: true });
      }
      default:
        return out(400, { error: '알 수 없는 요청이에요' });
    }
  } catch (e) {
    return out(500, { error: e.message ?? '처리하지 못했어요' });
  }
}
