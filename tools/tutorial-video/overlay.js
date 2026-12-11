/* 영상 위에 그리는 것들: 가짜 커서, 클릭 물결, 강조 테두리, 자막, 확대, 제목·마무리 카드.
   화면을 그리는 앱 코드는 건드리지 않고 body 맨 끝에 겹쳐 그려요(누르기는 통과). */
(() => {
  if (window.__V) return;
  const css = `
  #v-ov{position:fixed;inset:0;pointer-events:none;z-index:2147483000;font-family:'Pretendard Variable',Pretendard,sans-serif}
  #v-cur{position:fixed;left:0;top:0;width:34px;height:34px;transform:translate(640px,400px);transition:transform .7s cubic-bezier(.65,0,.25,1);filter:drop-shadow(0 3px 6px rgba(0,0,0,.35));z-index:5}
  #v-cur.press svg{transform:scale(.86);transform-origin:4px 3px}
  #v-cur svg{transition:transform .12s}
  .v-rip{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #ffb020;background:rgba(255,176,32,.25);animation:vrip .7s ease-out forwards;z-index:4}
  @keyframes vrip{to{transform:scale(5.5);opacity:0}}
  #v-spot{position:fixed;border-radius:12px;box-shadow:0 0 0 3px #ffb020,0 0 0 9999px rgba(3,7,16,.42);opacity:0;transition:all .45s cubic-bezier(.4,0,.2,1);z-index:2}
  #v-spot.on{opacity:1}
  #v-spot.on::after{content:'';position:absolute;inset:-3px;border-radius:14px;border:3px solid #ffb020;animation:vpulse 1.4s ease-out infinite}
  @keyframes vpulse{from{transform:scale(1);opacity:.9}to{transform:scale(1.08);opacity:0}}
  #v-cap{position:fixed;left:50%;bottom:34px;transform:translate(-50%,24px);max-width:1040px;padding:16px 30px 17px;border-radius:18px;background:rgba(3,7,16,.9);color:#fff;font-size:31px;font-weight:700;letter-spacing:-.02em;line-height:1.35;text-align:center;opacity:0;transition:opacity .25s,transform .35s cubic-bezier(.2,1.4,.4,1);box-shadow:0 10px 40px rgba(0,0,0,.35);z-index:6;word-break:keep-all}
  #v-cap.on{opacity:1;transform:translate(-50%,0)}
  #v-cap em{font-style:normal;color:#7fc8ff}
  #v-cap small{display:block;font-size:19px;font-weight:400;color:#cce9ff;margin-top:4px;letter-spacing:-.01em}
  #v-chip{position:fixed;left:50%;top:9px;transform:translateX(-50%);display:flex;gap:10px;align-items:center;padding:7px 16px;border-radius:999px;background:#ffb020;color:#030710;font:600 15px 'JetBrains Mono',monospace;z-index:6;opacity:0;transition:opacity .3s}
  #v-chip.on{opacity:1}
  #v-chip b{font-family:'Pretendard Variable',sans-serif;font-weight:800;font-size:16px}
  #v-bar{position:fixed;left:0;top:0;height:4px;background:#ffb020;width:0;transition:width .5s;z-index:7}
  #v-card{position:fixed;inset:0;background:radial-gradient(1200px 700px at 70% 20%,#0d2a4a 0,#030710 60%);color:#e5f4ff;display:flex;flex-direction:column;justify-content:center;padding:0 110px;opacity:0;transition:opacity .45s;z-index:9}
  #v-card.on{opacity:1}
  #v-card .k{font:500 20px 'JetBrains Mono',monospace;color:#7fc8ff;letter-spacing:.04em;margin-bottom:22px;display:flex;gap:14px;align-items:center}
  #v-card .k i{display:inline-block;padding:4px 12px;border-radius:999px;background:#ffb020;color:#030710;font-style:normal;font-weight:700}
  #v-card h1{font-size:92px;font-weight:800;letter-spacing:-.045em;line-height:1.05;margin:0;color:#fff}
  #v-card h1 em{font-style:normal;color:#7fc8ff}
  #v-card p{font-size:30px;font-weight:300;color:#cce9ff;margin:26px 0 0;letter-spacing:-.02em}
  #v-card ul{list-style:none;padding:0;margin:34px 0 0;display:grid;gap:14px}
  #v-card li{font-size:30px;font-weight:500;color:#fff;display:flex;gap:16px;align-items:center;opacity:0;transform:translateY(14px);transition:all .45s}
  #v-card.on li{opacity:1;transform:none}
  #v-card li::before{content:'✓';display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#7fc8ff;color:#030710;font-weight:800;font-size:22px;flex:none}
  #v-card .logo{position:absolute;left:110px;bottom:56px;font:500 16px 'JetBrains Mono',monospace;color:#5f7f9c}
  #v-card h1,#v-card p,#v-card .k{transform:translateY(18px);transition:transform .6s cubic-bezier(.2,.9,.3,1)}
  #v-card.on h1,#v-card.on p,#v-card.on .k{transform:none}
  #app{transition:transform .8s cubic-bezier(.65,0,.25,1)}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const ov = document.createElement('div'); ov.id = 'v-ov';
  ov.innerHTML = `<div id="v-bar"></div><div id="v-spot"></div><div id="v-chip"></div><div id="v-cap"></div>
    <div id="v-cur"><svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 2.5l15 10.2-6.6 1.3 3.9 7.3-2.9 1.5-3.9-7.4L4.7 20z" fill="#fff" stroke="#030710" stroke-width="1.4" stroke-linejoin="round"/></svg></div>
    <div id="v-card"></div>`;
  document.body.appendChild(ov);
  const $ = id => document.getElementById(id);
  let cx = 640, cy = 400, Z = { s: 1, tx: 0, ty: 0 };
  window.__V = {
    cursor(x, y, ms = 700) { $('v-cur').style.transitionDuration = ms + 'ms'; $('v-cur').style.transform = `translate(${x - 4}px,${y - 3}px)`; cx = x; cy = y; },
    hideCursor(h) { $('v-cur').style.opacity = h ? 0 : 1; },
    press(on) { $('v-cur').classList.toggle('press', on); },
    ripple(x = cx, y = cy) { const r = document.createElement('div'); r.className = 'v-rip'; r.style.left = x + 'px'; r.style.top = y + 'px'; ov.appendChild(r); setTimeout(() => r.remove(), 800); },
    spot(r, pad = 8) { const s = $('v-spot'); if (!r) { s.classList.remove('on'); return; } Object.assign(s.style, { left: r.x - pad + 'px', top: r.y - pad + 'px', width: r.w + pad * 2 + 'px', height: r.h + pad * 2 + 'px' }); s.classList.add('on'); },
    cap(html, sub) { const c = $('v-cap'); if (!html) { c.classList.remove('on'); return; } c.classList.remove('on'); void c.offsetWidth; c.innerHTML = html + (sub ? `<small>${sub}</small>` : ''); c.classList.add('on'); },
    chip(html) { const c = $('v-chip'); if (!html) { c.classList.remove('on'); return; } c.innerHTML = html; c.classList.add('on'); },
    bar(p) { $('v-bar').style.width = (p * 100) + '%'; },
    card(html) { const c = $('v-card'); if (!html) { c.classList.remove('on'); return; } c.innerHTML = html; void c.offsetWidth; requestAnimationFrame(() => c.classList.add('on')); c.querySelectorAll('li').forEach((li, i) => li.style.transitionDelay = (0.35 + i * 0.25) + 's'); },
    // 확대: 화면 좌표 (x, y)를 중심으로 s배. 문서 스크롤 위치를 고려해요.
    zoom(s, x, y) { const a = document.getElementById('app'); if (!a) return; if (s <= 1) { a.style.transform = ''; Z = { s: 1, tx: 0, ty: 0 }; return; }
      const W = innerWidth, H = innerHeight; const tx = Math.min(Math.max(W / 2 - x * s, W - W * s), 0), ty = Math.min(Math.max(H / 2 - y * s, H - H * s), 0);
      a.style.transformOrigin = `0 ${scrollY}px`; a.style.transform = `translate(${tx}px,${ty}px) scale(${s})`; Z = { s, tx, ty }; },
    // 확대 전 좌표로 되돌리기
    unz(r) { return { x: (r.x - Z.tx) / Z.s, y: (r.y - Z.ty) / Z.s, w: r.w / Z.s, h: r.h / Z.s }; },
    zoomed() { return Z.s > 1; },
  };
})();
