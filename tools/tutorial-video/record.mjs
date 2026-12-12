// 조교 교육 영상 녹화: node record.mjs [id...]  (id 없으면 전부)
// 가짜 데이터로 앱을 띄워 각 대본(scripts.mjs)을 실제로 눌러 보며 화면을 찍고, ffmpeg로 mp4(1920x1080)를 만들어요.
import { mkdirSync, writeFileSync, rmSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openApp } from './env.mjs';
import { VIDEOS } from './scripts.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../tutorial/videos');
const TMP = process.env.VT_TMP || '/tmp/vt-frames';
const FPS = 30;
mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const plain = h => String(h || '').replace(/<[^>]+>/g, '').replace(/\s*[→·]\s*/g, ', ').replace(/…/g, '').trim();
const endDot = t => t && !/[.!?]$/.test(t) ? t + '.' : t;
const sayOf = s => endDot(s.say ?? (s.cap ? plain(s.cap) : null));
function narrate(texts) {   // 문장 → { 문장: { wav, secs } }
  const f = path.join(TMP, 'tts-in.json'); mkdirSync(TMP, { recursive: true }); writeFileSync(f, JSON.stringify(texts));
  return JSON.parse(execFileSync('python3', [path.join(HERE, 'tts.py'), 'synth', f, path.join(TMP, 'tts')], { maxBuffer: 1 << 26 }).toString());
}

