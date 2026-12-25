// 업데이트 실패 안내 시험(가짜 앱 명령): node tools/test-update-fail.mjs
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src = await readFile(new URL('../bank/core.js', import.meta.url), 'utf8');
const code = src.slice(src.indexOf('let UPD_AT = 0'), src.indexOf('/* ---------- 파일 고르기 (설치형'));
async function run(platform, answers, fail) {
  const calls = [], dialogs = [], btn = {}, el = { innerHTML: '', querySelector: () => btn };
  const ctx = vm.createContext({ console, Date, String, Promise, DESK: true, ME: {}, navigator: { platform }, window: { addEventListener() {} }, document: { addEventListener() {} }, $: () => el, esc: s => s, toast: t => calls.push(['toast', t]),
    dialog: async d => { dialogs.push(d); return answers.shift(); },
    invoke: async (c, a) => { calls.push([c, a]); if (c === 'app_update_check') return { version: '0.2.48', notes: '' }; if (c === 'app_update_install' && fail) throw '막았어요.\n\n(자세한 이유: x)'; } });
  vm.runInContext(code, ctx); await vm.runInContext('checkUpdate()', ctx); await btn.onclick();
  return { dialogs, opened: calls.filter(c => c[0] === 'open_external').map(c => c[1].url) };
}
let r = await run('MacIntel', [true, true], true);
assert.match(r.dialogs[1].text, /막았어요[\s\S]*자세한 이유[\s\S]*대치[\s\S]*그래도 열기/); assert.equal(r.dialogs[1].ok, '설치 파일 받기');
assert.deepEqual(r.opened, ['https://github.com/seojin080429-crypto/5sciecnJ/releases/download/bank-v0.2.48/5CIENCE-Bank_0.2.48_universal.dmg']);
r = await run('Win32', [true, true], true); assert.match(r.opened[0], /_0\.2\.48_x64-setup\.exe$/); assert.doesNotMatch(r.dialogs[1].text, /대치/);
r = await run('MacIntel', [true, null], true); assert.deepEqual(r.opened, []);
r = await run('MacIntel', [true], false); assert.equal(r.dialogs.length, 1);
console.log('업데이트 실패 안내 시험 모두 통과');
