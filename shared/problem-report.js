/* 5CIENCE '문제 보내기' (운영실 앱·문제은행 앱 공용, 정서진 요청 2026-12-12)
   버튼을 누르면 지금 화면 사진 + 화면 위치·앱 버전·OS + 최근 오류 기록 + 한 줄 설명을
   DB 표 public.problem_reports(052)에 저장해요. 받은 문제는 운영실 '관리자 → 받은 문제'에서 관리자만 봐요.

   쓰는 법 (앱마다 한 번):
     ProblemReport.setup({ app: 'ops'|'bank', sb, version: () => '0.1.77', who: () => '이름', toast })
     ProblemReport.open()   // 버튼에서
   화면 사진은 modern-screenshot(같은 폴더, MIT)으로 만들어요. 못 만들면 사진 없이 보내거나 붙여넣은 사진으로 보내요.
   이 파일은 다른 스크립트보다 먼저 불러야 처음 나는 오류까지 기록돼요. */
(function () {
  'use strict';
  if (window.ProblemReport) return;
  const HERE = (document.currentScript && document.currentScript.src) || '';
  const LOG = [], MAX = 60;
  const clip = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s; };
  const now = () => new Date().toISOString();
  function push(kind, msg, more) {
    msg = clip(msg, 1200); if (!msg) return;
    const last = LOG[LOG.length - 1];
    if (last && last.kind === kind && last.msg === msg) { last.n = (last.n || 1) + 1; last.t = now(); return; }
    LOG.push(Object.assign({ t: now(), kind, msg }, more || {}));
    if (LOG.length > MAX) LOG.shift();
  }
  const errText = e => e == null ? '' : typeof e === 'string' ? e : (e.message || e.error_description || e.msg || (() => { try { return JSON.stringify(e); } catch { return String(e); } })());
  const stackOf = e => e && e.stack ? clip(String(e.stack).split('\n').slice(0, 6).join('\n'), 1200) : '';

  /* ---------- 오류 모으기 ---------- */
  window.addEventListener('error', e => {
    if (e.target && e.target !== window && (e.target.src || e.target.href)) { push('load', '불러오지 못함: ' + clip(e.target.src || e.target.href, 200)); return; }
    push('error', e.message || errText(e.error), { at: e.filename ? `${String(e.filename).split('/').pop()}:${e.lineno}:${e.colno}` : '', stack: stackOf(e.error) });
  }, true);
  window.addEventListener('unhandledrejection', e => push('promise', errText(e.reason), { stack: stackOf(e.reason) }));
  for (const lv of ['error', 'warn']) {
    const orig = console[lv];
    console[lv] = function (...a) { try { push(lv === 'error' ? 'console' : 'warn', a.map(errText).join(' ')); } catch {} return orig.apply(this, a); };
  }
  // 서버 요청 실패(4xx·5xx·연결 끊김). 주소는 ?앞까지만(토큰·검색어 빼고)
  if (window.fetch) {
    const of = window.fetch;
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = (init && init.method) || (input && input.method) || 'GET';
      const short = () => { try { const u = new URL(url, location.href); return u.host + u.pathname; } catch { return clip(url.split('?')[0], 160); } };
      return of.apply(this, arguments).then(r => {
        if (r.status >= 400 && !/\/problem_reports/.test(url)) {
          const c = r.clone();
          c.text().then(t => push('http', `${method} ${short()} → ${r.status} ${clip(t, 300)}`)).catch(() => push('http', `${method} ${short()} → ${r.status}`));
        }
        return r;
      }, e => { push('http', `${method} ${short()} → 연결 실패 ${errText(e)}`); throw e; });
    };
  }
  // 화면 이동과 앱이 띄운 알림(toast) 글자도 남겨요: "저장하지 못했어요" 같은 안내가 단서가 돼요
  window.addEventListener('hashchange', () => push('nav', location.hash || '#'));
  const watchToasts = () => {
    if (!document.body) return;
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('toast') && !n.closest('.pr-veil')) push('toast', n.textContent); })
      .observe(document.body, { childList: true });
  };
  if (document.body) watchToasts(); else document.addEventListener('DOMContentLoaded', watchToasts);

  /* ---------- 환경 ---------- */
  function osName() {
    const ua = navigator.userAgent || '';
    let m;
    if ((m = /Windows NT ([\d.]+)/.exec(ua))) return 'Windows ' + ({ '10.0': '10/11', '6.3': '8.1', '6.1': '7' }[m[1]] || m[1]);
    if ((m = /Mac OS X ([\d_]+)/.exec(ua))) return 'macOS ' + m[1].replace(/_/g, '.');
    if (/Android/.test(ua)) return 'Android';
    if (/iPhone|iPad/.test(ua)) return 'iOS';
    if (/Linux/.test(ua)) return 'Linux';
    return clip(navigator.platform || '알 수 없음', 40);
  }
  function engine() {
    const ua = navigator.userAgent || '', m = /Edg\/([\d.]+)/.exec(ua) || /Chrome\/([\d.]+)/.exec(ua) || /Version\/([\d.]+).*Safari/.exec(ua);
    const desk = !!(window.__TAURI__ || window.__TAURI_INTERNALS__);
    return (desk ? '설치 앱' : '웹') + (m ? ` · ${/Edg\//.test(ua) ? 'WebView2/Edge' : /Chrome\//.test(ua) ? 'Chromium' : 'WebKit'} ${m[1].split('.')[0]}` : '');
  }

  /* ---------- 화면 사진 ---------- */
  let libP = null;
  function loadLib() {
    if (window.modernScreenshot) return Promise.resolve(window.modernScreenshot);
    if (libP) return libP;
    libP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = HERE ? new URL('modern-screenshot.js', HERE).href : 'shared/modern-screenshot.js';
      s.onload = () => window.modernScreenshot ? res(window.modernScreenshot) : rej(new Error('사진 도구를 못 읽었어요'));
      s.onerror = () => { libP = null; rej(new Error('사진 도구를 불러오지 못했어요')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('화면 사진이 너무 오래 걸려요')), ms))]);
  async function capture() {
    const ms = await loadLib();
    const W = innerWidth, H = innerHeight, sy = scrollY || document.documentElement.scrollTop || 0;
    // 안쪽에서 스크롤된 칸(문제은행 본문 등)은 사진에서도 같은 위치가 보이게 표시해 둬요
    const marked = [];
    document.querySelectorAll('body *').forEach(el => { if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight) { el.setAttribute('data-pr-st', String(el.scrollTop)); marked.push(el); } });
    const bg = getComputedStyle(document.body).backgroundColor;
    const docBg = getComputedStyle(document.documentElement).backgroundColor;
    const pick = c => c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent' ? c : null;
    const scale = Math.min(window.devicePixelRatio || 1, 1600 / Math.max(W, 1));
    try {
      const canvas = await withTimeout(ms.domToCanvas(document.documentElement, {
        width: W, height: Math.max(document.documentElement.scrollHeight, H), scale,
        backgroundColor: pick(bg) || pick(docBg) || '#ffffff',
        timeout: 4000,
        // data-secret(조교 계좌번호·주민번호가 보이는 자리)은 사진에서 빼요
        filter: n => !(n.nodeType === 1 && (n.classList.contains('pr-veil') || n.classList.contains('toast') || n.hasAttribute('data-secret'))),
        fetch: { placeholderImage: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAIBRAA7' },
        onCloneEachNode: c => {
          if (c.nodeType !== 1 || !c.hasAttribute('data-pr-st')) return;
          const st = Number(c.getAttribute('data-pr-st')) || 0; c.removeAttribute('data-pr-st'); c.style.overflow = 'hidden';
          for (const ch of c.children) ch.style.transform = `translateY(${-st}px)` + (ch.style.transform ? ' ' + ch.style.transform : '');
        },
      }), 15000);
      // 지금 보이는 부분만 잘라요
      const out = document.createElement('canvas');
      out.width = Math.round(W * scale); out.height = Math.round(H * scale);
      const g = out.getContext('2d');
      g.fillStyle = pick(bg) || pick(docBg) || '#ffffff'; g.fillRect(0, 0, out.width, out.height);
      g.drawImage(canvas, 0, Math.round(sy * scale), out.width, out.height, 0, 0, out.width, out.height);
      return shrink(out);
    } finally { marked.forEach(el => el.removeAttribute('data-pr-st')); }
  }
  // 사진은 JPEG로, 2.5MB(글자 수) 넘으면 더 줄여요
  function shrink(canvas) {
    let q = 0.82, url = canvas.toDataURL('image/jpeg', q);
    while (url.length > 2500000 && q > 0.4) { q -= 0.15; url = canvas.toDataURL('image/jpeg', q); }
    if (url.length > 2500000) {
      const c = document.createElement('canvas'); c.width = Math.round(canvas.width / 2); c.height = Math.round(canvas.height / 2);
      c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', 0.7);
    }
    return url;
  }
  function fileToJpeg(file) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, 1800 / Math.max(img.width, 1)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(shrink(c)); };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('사진을 읽지 못했어요')); };
      img.src = u;
    });
  }

  /* ---------- 창 ---------- */
  const CSS = `
.pr-veil{position:fixed;inset:0;z-index:2147483000;background:rgba(3,7,16,.5);display:grid;place-items:center;padding:16px;font-family:var(--font,var(--qb-font,system-ui,sans-serif))}
.pr-card{--pr-bg:#fff;--pr-ink:#030710;--pr-ink2:#5d6470;--pr-line:#dde5ec;--pr-soft:#f3f8fc;--pr-acc:var(--accent,var(--qb-color-primary,#006ddd));--pr-on:#fff;--pr-bad:#d4351c;
 width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;background:var(--pr-bg);color:var(--pr-ink);border:1px solid var(--pr-line);border-radius:16px;padding:20px 20px 16px;box-shadow:0 18px 50px rgba(0,0,0,.25);font-size:14px;line-height:1.5}
:root[data-theme=dark] .pr-card{--pr-bg:#0b1018;--pr-ink:#cce9ff;--pr-ink2:#93a1b3;--pr-line:#22304a;--pr-soft:#0e1628;--pr-acc:var(--accent,#7fc8ff);--pr-on:#030710;--pr-bad:#ff7b7b}
.pr-card h3{margin:0 0 4px;font-size:18px;font-weight:650;letter-spacing:-.2px}
.pr-card p{margin:0}.pr-sub{color:var(--pr-ink2);font-size:13px}
.pr-shot{margin:14px 0 6px;border:1px solid var(--pr-line);border-radius:10px;background:var(--pr-soft);min-height:84px;display:grid;place-items:center;overflow:hidden;position:relative}
.pr-shot img{display:block;width:100%;height:auto;max-height:260px;object-fit:contain}
.pr-shot .pr-wait,.pr-shot .pr-none{color:var(--pr-ink2);font-size:13px;padding:22px;text-align:center}
.pr-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pr-chk{display:flex;gap:6px;align-items:center;font-size:13px;cursor:pointer}.pr-chk input{accent-color:var(--pr-acc);width:16px;height:16px}
.pr-link{background:none;border:0;padding:0;color:var(--pr-acc);font:inherit;font-size:13px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.pr-note{color:var(--pr-ink2);font-size:12px;margin-top:2px}
.pr-card label.pr-f{display:block;margin-top:14px;font-size:13px;font-weight:600}
.pr-card textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;min-height:76px;resize:vertical;border:1px solid var(--pr-line);border-radius:8px;padding:9px 10px;background:var(--pr-bg);color:var(--pr-ink);font:inherit;font-size:14px}
.pr-card textarea:focus{outline:2px solid var(--pr-acc);outline-offset:0;border-color:transparent}
.pr-card details{margin-top:12px;font-size:13px}.pr-card summary{cursor:pointer;color:var(--pr-ink2)}
.pr-meta{margin-top:8px;padding:10px;border-radius:8px;background:var(--pr-soft);font:12px/1.55 var(--mono,ui-monospace,Menlo,Consolas,monospace);white-space:pre-wrap;word-break:break-all;max-height:180px;overflow:auto}
.pr-bar{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
.pr-btn{height:36px;padding:0 16px;border-radius:999px;border:1px solid var(--pr-line);background:transparent;color:var(--pr-ink);font:inherit;font-weight:600;cursor:pointer}
.pr-btn.pr-go{background:var(--pr-acc);border-color:var(--pr-acc);color:var(--pr-on)}.pr-btn:disabled{opacity:.55;cursor:default}
.pr-err{color:var(--pr-bad);font-size:13px;margin-top:8px;min-height:1em}`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CFG = { app: 'ops', sb: null, version: () => '', who: () => '', toast: null };
  let busy = false;
  async function putShot(dataUrl) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl || ''); if (!m) return null;
    const base = CFG.apiUrl || CFG.sb.supabaseUrl || String(CFG.sb.rest?.url || '').replace(/\/rest\/v1\/?$/, '');
    const tok = (await CFG.sb.auth.getSession()).data.session?.access_token;
    const r = await fetch(base + '/files', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
      body: JSON.stringify({ kind: 'report', mime: m[1], data: m[2], name: `${new Date().toISOString().slice(0, 10)}_${CFG.app}.${m[1] === 'image/png' ? 'png' : 'jpg'}` }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || 'HTTP ' + r.status);
    return j.url;
  }

  function metaText(info, errs) {
    const lines = [`화면: ${info.route}`, `앱: ${info.app === 'bank' ? '문제은행' : '운영실'} v${info.app_version || '?'} (${info.engine})`, `OS: ${info.os} · 창 ${info.screen}`];
    lines.push(errs.length ? `\n최근 기록 ${errs.length}개:` : '\n최근 오류 기록 없음');
    for (const e of errs.slice(-12)) lines.push(`- [${e.kind}] ${e.t.slice(11, 19)} ${e.msg}${e.n ? ` (×${e.n})` : ''}`);
    return lines.join('\n');
  }

  async function open() {
    if (busy || document.querySelector('.pr-veil')) return;
    busy = true;
    const info = {
      app: CFG.app, route: clip((location.hash || '#home') + (CFG.where ? ' · ' + CFG.where() : ''), 480),
      os: osName(), engine: engine(), screen: `${innerWidth}×${innerHeight}${devicePixelRatio && devicePixelRatio !== 1 ? ' @' + devicePixelRatio + 'x' : ''}`,
      app_version: '',
    };
    try { info.app_version = clip(await CFG.version(), 40); } catch {}
    // 창을 띄우기 전에 사진부터(창이 찍히지 않게). 사진 만드는 동안 창은 '만드는 중'으로
    const shotP = capture().catch(e => { push('warn', '화면 사진 실패: ' + errText(e)); return null; });
    if (!document.getElementById('pr-css')) { const st = document.createElement('style'); st.id = 'pr-css'; st.textContent = CSS; document.head.appendChild(st); }
    const errs = LOG.filter(e => e.kind !== 'nav').map(e => Object.assign({}, e));
    const navs = LOG.filter(e => e.kind === 'nav').slice(-6).map(e => e.msg);
    const v = document.createElement('div'); v.className = 'pr-veil';
    v.innerHTML = `<form class="pr-card" role="dialog" aria-modal="true" aria-label="문제 보내기">
      <h3>문제 보내기</h3><p class="pr-sub">지금 화면 사진과 최근 오류 기록이 관리자에게 바로 가요. 캡처해서 따로 보낼 필요 없어요.</p>
      <div class="pr-shot" id="pr-shot"><p class="pr-wait">화면 사진 만드는 중…</p></div>
      <div class="pr-row" style="justify-content:space-between"><label class="pr-chk"><input type="checkbox" id="pr-use" checked> 화면 사진 같이 보내기</label>
        <span class="pr-row"><button type="button" class="pr-link" id="pr-file">다른 사진 고르기</button></span></div>
      <p class="pr-note">학생 이름 등이 찍힐 수 있어요. 받은 문제는 관리자만 볼 수 있어요. 직접 찍은 사진은 이 창에서 붙여넣기(⌘V·Ctrl+V)해도 돼요.</p>
      <label class="pr-f" for="pr-text">무엇이 문제였나요?</label>
      <textarea id="pr-text" maxlength="3000" placeholder="예: 출결 저장을 누르면 아무 반응이 없어요 / 학생 목록이 안 떠요"></textarea>
      <details><summary>같이 가는 정보 보기</summary><div class="pr-meta">${esc(metaText(info, errs))}</div></details>
      <p class="pr-err" id="pr-err" role="alert"></p>
      <div class="pr-bar"><button type="button" class="pr-btn" data-x>취소</button><button class="pr-btn pr-go" id="pr-go">보내기</button></div>
      <input type="file" id="pr-pick" accept="image/*" hidden></form>`;
    document.body.appendChild(v);
    const $ = s => v.querySelector(s), shotBox = $('#pr-shot'), use = $('#pr-use'), err = $('#pr-err');
    let shot = null;
    const showShot = url => { shot = url; shotBox.innerHTML = url ? `<img alt="보낼 화면 사진" src="${url}">` : '<p class="pr-none">화면 사진을 만들지 못했어요. 사진 없이 보내거나, 직접 찍은 사진을 붙여넣어 주세요.</p>'; use.checked = !!url; use.disabled = !url; };
    shotP.then(u => { if (v.isConnected && shot === null) showShot(u); });
    const close = () => { v.remove(); document.removeEventListener('keydown', onKey, true); busy = false; };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    v.addEventListener('click', e => { if (e.target === v || e.target.closest('[data-x]')) close(); });
    const takeFile = async f => { if (!f || !/^image\//.test(f.type)) return; try { showShot(await fileToJpeg(f)); err.textContent = ''; } catch (x) { err.textContent = x.message; } };
    $('#pr-file').onclick = () => $('#pr-pick').click();
    $('#pr-pick').onchange = e => takeFile(e.target.files[0]);
    v.addEventListener('paste', e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (it) { e.preventDefault(); takeFile(it.getAsFile()); } });
    v.addEventListener('dragover', e => e.preventDefault());
    v.addEventListener('drop', e => { const f = e.dataTransfer?.files?.[0]; if (f) { e.preventDefault(); takeFile(f); } });
    setTimeout(() => $('#pr-text').focus(), 30);
    $('form').addEventListener('submit', async e => {
      e.preventDefault();
      const go = $('#pr-go'), note = $('#pr-text').value.trim();
      if (!note && !errs.length) { err.textContent = '무엇이 문제였는지 한 줄만 적어 주세요.'; $('#pr-text').focus(); return; }
      if (!CFG.sb) { err.textContent = '로그인한 뒤에 보낼 수 있어요.'; return; }
      go.disabled = true; go.textContent = '보내는 중…'; err.textContent = '';
      if (shot === null && use.checked !== false) { const u = await shotP; if (shot === null) showShot(u); }
      // 화면 사진은 Drive(학원 계정 'DB 파일/문제 보내기 사진')에만 두고 DB엔 주소만 (정서진 2026-12-18)
      let shotUrl = null;
      if (use.checked && shot) {
        try { shotUrl = await putShot(shot); }
        catch (x) { errs.push({ t: now(), kind: 'error', msg: '화면 사진을 Drive에 올리지 못해 사진 없이 보냈어요: ' + clip(errText(x), 200) }); }
      }
      const row = {
        app: info.app, app_version: info.app_version, os: clip(`${info.os} · ${info.engine}`, 120), route: info.route, screen: info.screen,
        note: clip(note, 3000), errors: errs.slice(-40).concat(navs.length ? [{ t: now(), kind: 'nav', msg: '최근 이동: ' + navs.join(' → ') }] : []),
        screenshot: shotUrl,
      };
      try {
        const { error } = await CFG.sb.from('problem_reports').insert(row);
        if (error) throw error;
        close();
        (CFG.toast || (t => alert(t)))('보냈어요. 확인하고 고칠게요!');
      } catch (x) {
        const m = errText(x);
        err.textContent = /problem_reports|relation|schema cache|404/.test(m) ? '서버가 아직 준비 중이에요. 잠시 뒤 다시 보내 주세요.' : /row-level|permission|401|403|JWT/i.test(m) ? '로그인이 풀렸어요. 다시 로그인한 뒤 보내 주세요.' : /too large|413|length|check constraint/i.test(m) ? '사진이 너무 커요. "화면 사진 같이 보내기"를 끄고 보내 주세요.' : '보내지 못했어요: ' + clip(m, 160);
        go.disabled = false; go.textContent = '다시 보내기';
      }
    });
  }

  window.ProblemReport = {
    setup(o) { Object.assign(CFG, o || {}); },
    open,
    log: (msg, kind) => push(kind || 'app', msg),
    _log: LOG, _capture: capture,
  };
})();
