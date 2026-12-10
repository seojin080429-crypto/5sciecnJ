/* 한글 수식 상자 크기 (measure_equation 옮김). eqdata.js(EQD)를 먼저 불러야 해요.
   eqMeasure(script, baseUnit=1100) → { width, height, baseLine } (HWPUNIT, baseLine = 높이 중 기준선 위 %) */
const EqM = (() => {
  const M = EQD.M, S = a => new Set(a);
  const ACCENTS = S(EQD.ACCENTS), BIG = S(EQD.BIG_OPERATORS), FUNCS = S(EQD.FUNCTIONS), GREEK = S(EQD.GREEK);
  const LEFT_SCRIPTS = EQD.LEFT_SCRIPTS_MAP, MATRIX_ENV = S(EQD.MATRIX_ENVIRONMENTS), OPERATORS = S(EQD.OPERATORS), SYMBOL_OPERATORS = S(EQD.SYMBOL_OPERATORS);
  const KEYWORDS = S(EQD.KEYWORDS), CASELESS = S(EQD.CASELESS), NO_PREFIX = S(EQD.NO_PREFIX), LONGEST = EQD.LONGEST, SYMOPS = EQD.SYMOPS;
  const FONT_PREFIXES = EQD.FONT, FONT_SWITCHES = S(EQD.FONT), ATOM_END = S(EQD.ATOM_END);
  const BREAK = S('{}^_&#()[]|'.split('')), MAX_DEPTH = 64, MAX_LEN = 10000;
  const MATRICES = S([...EQD.MATRIX_ENVIRONMENTS, 'pile', 'lpile', 'rpile']);
  const RELATIONS = S(M._RELATIONS), SYMBOL_RELATIONS = S(M._SYMBOL_RELATIONS), SYMBOL_ORDINARY = S(M._SYMBOL_ORDINARY), SIGNS = S(M._SIGNS), LIMIT_WORDS = S(M._LIMIT_WORDS);
  const isAlpha = s => s.length > 0 && /^\p{L}+$/u.test(s), isDigit = s => s.length > 0 && /^\p{Nd}+$/u.test(s), isAlnumCh = c => /[\p{L}\p{N}]/u.test(c);
  const isUpper = s => /\p{Lu}/u.test(s) && !/\p{Ll}/u.test(s), isTitle = s => /^\p{Lu}\p{Ll}*$/u.test(s), isAscii = s => /^[\x00-\x7f]*$/.test(s);
  const isUpperCh = c => /\p{Lu}/u.test(c);
  class Err extends Error {}
  function keyword(w) { if (KEYWORDS.has(w)) return w; const l = w.toLowerCase(); if (CASELESS.has(l) && (isUpper(w) || isTitle(w))) return l; return null; }
  function splitWord(run) {
    if (!isAscii(run)) return [run];
    const parts = [];
    while (run) {
      let name = keyword(run); if (name !== null) { parts.push(name); break; }
      let size, found = false;
      for (size = Math.min(run.length - 1, LONGEST); size > 1; size--) { name = keyword(run.slice(0, size)); if (name !== null && !NO_PREFIX.has(name)) { found = true; break; } }
      if (!found) { parts.push(run); break; }
      parts.push(name); run = run.slice(size);
    }
    return parts;
  }
  function tokenize(src) {
    const t = []; let i = 0; const n = src.length;
    const run = (pred) => { let j = i; while (j < n && pred(src[j])) j++; t.push(src.slice(i, j)); i = j; };
    while (i < n) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') { const j = src.indexOf('"', i + 1); if (j < 0) { t.push(src.slice(i)); i = n; } else { t.push(src.slice(i, j + 1)); i = j + 1; } continue; }
      const op = SYMOPS.find(o => src.startsWith(o, i)); if (op) { t.push(op); i += op.length; continue; }
      if (BREAK.has(ch)) { t.push(ch); i++; continue; }
      if (/\p{Nd}/u.test(ch) || ch === '.') { run(c => /\p{Nd}/u.test(c) || c === '.'); continue; }
      if (/\p{L}/u.test(ch)) { const sw = FONT_PREFIXES.find(f => src.startsWith(f, i)); if (sw) { t.push(sw); i += sw.length; continue; }
        run(c => /\p{L}/u.test(c)); t.push(...splitWord(t.pop())); continue; }
      t.push(ch); i++;
    }
    return t;
  }
  const B = (w, a, d) => ({ w, a, d, get h() { return this.a + this.d; } });
  const row = boxes => boxes.reduce((r, b) => B(r.w + b.w, Math.max(r.a, b.a), Math.max(r.d, b.d)), B(0, M._ASCENT, M._DESCENT));
  const stack = (lines, gap) => { const h = lines.reduce((s, l) => s + l.h, 0) + gap * (lines.length - 1); return B(Math.max(...lines.map(l => l.w)), lines[0].a, h - lines[0].a); };
  const fraction = (nu, de, gap = M._FRACTION_GAP) => B(Math.max(nu.w, de.w) + 2 * M._FRACTION_PAD, nu.h + gap / 2 + M._FRACTION_AXIS, de.h + gap / 2 - M._FRACTION_AXIS);
  const grid = rows => { if (!rows.length) return row([]); const cols = Math.max(...rows.map(r => r.length));
    const widths = Array.from({ length: cols }, (_, c) => Math.max(0, ...rows.filter(r => c < r.length).map(r => r[c].w)));
    const h = rows.reduce((s, r) => s + Math.max(...r.map(c => c.h)), 0) + M._ROW_GAP * (rows.length - 1);
    return B(widths.reduce((a, b) => a + b, 0) + M._COLUMN_GAP * (cols - 1), h / 2 + M._FRACTION_AXIS, h / 2 - M._FRACTION_AXIS); };
  const binomial = (top, bot) => { const b = grid([[top], [bot]]); return B(b.w + 2 * M._STRETCHED['('], b.a, b.d); };
  const script = b => B(b.w * M._SCRIPT_WIDTH, b.a * M._SCRIPT_SCALE, b.d * M._SCRIPT_SCALE);
  const limitB = b => B(b.w * M._LIMIT_WIDTH, b.a * M._LIMIT_SCALE, b.d * M._LIMIT_SCALE);
  function charW(ch, up = false) {
    if (ch >= '가' && ch <= '힣') return M._HANGUL;
    if (/\p{Nd}/u.test(ch)) return M._DIGIT;
    if (ch === ' ') return M._SPACE;
    if (ch === '%') return M._PERCENT;
    if (!isAlnumCh(ch)) return ",.;:!'/|".includes(ch) ? (M._TOKEN_ROOM[ch] ?? 0.3) : 0.6;
    if (up) return M._UPRIGHT_WIDTHS[ch] ?? (isUpperCh(ch) ? M._UPRIGHT_UPPER : M._UPRIGHT_LOWER);
    return M._LETTER_WIDTHS[ch] ?? (isUpperCh(ch) ? M._UPPER : M._LOWER);
  }
  const uprightWord = w => [...w].reduce((s, c) => s + charW(c, true), 0);
  const isOp = t => OPERATORS.has(t) || RELATIONS.has(t) || SYMBOL_RELATIONS.has(t.toLowerCase());
  function tokenW(t, up = false, sign = false, alone = false) {
    const l = t.toLowerCase();
    if (t.startsWith('"')) return [...t.replace(/^"+|"+$/g, '')].reduce((s, c) => s + charW(c, up), 0);
    if (alone && t in M._ALONE) return M._ALONE[t];
    if (alone && t in M._TOKEN_ROOM && isOp(t) && !SIGNS.has(t)) return Math.max(M._TOKEN_ROOM[t] - M._ALONE_TRIM, 0.3);
    if (t in M._TOKEN_ROOM) return M._TOKEN_ROOM[t] - (sign && SIGNS.has(t) ? M._OPERATOR_SPACE : 0);
    if (GREEK.has(t)) return M._GREEK_WIDTHS[t] ?? (isUpper(t) ? M._GREEK_UPPER : M._GREEK);
    if (t in M._CASED_KEYWORD_GLYPHS) return M._CASED_KEYWORD_GLYPHS[t];
    if (l in M._KEYWORD_GLYPHS) return M._KEYWORD_GLYPHS[l];
    if (isOp(t)) return (M._OPERATOR_GLYPHS[t] ?? M._OPERATOR_GLYPH) + (sign ? 1 : 2) * M._OPERATOR_SPACE;
    if (SYMBOL_ORDINARY.has(l)) return M._SYMBOL;
    if (isDigit(t.replace(/\./g, ''))) return [...t].reduce((s, c) => s + (/\p{Nd}/u.test(c) ? M._DIGIT : M._PUNCT), 0);
    if (isAlpha(t)) return [...t].reduce((s, c) => s + charW(c, up), 0);
    if (t === '(' || t === ')') return M._BRACKET;
    if (t === '[' || t === ']') return M._SQUARE_BRACKET;
    if (t === '|') return M._BAR;
    if (t === "'") return M._PRIME;
    if (t === ',') return M._PUNCT + M._COMMA_SPACE;
    if ('.;:!'.includes(t) && t.length === 1) return M._PUNCT;
    if (t === '%') return M._PERCENT;
    return M._OTHER;
  }
  const followsOperand = (t, operand) => FONT_SWITCHES.has(t) ? operand : t === '`' ? true : !(isOp(t) || t === '(' || t === '[' || t === ',');
  const stretched = t => { if (t == null) return 0; const name = t === 'VERT' ? t : t.toLowerCase(); return M._STRETCHED[M._STRETCHED_NAMES[name] ?? t] ?? M._BRACKET; };
  class Measurer {
    constructor(tokens) { this.t = tokens; this.p = 0; this.tooDeep = false; this.up = false; this.last = ''; this.alone = false; this.emptyBase = false; }
    peek() { return this.p < this.t.length ? this.t[this.p] : null; }
    next() { const x = this.peek(); if (x !== null) this.p++; return x; }
    deep(d) { if (d > MAX_DEPTH) { this.tooDeep = true; throw new Err('deep'); } }
    sequence(d, stop = null) {
      this.deep(d);
      const lines = []; let items = [], operand = false;
      for (;;) {
        const tok = this.peek();
        if (tok === null || tok === stop || (stop === 'RIGHT' && (tok === 'RIGHT' || tok === 'right'))) break;
        this.next();
        if (tok === '#') { lines.push(row(items)); items = []; operand = false; }
        else if (tok === '&') operand = false;
        else if (!this.infix(tok, items, d)) {
          if (tok === '(' && operand) items.push(B(M._CALL_GAP, 0, 0));
          else if (operand && FUNCS.has(tok)) items.push(B(M._BEFORE_FUNCTION, 0, 0));
          const pk = this.peek(); this.alone = !items.length && (pk === null || pk === '}' || pk === stop);
          items.push(this.dispatch(tok, d, !operand && SIGNS.has(tok)));
          this.alone = false;
          operand = followsOperand(tok, operand);
        }
        if (tok !== '^' && tok !== '_') this.last = tok;
      }
      return lines.length ? stack([...lines, row(items)], M._LINE_GAP) : row(items);
    }
    infix(tok, items, d) {
      if (tok === '^' || tok === '_') items.push(this.scripts(items.length ? items.pop() : B(0, 0, 0), tok, d + 1));
      else if (tok in LEFT_SCRIPTS) items.push(this.scripts(items.length ? items.pop() : B(0, 0, 0), LEFT_SCRIPTS[tok], d + 1));
      else if (tok === 'over' || tok.toLowerCase() === 'atop') { const nu = items.length ? items.pop() : row([]); items.push(fraction(nu, this.operand(d + 1), tok === 'over' ? M._FRACTION_GAP : M._ATOP_GAP)); }
      else if (tok.toLowerCase() === 'choose') { const top = items.length ? items.pop() : row([]); items.push(binomial(top, this.operand(d + 1))); }
      else return false;
      return true;
    }
    operand(d) { let b = this.atom(d); while (this.peek() === '^' || this.peek() === '_') b = this.scripts(b, this.next() || '^', d + 1); return b; }
    atom(d) {
      this.deep(d);
      let tok = this.next();
      while (tok !== null && FONT_SWITCHES.has(tok)) { this.symbol(tok); if (this.peek() === null || ATOM_END.has(this.peek())) return B(0, 0, 0); tok = this.next(); }
      return tok === null ? B(0, 0, 0) : this.dispatch(tok, d);
    }
    group(d) { this.deep(d + 1); const up = this.up; const inner = this.sequence(d + 1, '}'); this.up = up; if (this.peek() === '}') this.next(); return inner; }
    scriptExtra() {
      let extra = 0; const last = this.last.replace(/^"+|"+$/g, '');
      if (isUpperCh(last.slice(-1)) && isAlpha(last) && !this.up) extra += M._CAPITAL_BASE_SCRIPT;
      else if ((this.last === '}' || this.last === '') && this.emptyBase) extra += M._EMPTY_BASE;
      let first = this.peek(); if (first === '{' && this.p + 1 < this.t.length) first = this.t[this.p + 1];
      if (first && isUpperCh(first[0]) && isAlpha(first) && !GREEK.has(first)) extra += M._CAPITAL_SCRIPT;
      return extra;
    }
    scripts(base, op, d) {
      this.emptyBase = base.w === 0;
      let extra = this.scriptExtra();
      const sc = { [op]: script(this.atom(d)) };
      const f = this.peek();
      if ((f === '^' || f === '_') && f !== op) { this.next(); sc[f] = script(this.atom(d)); }
      const upper = sc['^'], lower = sc['_'];
      if (![null, '}', '&', '#', 'RIGHT', 'right', ')', ']', 'over', 'atop', 'choose'].includes(this.peek())) extra += M._AFTER_SCRIPT;
      const w = base.w + extra + Math.max(upper ? upper.w : 0, lower ? lower.w : 0);
      const top = Math.max(base.a - M._ASCENT, 0), bottom = Math.max(base.d - M._DESCENT, 0);
      const a = upper ? Math.max(base.a, top + M._SCRIPT_RAISE + upper.h) : base.a;
      const dd = lower ? Math.max(base.d, bottom + M._SUBSCRIPT_DROP + lower.h) : base.d;
      return B(w, a, dd);
    }
    dispatch(tok, d, sign = false) {
      this.deep(d);
      if (tok === '{') return this.group(d);
      if (tok === 'sqrt' || tok === 'root') return this.root(tok, d + 1);
      if (ACCENTS.has(tok)) { const i = this.atom(d + 1); return B(i.w + M._ACCENT_PAD, i.a + M._ACCENT_TOP, i.d); }
      if (tok.toLowerCase() === 'binom') { const top = this.atom(d + 1); return binomial(top, this.atom(d + 1)); }
      if (MATRICES.has(tok)) { const b = this.matrix(d + 1); const [del, cnt] = M._MATRIX_DELIMITERS[tok] || ['', 0]; return B(b.w + cnt * (M._STRETCHED[del] ?? M._BRACKET), b.a, b.d); }
      if (tok === 'LEFT' || tok === 'left') return this.delimited(d + 1);
      if (tok === 'RIGHT' || tok === 'right') return B(stretched(this.next()), M._ASCENT, M._DESCENT);
      if (tok in M._INTEGRALS) return this.integral(tok, d + 1);
      if (LIMIT_WORDS.has(tok.toLowerCase()) && (this.peek() === '_' || this.peek() === 'from')) return this.limit(tok, d + 1);
      if (BIG.has(tok) && !LIMIT_WORDS.has(tok.toLowerCase()) && tok !== 'iint' && tok !== 'iiint') return this.bigOp(d + 1);
      return this.symbol(tok, sign);
    }
    symbol(tok, sign = false) {
      if (FUNCS.has(tok) || LIMIT_WORDS.has(tok.toLowerCase())) return B(uprightWord(tok) + (LIMIT_WORDS.has(tok.toLowerCase()) ? M._LIMIT_WORD_PAD : M._FUNCTION_PAD), M._ASCENT, M._DESCENT);
      if (FONT_SWITCHES.has(tok) || tok === 'of' || tok === '&') { const l = tok.toLowerCase(); if (l === 'rm' || l === 'it') this.up = l === 'rm'; return B(0, 0, 0); }
      if (tok === '~') return B(M._SPACE, 0, 0);
      if (tok === '`') return B(M._THIN_SPACE, 0, 0);
      const alone = this.alone; this.alone = false;
      return B(tokenW(tok, this.up, sign, alone), M._ASCENT, M._DESCENT);
    }
    root(tok, d) {
      let index = B(0, 0, 0), inner = this.atom(d);
      if (tok === 'root' && this.peek() === 'of') { this.next(); index = inner; inner = this.atom(d); }
      const over = Math.max(0, script(index).w - M._ROOT_INDEX_ROOM);
      return B(inner.w + M._ROOT_SIGN + over, inner.a + M._ROOT_TOP, inner.d);
    }
    delimited(d) {
      const open = stretched(this.next()), body = this.sequence(d, 'RIGHT'); let close = 0;
      if (this.peek() === 'RIGHT' || this.peek() === 'right') { this.next(); close = stretched(this.next()); }
      return B(body.w + open + close, body.a, body.d);
    }
    integral(tok, d) {
      const w = M._INTEGRAL_SIGN * M._INTEGRALS[tok]; let a = M._INTEGRAL_HEIGHT * .6, dd = M._INTEGRAL_HEIGHT * .4, lw = 0;
      while (['_', '^', 'from', 'to'].includes(this.peek())) { const up = ['^', 'to'].includes(this.next()); const l = script(this.atom(d)); lw = Math.max(lw, l.w); if (up) a += M._INTEGRAL_LIMIT_EXTRA; else dd += M._INTEGRAL_LIMIT_EXTRA; }
      return B(w + lw + M._INTEGRAL_SPACE, a, dd);
    }
    limit(tok, d) { this.next(); const l = limitB(this.atom(d)); const w = uprightWord(tok) + M._LIMIT_WORD_PAD; return B(Math.max(w, l.w), M._ASCENT, M._DESCENT + l.h + M._LIMIT_GAP); }
    bigOp(d) {
      const b = B(M._BIG_OPERATOR, M._BIG_OPERATOR_HEIGHT * .6, M._BIG_OPERATOR_HEIGHT * .4), lim = [];
      while (['_', '^', 'from', 'to'].includes(this.peek())) { this.next(); lim.push(limitB(this.atom(d))); }
      if (!lim.length) return b;
      const extra = lim.reduce((s, l) => s + l.h, 0) / 2;
      return B(Math.max(b.w, ...lim.map(l => l.w)), b.a + extra, b.d + extra);
    }
    matrix(d) {
      if (this.peek() !== '{') return B(M._LOWER * 6, M._ASCENT, M._DESCENT);
      this.next(); const rows = [[]]; const up = this.up;
      while (this.peek() !== null && this.peek() !== '}') { rows[rows.length - 1].push(this.cell(d)); if (this.peek() === '#') { this.next(); rows.push([]); } else if (this.peek() === '&') this.next(); }
      if (this.peek() === '}') this.next(); this.up = up;
      return grid(rows.filter(r => r.length));
    }
    cell(d) {
      const items = []; let operand = false;
      while (![null, '}', '&', '#'].includes(this.peek())) {
        const tok = this.next() || '';
        if (!this.infix(tok, items, d + 1)) {
          if (tok === '(' && operand) items.push(B(M._CALL_GAP, 0, 0));
          else if (operand && FUNCS.has(tok)) items.push(B(M._BEFORE_FUNCTION, 0, 0));
          items.push(this.dispatch(tok, d + 1, !operand && SIGNS.has(tok)));
          operand = followsOperand(tok, operand);
        }
        if (tok !== '^' && tok !== '_') this.last = tok;
      }
      return row(items);
    }
  }
  function sizeFactor(bu) {
    const F = M._SIZE_FACTORS;
    if (bu < F[0][0] || bu > F[F.length - 1][0]) return M._SIZE_FACTOR_OUTSIDE;
    for (let i = 0; i < F.length - 1; i++) { const [lo, lf] = F[i], [hi, hf] = F[i + 1];
      if (lo <= bu && bu <= hi) { if (bu === lo) return lf; if (bu === hi) return hf; return Math.max(lf, hf); } }
    return M._SIZE_FACTOR_OUTSIDE;
  }
  function measure(script, baseUnit = 1100) {
    const text = String(script).trim(); let box = null;
    if (text.length <= MAX_LEN) { const m = new Measurer(tokenize(text)); try { box = m.sequence(0); } catch (e) { box = null; } if (m.tooDeep) box = null; }
    if (!box) { const vis = text.replace(/[{} ]/g, '').length; box = B(Math.max(1, vis) * M._LOWER, M._ASCENT, M._DESCENT); }
    const h = Math.max(box.h, M._ASCENT + M._DESCENT);
    const R = x => { const f = Math.floor(x), d = x - f; return Math.abs(d - 0.5) < 1e-9 ? (f % 2 === 0 ? f : f + 1) : Math.round(x); };
    return { width: Math.max(1, R((box.w + M._SAFETY) * baseUnit * sizeFactor(baseUnit))), height: Math.max(1, R(h * baseUnit)), baseLine: Math.max(1, Math.min(100, R(100 * box.a / h))) };
  }
  return { measure, tokenize };
})();
if (typeof module !== 'undefined') module.exports = EqM;