async function record(v, idx) {
  const introSay = endDot(`${plain(v.title)}. ${plain(v.hook)}`), outroSay = v.outroSay || `이것만 기억하세요. ${v.recap.map(plain).join('. ')}.`;
  const VO = narrate([introSay, outroSay, ...v.steps.map(sayOf).filter(Boolean)]);
  const clips = []; let voEnd = 0;   // [시작 시각(ms, 벽시계), wav]
  const speak = t => { if (!t || !VO[t]) return; const now = Date.now(); clips.push([now, VO[t].wav]); voEnd = now + VO[t].secs * 1000; };
  const waitVoice = async (pad = 250) => { const ms = voEnd + pad - Date.now(); if (ms > 0) await sleep(ms); };
  const { browser, ctx, page } = await openApp({ theme: v.theme || 'light' });
  await page.addScriptTag({ content: readFileSync(path.join(HERE, 'overlay.js'), 'utf8') });
  if (v.start) { await page.evaluate(h => { location.hash = h; }, v.start); await sleep(1200); }
  if (v.setup) await v.setup(page);
  const V = (fn, ...a) => page.evaluate(([fn, a]) => window.__V[fn](...a), [fn, a]);
  const n = String(idx + 1).padStart(2, '0');
  // 제목 카드
  await V('card', `<div class="k"><i>조교 업무 ${n}</i>5CIENCE 운영실 · ${v.min || '1분'} 컷</div><h1>${v.title}</h1><p>${v.hook}</p><div class="logo">5CIENCE 오준석T</div>`);
  await sleep(500);
  // 녹화 시작
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', f => { frames.push({ t: f.metadata.timestamp, d: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now();
  await sleep(400); speak(introSay); await sleep(2200); await waitVoice(400);
  await V('card', null); await sleep(500);
  await V('chip', `<b>${v.title}</b>`);
  const total = v.steps.filter(s => s.cap).length; let k = 0;

  const box = async sel => { const l = page.locator(sel).first(); await l.waitFor({ state: 'visible', timeout: 8000 }); const b = await l.boundingBox(); return { l, b: { x: b.x, y: b.y, w: b.width, h: b.height } }; };
  const ensureVisible = async sel => {
    let { b } = await box(sel); b = await V('unz', b); const H = 720;
    if (b.y < 70 || b.y + b.h > H - 130) {
      if (await V('zoomed')) { await V('zoom', 1); await sleep(850); }
      await page.evaluate(([y]) => window.scrollBy({ top: y, behavior: 'smooth' }), [b.y + b.h / 2 - H * 0.42]); await sleep(700);
    }
  };
  for (const [si, s] of v.steps.entries()) {
    const next = v.steps[si + 1];
    if (s.cap !== undefined || s.say) await waitVoice();
    if (s.cap !== undefined) { k++; speak(sayOf(s)); await V('cap', s.cap, s.sub || ''); await V('chip', `<b>${v.title}</b> ${k} / ${total}`); await V('bar', k / total); }
    if (s.go) { await V('zoom', 1); await page.evaluate(h => { location.hash = h; }, s.go); await sleep(s.wait ?? 1200); continue; }
    if (s.zoomOut) { await V('zoom', 1); await sleep(850); }
    const sel = s.click || s.spot || s.type || s.hover;
    if (sel) {
      await ensureVisible(sel);
      let { l, b } = await box(sel);
      if (s.zoom) { const u = await V('unz', b); await V('zoom', s.zoom, u.x + u.w / 2, u.y + u.h / 2); await sleep(900); ({ l, b } = await box(sel)); }
      else if (await V('zoomed')) { await V('zoom', 1); await sleep(850); ({ l, b } = await box(sel)); }
      if (!s.noSpot) await V('spot', b, s.pad ?? 8);
      const x = b.x + Math.min(b.w / 2, s.atX ?? b.w / 2), y = b.y + b.h / 2;
      await V('cursor', x, y, s.fast ? 450 : 750); await sleep(s.fast ? 500 : 850);
      if (s.click) {
        await V('press', true); await V('ripple', x, y); await sleep(110);
        await page.mouse.click(x, y); await V('press', false);
      } else if (s.type) {
        await V('press', true); await V('ripple', x, y); await page.mouse.click(x, y); await V('press', false);
        if (s.clear) { await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); }
        await page.keyboard.type(s.text, { delay: s.delay || 70 });
      }
      await sleep(s.wait ?? 1100);
      if (!s.keepSpot) await V('spot', null);
      if (s.zoom && !(next && next.zoom)) { await V('zoom', 1); await sleep(800); }
    } else if (s.do) { await s.do(page, V); }
    if (s.hold) await sleep(s.hold);
    if (s.after) await s.after(page, V);
  }
  await waitVoice(400);
  await V('zoom', 1); await V('spot', null); await V('cap', null); await V('chip', null); await sleep(400);
  // 마무리 카드
  await V('card', `<div class="k"><i>정리</i>${v.title}</div><h1>이것만 <em>기억!</em></h1><ul>${v.recap.map(x => `<li>${x}</li>`).join('')}</ul><div class="logo">5CIENCE 오준석T · 튜토리얼 탭에서 다시 볼 수 있어요</div>`);
  await sleep(600); speak(outroSay); await sleep(1800 + v.recap.length * 900); await waitVoice(900);
  const tEnd = Date.now();
  await cdp.send('Page.stopScreencast');
  await sleep(300);
  await browser.close();

  // 프레임 → mp4 (프레임 시각 그대로)
  const dir = path.join(TMP, v.id); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const list = []; const last = frames.length - 1;
  frames.forEach((f, i) => { const fn = `f${String(i).padStart(5, '0')}.jpg`; writeFileSync(path.join(dir, fn), Buffer.from(f.d, 'base64'));
    const dur = i < last ? frames[i + 1].t - f.t : Math.max(0.5, (tEnd - t0) / 1000 - (f.t - frames[0].t)); list.push(`file '${fn}'\nduration ${dur.toFixed(4)}`); });
  list.push(`file 'f${String(last).padStart(5, '0')}.jpg'`);
  writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
  const mp4 = path.join(OUT, `${v.id}.mp4`), poster = path.join(OUT, `${v.id}.jpg`);
  const vt0 = frames[0].t * 1000, vsecs = (tEnd - vt0) / 1000;
  writeFileSync(path.join(dir, 'mix.json'), JSON.stringify({ secs: vsecs, clips: clips.map(([t, w]) => [(t - vt0) / 1000, w]) }));
  execFileSync('python3', [path.join(HERE, 'tts.py'), 'mix', path.join(dir, 'mix.json'), path.join(dir, 'voice.wav')]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-i', path.join(dir, 'voice.wav'), '-vf', `fps=${FPS},scale=1920:1080:flags=lanczos,format=yuv420p`, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-tune', 'stillimage', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1.5', '-i', mp4, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', poster]);
  const secs = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).toString().trim();
  console.log(`${v.id}: ${frames.length} frames, ${secs.toFixed(1)}s, ${(statSync(mp4).size / 1e6).toFixed(1)}MB`);
  return { id: v.id, title: v.title, hook: v.hook, secs: Math.round(secs) };
}

const want = process.argv.slice(2);
const done = [];
for (const [i, v] of VIDEOS.entries()) { if (want.length && !want.includes(v.id)) continue; done.push(await record(v, i)); }
// 목록 파일(앱이 읽음): 기존 목록과 합쳐요
const listFile = path.join(OUT, 'index.json');
let prev = []; try { prev = JSON.parse(readFileSync(listFile, 'utf8')).videos || []; } catch {}
const byId = Object.fromEntries(prev.map(x => [x.id, x])); done.forEach(x => byId[x.id] = x);
writeFileSync(listFile, JSON.stringify({ videos: VIDEOS.map(v => byId[v.id]).filter(Boolean) }, null, 1));
