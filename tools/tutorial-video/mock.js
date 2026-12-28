/* 조교 교육 영상용 가짜 서버 (실제 학생·조교 정보 없음)
   Playwright addInitScript로 index.html보다 먼저 넣어요. window.supabase.createClient를 메모리 DB로 바꿔요. */
(() => {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const T0 = new Date(); T0.setHours(12, 0, 0, 0);
  const day = n => { const d = new Date(T0); d.setDate(d.getDate() + n); return ymd(d); };
  let seq = 1; const uid = () => '00000000-0000-4000-8000-' + String(seq++).padStart(12, '0');
  const ME_ID = 'aaaaaaaa-0000-4000-8000-000000000001', ADMIN_ID = 'aaaaaaaa-0000-4000-8000-000000000002';
  const ROLE = window.__MOCK_ROLE || 'ta';

  const NAMES = ['김하늘', '이도윤', '박서연', '최지호', '정하린', '강민준', '윤서아', '임준우', '한지유', '오세린', '서예준', '신유나', '권도현', '황수아'];
  const db = {
    profiles: [
      { id: ME_ID, name: ROLE === 'ta' ? '김조교' : '관리자', role: ROLE, active: true, phone: '01000000000' },
      { id: ADMIN_ID, name: '박선생', role: 'admin', active: true, phone: '01000000001' },
    ],
    branches: [{ id: 'b1', name: '본관', sort: 0 }, { id: 'b2', name: '신관', sort: 1 }],
    classes: [
      { id: 'c1', branch_id: 'b1', name: '고1 화학 A반', subject: '통합과학', active: true, sort: 0, start_day: day(-21) },
      { id: 'c2', branch_id: 'b2', name: '고2 화학Ⅰ B반', subject: '화학Ⅰ', active: true, sort: 1, start_day: day(-23) },
    ],
    class_staff: [{ class_id: 'c1', user_id: ME_ID }, { class_id: 'c2', user_id: ME_ID }],
    students: [], enrollments: [], student_contacts: [],
    tests: [], rounds: [], results: [], attendance: [], homework_records: [], lesson_logs: [],
    clinic_sessions: [], clinic_bookings: [], todos: [], todo_checks: [], todo_templates: [], todo_gtasks: [],
    materials: [], staff_payroll: [], staff_memos: [], app_settings: [], message_log: [], monthly_reports: [],
    school_exam_scores: [], clinic_vote_auto: [], bank_questions: [], bank_notes: [],
  };
  NAMES.forEach((n, i) => {
    const id = uid(); db.students.push({ id, name: n, school: ['한빛고', '새솔고', '푸른고'][i % 3], grade: i < 8 ? '고1' : '고2', active: true, memo: '', created_at: day(-60) });
    db.enrollments.push({ class_id: i < 8 ? 'c1' : 'c2', student_id: id, created_at: day(-60) });
  });
  const stuOf = cid => db.enrollments.filter(e => e.class_id === cid).map(e => e.student_id);
  // 지난 주 기록 (출결·숙제·수업 기록)
  for (const c of db.classes) for (let w = 0; w < 3; w++) {
    const d = (() => { const x = new Date(c.start_day + 'T12:00:00'); x.setDate(x.getDate() + 7 * w); return ymd(x); })();
    stuOf(c.id).forEach((s, k) => {
      db.attendance.push({ class_id: c.id, student_id: s, day: d, week: w + 1, status: (k + w) % 7 === 3 ? 'late' : 'present', memo: null, updated_at: d });
      db.homework_records.push({ class_id: c.id, student_id: s, day: d, title: `${w + 1}주차 워크북`, completed: (k + w) % 5 !== 2, status: (k + w) % 5 === 2 ? 'poor' : 'good', updated_at: d });
    });
    db.lesson_logs.push({ class_id: c.id, day: d, week: w + 1, learned: `${w + 1}단원 개념 정리`, next_task: `${w + 2}주차 워크북 1~20번`, notice: '', test_level: 'normal', updated_at: d });
  }
  // 시험지
  const ans = n => Array.from({ length: n }, (_, i) => String(((i * 7) % 5) + 1));
  const t1 = { id: uid(), title: '4주차 주간 테스트', subject: '통합과학', choices: 5, answers: ans(20), points: null, units: null, created_at: day(-3) };
  const t2 = { id: uid(), title: '3주차 주간 테스트', subject: '통합과학', choices: 5, answers: ans(20), points: null, units: null, created_at: day(-10) };
  const t3 = { id: uid(), title: '화학Ⅰ 단원평가 2회', subject: '화학Ⅰ', choices: 5, answers: ans(15), points: null, units: null, created_at: day(-5) };
  db.tests.push(t1, t2, t3);
  const r0 = { id: uid(), class_id: 'c1', test_id: t2.id, round_no: 1, held_on: day(-7), created_at: day(-7) };
  db.rounds.push(r0);
  stuOf('c1').forEach((s, k) => { const a = t2.answers.map((x, i) => (i + k) % 6 === 0 ? String((+x % 5) + 1) : x); const c = a.filter((x, i) => x === t2.answers[i]).length; db.results.push({ round_id: r0.id, student_id: s, answers: a, correct: c, score: c * 5, absent: false, report_token: uid(), updated_at: day(-7) }); });
  // 자료
  const M = (title, category, subject, unit, week) => db.materials.push({ id: uid(), title, category, class_id: null, url: 'https://drive.google.com/file/d/example/view', note: '', week, subject, unit, unit_order: 1, file_name: title + '.pdf', file_size: 1200000, mime_type: 'application/pdf', created_at: day(-week), units: null, bundle_id: null, answer_key: null });
  M('4주차 주간지', '주간지', '통합과학', '물질의 규칙성', 4); M('4주차 워크북', '숙제', '통합과학', '물질의 규칙성', 4);
  M('4주차 주간지 해설', '답지', '통합과학', '물질의 규칙성', 4); M('3주차 주간지', '주간지', '통합과학', '원소의 생성', 3);
  M('화학Ⅰ 몰 개념 정리', '주간지', '화학Ⅰ', '몰', 2); M('화학 반응식 연습 문제', '숙제', '화학Ⅰ', '화학 반응식', 3);
  // 클리닉
  const cs = { id: uid(), class_id: 'c1', day: day(1), start_time: '18:00', end_time: '20:00', title: '주간 테스트 오답 클리닉', place: '본관 3강의실', capacity: 6, staff_name: '김조교', memo: '', created_at: day(-2) };
  const cs2 = { id: uid(), class_id: null, day: day(3), start_time: '14:00', end_time: '16:00', title: '보강', place: '신관 1강의실', capacity: 8, staff_name: '김조교', memo: '', created_at: day(-2) };
  db.clinic_sessions.push(cs, cs2);
  stuOf('c1').slice(0, 2).forEach(s => db.clinic_bookings.push({ session_id: cs.id, student_id: s, status: 'booked', note: '', created_at: day(-1), updated_at: day(-1) }));
  // 할 일 즐겨찾기
  db.todo_templates.push({ id: uid(), name: '수업관리 To-do', sort: 0, items: [{ title: '출석부 체크', auto: 'attend' }, { title: '숙제 검사', auto: 'homework' }, { title: '주간 테스트 채점', auto: 'grade' }, { title: '학부모 문자 발송', auto: 'message' }], updated_at: day(-30) });
  // 근무 기록
  db.staff_payroll.push({ id: uid(), user_id: ME_ID, day: day(-7), start_time: '13:00:00', end_time: '17:00:00', amount: null, note: '수업 보조', created_at: day(-7) }, { id: uid(), user_id: ME_ID, day: day(-5), start_time: '18:00:00', end_time: '20:00:00', amount: null, note: '클리닉', created_at: day(-5) });
  window.__MOCK_DB = db; window.__MOCK_DAY = day;

  const PK = { attendance: ['class_id', 'student_id', 'day'], homework_records: ['class_id', 'student_id', 'day', 'title'], results: ['round_id', 'student_id'], enrollments: ['class_id', 'student_id'], class_staff: ['class_id', 'user_id'], lesson_logs: ['class_id', 'day'], clinic_bookings: ['session_id', 'student_id'], todo_checks: ['todo_id', 'user_id'], app_settings: ['key'] };
  const pkOf = t => PK[t] || ['id'];
  const clone = x => JSON.parse(JSON.stringify(x));
  const val = v => v === 'true' ? true : v === 'false' ? false : v === 'null' ? null : v;
  const get = (row, col) => col.split('->>')[0].split('.').length > 1 ? undefined : row[col.split('->>')[0]];
  const cmp = (a, b) => a == null ? (b == null ? 0 : -1) : b == null ? 1 : a < b ? -1 : a > b ? 1 : 0;
  const singular = e => e === 'classes' ? 'class' : e.replace(/s$/, '');

  class Q {
    constructor(t) { this.t = t; this.op = 'select'; this.f = []; this.ord = []; this.lim = null; this.rng = null; this.one = null; this.ret = false; this.cols = '*'; this.opts = {}; }
    select(c = '*', o = {}) { if (this.op !== 'select') this.ret = true; this.cols = c; this.opts = o; return this; }
    insert(rows, o) { this.op = 'insert'; this.rows = [].concat(rows); return this; }
    upsert(rows, o = {}) { this.op = 'upsert'; this.rows = [].concat(rows); this.conf = o.onConflict ? o.onConflict.split(',').map(s => s.trim()) : null; this.ign = o.ignoreDuplicates; return this; }
    update(p) { this.op = 'update'; this.patch = p; return this; }
    delete() { this.op = 'delete'; return this; }
    _add(fn) { this.f.push(fn); return this; }
    eq(c, v) { return c.includes('.') ? this : this._add(r => String(get(r, c)) === String(v)); }
    neq(c, v) { return this._add(r => String(get(r, c)) !== String(v)); }
    gt(c, v) { return this._add(r => cmp(get(r, c), v) > 0); }
    gte(c, v) { return this._add(r => cmp(get(r, c), v) >= 0); }
    lt(c, v) { return this._add(r => cmp(get(r, c), v) < 0); }
    lte(c, v) { return this._add(r => cmp(get(r, c), v) <= 0); }
    in(c, vs) { const s = new Set((vs || []).map(String)); return this._add(r => s.has(String(get(r, c)))); }
    is(c, v) { return this._add(r => (get(r, c) ?? null) === v); }
    like(c, p) { const re = new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$'); return this._add(r => re.test(get(r, c) || '')); }
    ilike(c, p) { const re = new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$', 'i'); return this._add(r => re.test(get(r, c) || '')); }
    contains(c, v) { return this._add(r => { const x = get(r, c); return Array.isArray(v) ? Array.isArray(x) && v.every(y => x.includes(y)) : true; }); }
    match(o) { Object.entries(o).forEach(([k, v]) => this.eq(k, v)); return this; }
    not(c, op, v) { if (op === 'is') return this._add(r => (get(r, c) ?? null) !== val(v)); if (op === 'in') { const s = new Set(String(v).replace(/[()]/g, '').split(',')); return this._add(r => !s.has(String(get(r, c)))); } if (op === 'eq') return this.neq(c, v); return this; }
    or(s) { const parts = s.split(',').map(p => p.split('.')); return this._add(r => parts.some(([c, op, ...v]) => { v = v.join('.'); const x = get(r, c); return op === 'eq' ? String(x) === v : op === 'is' ? (x ?? null) === val(v) : op === 'gte' ? cmp(x, v) >= 0 : op === 'lte' ? cmp(x, v) <= 0 : op === 'gt' ? cmp(x, v) > 0 : op === 'lt' ? cmp(x, v) < 0 : true; })); }
    filter(c, op, v) { return this[op] ? this[op](c, v) : this; }
    order(c, o = {}) { if (!c.includes('.')) this.ord.push([c, o.ascending !== false]); return this; }
    limit(n) { this.lim = n; return this; }
    range(a, b) { this.rng = [a, b]; return this; }
    single() { this.one = 'single'; return this; }
    maybeSingle() { this.one = 'maybe'; return this; }
    abortSignal() { return this; } returns() { return this; } throwOnError() { return this; }
    _embed(rows) {
      const em = [...this.cols.matchAll(/(\w+)(?:!\w+)?\(([^()]*)\)/g)].map(m => m[1]);
      if (!em.length) return rows;
      return rows.map(r => { const o = { ...r }; em.forEach(e => { const fk = singular(e) + '_id'; const tbl = db[e] || []; o[e] = fk in r ? clone(tbl.find(x => x.id === r[fk]) || null) : clone(tbl.filter(x => String(x[singular(this.t) + '_id']) === String(r.id))); }); return o; });
    }
    _run() {
      const tbl = db[this.t] || (db[this.t] = []);
      const now = new Date().toISOString();
      const match = r => this.f.every(fn => fn(r));
      let out = [];
      if (this.op === 'select') out = tbl.filter(match);
      else if (this.op === 'insert' || this.op === 'upsert') {
        const keys = this.conf || pkOf(this.t);
        for (const row of this.rows) {
          const ex = this.op === 'upsert' ? tbl.find(x => keys.every(k => String(x[k]) === String(row[k]))) : null;
          if (ex) { if (!this.ign) Object.assign(ex, row, { updated_at: now }); out.push(ex); }
          else { const n = { id: uid(), created_at: now, updated_at: now, ...row }; if (this.t === 'todos' && !('done_at' in n)) n.done_at = null; if (this.t === 'results' && !n.report_token) n.report_token = uid(); if (this.t === 'todo_checks') { n.user_id ||= ME_ID; n.done_at ||= now; } if (this.t === 'staff_payroll') n.user_id ||= ME_ID; tbl.push(n); out.push(n); }
        }
      } else if (this.op === 'update') { out = tbl.filter(match); out.forEach(r => Object.assign(r, this.patch)); }
      else if (this.op === 'delete') { out = tbl.filter(match); db[this.t] = tbl.filter(r => !out.includes(r)); }
      if (this.op !== 'select' && !this.ret) return { data: null, error: null, count: null, status: 201 };
      for (const [c, asc] of this.ord.slice().reverse()) out = out.slice().sort((a, b) => cmp(a[c], b[c]) * (asc ? 1 : -1));
      const count = out.length;
      if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
      if (this.lim != null) out = out.slice(0, this.lim);
      out = this._embed(clone(out));
      if (this.opts.head) return { data: null, count, error: null };
      if (this.one) { if (!out.length) return this.one === 'maybe' ? { data: null, error: null } : { data: null, error: { code: 'PGRST116', message: '없어요' } }; return { data: out[0], error: null, count }; }
      return { data: out, error: null, count };
    }
    then(ok, no) { return new Promise(r => setTimeout(r, 25)).then(() => this._run()).then(ok, no); }
  }
  const RPC = {
    must_change_initial_password: () => false,
    is_materials_teacher: () => ROLE === 'admin',
    todo_auto_status: () => [],
    clinic_staff_choices: () => [{ id: ME_ID, name: '김조교' }],
    clinic_vote_counts: () => [], clinic_vote_links: () => [], clinic_vote_auto_recent: () => [], clinic_vote_roster: () => [],
    admin_password_pending: () => [],
  };
  const session = { access_token: 'mock', user: { id: ME_ID, email: '01000000000@ta.example.com' } };
  const client = {
    from: t => new Q(t),
    rpc: async (n, a) => { await new Promise(r => setTimeout(r, 20)); return n in RPC ? { data: RPC[n](a), error: null } : { data: null, error: { code: 'PGRST202', message: 'mock: ' + n } }; },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      getUser: async () => ({ data: { user: session.user }, error: null }),
      onAuthStateChange: cb => { setTimeout(() => cb('INITIAL_SESSION', session), 0); return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => ({ error: null }), signInWithPassword: async () => ({ data: { session }, error: null }), updateUser: async () => ({ error: null }),
    },
    functions: { invoke: async () => ({ data: null, error: { message: 'mock' } }) },
    storage: { from: () => ({ upload: async () => ({ error: { message: 'mock' } }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
  };
  window.supabase = { createClient: () => client };
  window.__TAURI__ = { core: { invoke: async c => { if (c === 'app_version') return ''; throw new Error('mock'); } }, event: { listen: async () => () => {} } };
  try { localStorage.setItem('5cience-tour-asked', '1'); localStorage.setItem('ops-theme', window.__MOCK_THEME || 'light'); } catch {}
})();
