// 같은 문자를 두 번 보내지 않게 (2027-01-01)
// 솔라피 답이 늦거나 앱과 연결이 끊기면 앱에는 실패로 보이지만 실제로는 갔을 수 있어요. 그 상태에서 다시 누르면 학부모가 같은 문자를 두 번 받아요.
// 그래서 사람(ref)·번호·내용이 모두 같은 요청은 잠깐 기억해 두고, 다시 오면 보내지 않고 처음 결과를 돌려줘요.
//   dup: true      → 이번에는 안 보냈고, 앞서 접수된 결과예요
//   unknown: true  → 보냈는지 서버도 몰라요 (솔라피 답을 못 받음)
// 거절이 분명한 것은 바로 잊어서 고친 뒤 다시 보낼 수 있어요. 서버가 다시 켜지면 기억이 없어져요(앱이 따로 한 번 더 물어봐요).
import { createHash } from 'node:crypto';

const MIN = 60_000;
export const OK_KEEP = 10 * MIN, UNKNOWN_KEEP = 30 * MIN;
const sorted = o => Object.entries(o || {}).map(([k, v]) => [k, String(v ?? '')]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
export const fingerprint = (channel, m, scheduledDate) => createHash('sha256').update(JSON.stringify([
  channel, String(m?.ref ?? ''), String(m?.to ?? '').replace(/\D/g, ''), m?.templateId || '', sorted(m?.variables), String(m?.text ?? '').trim(), m?.subject || '', scheduledDate || '',
])).digest('base64url');

export function makeSendOnce(send, now = Date.now) {
  const seen = new Map();   // 지문 → { state: 'sending' | 'ok' | 'unknown', until, messageId, groupId }
  async function sendOnce(body) {
    for (const [k, v] of seen) if (v.until < now()) seen.delete(k);
    const list = Array.isArray(body?.messages) ? body.messages : [];
    const channel = body?.channel === 'sms' ? 'sms' : 'ata';
    const fresh = [], mine = new Map(), dups = [];
    list.forEach((m, i) => {
      const ref = String(m?.ref ?? i).slice(0, 100), fp = fingerprint(channel, { ...m, ref }, body.scheduledDate), old = seen.get(fp);
      if (!old) { seen.set(fp, { state: 'sending', until: now() + UNKNOWN_KEEP }); mine.set(ref, fp); fresh.push({ ...m, ref }); return; }
      dups.push(old.state === 'ok'
        ? { ref, ok: true, dup: true, messageId: old.messageId, groupId: old.groupId, statusCode: '2000', statusMessage: '조금 전에 보낸 것과 같아서 다시 보내지 않았어요' }
        : { ref, ok: false, unknown: true, statusMessage: '조금 전에 보낸 것의 결과를 아직 몰라서 다시 보내지 않았어요. 솔라피 발송 내역을 확인해 주세요' });
    });
    if (list.length && !fresh.length) return { groupId: null, channel, results: dups, count: count(dups) };
    let r;
    try { r = await send(list.length ? { ...body, messages: fresh } : body); }
    catch (e) {
      for (const fp of mine.values()) if (e.unknown) seen.set(fp, { state: 'unknown', until: now() + UNKNOWN_KEEP }); else seen.delete(fp);
      throw e;
    }
    for (const x of r.results || []) {
      const fp = mine.get(String(x.ref)); if (!fp) continue;
      if (x.ok) seen.set(fp, { state: 'ok', until: now() + OK_KEEP, messageId: x.messageId, groupId: r.groupId });
      else if (x.unknown) seen.set(fp, { state: 'unknown', until: now() + UNKNOWN_KEEP });
      else seen.delete(fp);
    }
    const results = [...(r.results || []), ...dups];
    return { ...r, results, count: count(results) };
  }
  /** 접수는 됐지만 결국 안 간 것: 기억을 지워서 바로 다시 보낼 수 있게 해요 */
  sendOnce.forget = ids => { const gone = new Set(ids.filter(Boolean)); if (gone.size) for (const [k, v] of seen) if (gone.has(v.messageId)) seen.delete(k); };
  return sendOnce;
}
const count = l => ({ total: l.length, registered: l.filter(x => x.ok).length, failed: l.filter(x => !x.ok).length });
