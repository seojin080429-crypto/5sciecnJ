// 한글(HWPX) 파일 만들기·읽기. HWPX = XML 묶음(zip). 의존: hwpx-skel.js(HWPX_SKEL), eqdata.js+eqmeasure.js(EqM)
// 문제 내용 형식(typed): { stem:"본문 $수식$ [[그림1]]\n둘째 줄", choices:["..",..], answer:"3", explain:"..", figs:[{w_mm,h_mm}] }
//   - 표로 된 선지: choices 는 그대로 글 배열이고 칸을 ' | '로 나눠요(["중성 | 염기성", …]). choice_table:{ head:["열 제목",…], line:true(테두리 있는 표)|false(제목 밑줄만) } 이 있을 때만 표로 그려요.
//   - $...$ 안은 한글 수식 스크립트(예: {1} over {2} mv ^{2}), [[그림N]] = figs[N-1]
const Hwpx = (() => {
  const enc = new TextEncoder();
  const MM = 7200 / 25.4; // HWPUNIT per mm

  // ---------- zip (저장 방식, 압축 없음) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { // [{name, data:Uint8Array}]
    const parts = [], central = []; let off = 0;
    for (const f of files) {
      const nm = enc.encode(f.name), d = f.data, crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true);
      h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, d);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true);
      c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + d.length;
    }
    const cs = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
  }
  async function unzip(bytes) { // → {name: Uint8Array}
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let eo = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eo = i; break; }
    if (eo < 0) throw new Error('한글(HWPX) 파일이 아니에요');
    const n = dv.getUint16(eo + 10, true); let p = dv.getUint32(eo + 16, true); const out = {}; const dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      const meth = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nl));
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = bytes.subarray(ds, ds + csz);
      out[name] = meth === 0 ? raw : await inflate(raw);
      p += 46 + nl + xl + cl;
    }
    return out;
  }
  async function inflate(raw) {
    const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  // ---------- 쓰기 ----------
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let idc = 1;
  const nid = () => String(1000000000 + ((Date.now() % 100000) * 1000 + (idc++ % 1000)));
  // 글자 모양: 0 보통, 7 굵게, 8 작은 회색(코드), 9 큰 굵게(제목)
  // 글자 모양: 0 보통, 7 굵게, 8 작은 회색(코드), 9 큰 굵게(제목), 10 문항 번호(굵게 조금 크게), 11 머리 부제(돋움), 12 영역 제목(돋움 굵게 아주 크게),
  //            13 작은 글(유의 사항·저작권), 14 돋움 굵게(유의 사항 제목·성명 칸), 15 쪽 번호(돋움 굵게 크게)
  let SC = 1, HS = 1;   // 글자 크기 배율(시험지 A3 = 1.1), 머리 글자 배율(A4 양식 = 0.75)
  function header() {
    let h = HWPX_SKEL.header;
    const m = h.match(/<hh:charPr id="0"[\s\S]*?<\/hh:charPr>/)[0];
    const hz = (s, pt) => s.replace(/height="\d+"/, `height="${Math.round(pt * 100)}"`);
    const mk = (id, f) => f(m.replace('id="0"', `id="${id}"`));
    const bold = s => s.replace('<hh:underline', '<hh:bold/><hh:underline');
    const gothic = s => s.replace(/<hh:fontRef [^>]*\/>/, '<hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>');
    const extra = [
      mk(7, s => bold(hz(s, 10 * SC))),
      mk(8, s => hz(s, 8 * SC).replace('textColor="#000000"', 'textColor="#666666"')),
      mk(9, s => bold(hz(s, 14 * SC))),
      mk(10, s => bold(hz(s, 12 * SC))),
      mk(11, s => gothic(hz(s, 15 * HS))),
      mk(12, s => bold(gothic(hz(s, 28 * HS)))),
      mk(13, s => gothic(hz(s, 8.5 * Math.max(HS, 0.9)))),
      mk(14, s => bold(gothic(hz(s, 10 * Math.max(HS, 0.9))))),
      mk(15, s => bold(gothic(hz(s, 22 * HS)))),
    ].join('');
    if (SC !== 1) h = h.replace(m, hz(m, 10 * SC));
    h = h.replace(/<hh:charProperties itemCnt="(\d+)">([\s\S]*?)<\/hh:charProperties>/, (_, n, body) => `<hh:charProperties itemCnt="${+n + 9}">${body}${extra}</hh:charProperties>`);
    const pm = h.match(/<hh:paraPr id="0"[\s\S]*?<\/hh:paraPr>/)[0];
    const pc = pm.replace('id="0"', 'id="20"').replace('horizontal="JUSTIFY"', 'horizontal="CENTER"');
    // 21: 보기용 내어쓰기(왼쪽 여백 2글자)
    const pi = pm.replace('id="0"', 'id="21"').replace(/<hc:left value="0"/g, '<hc:left value="1000"').replace(/<hc:intent value="0"/g, '<hc:intent value="-1000"');
    const pr = pm.replace('id="0"', 'id="22"').replace('horizontal="JUSTIFY"', 'horizontal="RIGHT"');
    // 23: 왼쪽 정렬(늘이지 않음) — 선지 칸·짧은 줄
    const pl = pm.replace('id="0"', 'id="23"').replace('horizontal="JUSTIFY"', 'horizontal="LEFT"');
    // 24: 유의 사항 '○' 내어쓰기
    const pn = pm.replace('id="0"', 'id="24"').replace('horizontal="JUSTIFY"', 'horizontal="LEFT"').replace(/<hc:left value="0"/g, '<hc:left value="1100"').replace(/<hc:intent value="0"/g, '<hc:intent value="-1100"').replace(/value="160" unit="HWPUNIT"\/>/g, 'value="135" unit="HWPUNIT"/>');
    // 테두리 3: 실선 상자, 4: 위 굵은 줄만(머리 아래 줄), 5: 테두리 없음, 6: 회색 바탕 상자, 7: 아래 줄만(표 선지의 열 제목)
    const bfx = (id, sides, extra = '') => `<hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>`
      + ['left', 'right', 'top', 'bottom'].map(k => sides[k] ? `<hh:${k}Border type="SOLID" width="${sides[k]}" color="#000000"/>` : `<hh:${k}Border type="NONE" width="0.1 mm" color="#000000"/>`).join('') + `<hh:diagonal type="NONE" width="0.1 mm" color="#000000"/>${extra}</hh:borderFill>`;
    const all = w => ({ left: w, right: w, top: w, bottom: w });
    const bf = bfx(3, all('0.12 mm')) + bfx(4, { top: '0.4 mm' }) + bfx(5, {}) + bfx(6, all('0.12 mm'), '<hc:fillBrush><hc:winBrush faceColor="#EDEDED" hatchColor="#999999" alpha="0"/></hc:fillBrush>') + bfx(7, { bottom: '0.12 mm' });
    h = h.replace(/<hh:borderFills itemCnt="(\d+)">([\s\S]*?)<\/hh:borderFills>/, (_, n, body) => `<hh:borderFills itemCnt="${+n + 5}">${body}${bf}</hh:borderFills>`);
    // 25~30: 위 문단들의 '다음 문단과 함께'(keepWithNext)·'문단 보호'(keepLines) — 한 문제(번호·발문·그림·보기·선지)가 한 단에 같이 있게(정서진 12-13)
    const keep = (x, id) => x.replace(/id="\d+"/, `id="${id}"`).replace('keepWithNext="0"', 'keepWithNext="1"').replace('keepLines="0"', 'keepLines="1"');
    const ks = [pm, pc, pi, pr, pl, pn].map((x, i) => keep(x, 25 + i)).join('');
    h = h.replace(/<hh:paraProperties itemCnt="(\d+)">([\s\S]*?)<\/hh:paraProperties>/, (_, n, body) => `<hh:paraProperties itemCnt="${+n + 11}">${body}${pc}${pi}${pr}${pl}${pn}${ks}</hh:paraProperties>`);
    return h;
  }
  const PARA = { LEFT: 0, CENTER: 20, CHOICE: 21, RIGHT: 22, PLAIN: 23, NOTE: 24 };
  const KEEP = { 0: 25, 20: 26, 21: 27, 22: 28, 23: 29, 24: 30 };
  function runXml(r, imgs) {
    if (r.eq != null) {
      const s = String(r.eq).trim(); let m;
      try { m = EqM.measure(s); } catch (e) { m = { width: Math.max(600, s.length * 500), height: 1100, baseLine: 86 }; }
      const id = nid();
      return `<hp:run charPrIDRef="0"><hp:equation id="${id}" zOrder="0" numberingType="EQUATION" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" version="Equation Version 60" baseLine="${m.baseLine}" textColor="#000000" baseUnit="${Math.round(1000 * SC)}" lineMode="CHAR" font="HancomEQN"><hp:sz width="${Math.round(m.width * 1000 * SC / 1100)}" widthRelTo="ABSOLUTE" height="${Math.round(m.height * 1000 * SC / 1100)}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="56" right="56" top="0" bottom="0"/><hp:shapeComment>수식입니다.</hp:shapeComment><hp:script>${esc(s)}</hp:script></hp:equation></hp:run>`;
    }
    if (r.img != null) {
      const im = imgs.get(r.img); if (!im) return '';
      const w = Math.max(1, Math.round((r.w_mm || 40) * MM)), h = Math.max(1, Math.round((r.h_mm || 30) * MM)), id = nid();
      return `<hp:run charPrIDRef="0"><hp:pic id="${id}" zOrder="1" numberingType="PICTURE" textWrap="SQUARE" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${id}" reverse="0"><hp:offset x="0" y="0"/><hp:orgSz width="${w}" height="${h}"/><hp:curSz width="${w}" height="${h}"/><hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="${w >> 1}" centerY="${h >> 1}" rotateimage="1"/><hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo><hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${w}" y="0"/><hc:pt2 x="${w}" y="${h}"/><hc:pt3 x="0" y="${h}"/></hp:imgRect><hp:imgClip left="0" right="${w}" top="0" bottom="${h}"/><hp:inMargin left="0" right="0" top="0" bottom="0"/><hp:imgDim dimwidth="${w}" dimheight="${h}"/><hc:img binaryItemIDRef="${im.id}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:effects/><hp:sz width="${w}" widthRelTo="ABSOLUTE" height="${h}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:shapeComment/></hp:pic></hp:run>`;
    }
    if (r.box) return boxXml(r.box, imgs);
    if (r.grid) return gridXml(r.grid, imgs);
    const cp = r.cp != null ? r.cp : r.code ? 8 : r.title ? 9 : r.num ? 10 : r.b ? 7 : 0;
    return `<hp:run charPrIDRef="${cp}"><hp:t>${esc(r.t || '')}</hp:t></hp:run>`;
  }
  // 〈보기〉 상자 = 1칸 표. box = {w(HWPUNIT), paras:[{runs, align}]}
  function boxXml(box, imgs) {
    const w = box.w, padX = 567, padY = 283, id = nid();
    const h = padY * 2 + 1000;   // 작게 두면 한글·미리보기가 글에 맞춰 늘려요(크게 두면 빈칸이 남아요)
    const inner = box.paras.map(p => `<hp:p id="${nid()}" paraPrIDRef="${PARA[p.align] || 0}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${(p.runs || []).map(r => runXml(r, imgs)).join('') || '<hp:run charPrIDRef="0"><hp:t/></hp:run>'}</hp:p>`).join('');
    return `<hp:run charPrIDRef="0"><hp:tbl id="${id}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="${w}" widthRelTo="ABSOLUTE" height="${h}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="283" bottom="283"/><hp:inMargin left="${padX}" right="${padX}" top="${padY}" bottom="${padY}"/><hp:tr><hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="3"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="TOP" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${inner}</hp:subList><hp:cellAddr colAddr="0" rowAddr="0"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${w}" height="${h}"/><hp:cellMargin left="${padX}" right="${padX}" top="${padY}" bottom="${padY}"/></hp:tc></hp:tr></hp:tbl></hp:run>`;
  }
  /* 칸 나눈 표(테두리 고를 수 있음). g = { widths:[HWPUNIT…], rows:[[{paras:[{runs,align}], bf, h}]], bf(기본 테두리), pad:[x,y] } */
  function gridXml(g, imgs) {
    const id = nid(), [px, py] = g.pad || [140, 60], W = g.widths.reduce((a, b) => a + b, 0);
    const rows = g.rows.map((row, ri) => { const rh = Math.max(...row.map(c => c.h || 900)); let ci = 0;
      return `<hp:tr>${row.map(c => { const span = c.span || 1, w = g.widths.slice(ci, ci + span).reduce((a, b) => a + b, 0), bf = c.bf != null ? c.bf : g.bf != null ? g.bf : 5;
        const inner = (c.paras || [{}]).map(p => `<hp:p id="${nid()}" paraPrIDRef="${PARA[p.align] != null ? PARA[p.align] : 23}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${(p.runs || []).map(r => runXml(r, imgs)).join('') || '<hp:run charPrIDRef="0"><hp:t/></hp:run>'}</hp:p>`).join('');
        const x = `<hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${bf}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${c.va || 'CENTER'}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${inner}</hp:subList><hp:cellAddr colAddr="${ci}" rowAddr="${ri}"/><hp:cellSpan colSpan="${span}" rowSpan="1"/><hp:cellSz width="${w}" height="${rh}"/><hp:cellMargin left="${px}" right="${px}" top="${py}" bottom="${py}"/></hp:tc>`;
        ci += span; return x; }).join('')}</hp:tr>`; });
    const H = g.rows.reduce((a, row) => a + Math.max(...row.map(c => c.h || 900)), 0);
    return `<hp:run charPrIDRef="0"><hp:tbl id="${id}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${g.rows.length}" colCnt="${g.widths.length}" cellSpacing="0" borderFillIDRef="${g.bf != null ? g.bf : 5}" noAdjust="0"><hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="${g.mt != null ? g.mt : 0}" bottom="${g.mb != null ? g.mb : 0}"/><hp:inMargin left="${px}" right="${px}" top="${py}" bottom="${py}"/>${rows.join('')}</hp:tbl></hp:run>`;
  }
  // 쪽 아래: 가운데 '쪽 / 전체', 오른쪽 저작권 글
  function footerXml(f) {
    const num = t => `<hp:ctrl><hp:autoNum num="1" numType="${t}"><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar="" supscript="0"/></hp:autoNum></hp:ctrl>`;
    const p = (pp, cp, body) => `<hp:p id="${nid()}" paraPrIDRef="${pp}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${cp}">${body}</hp:run></hp:p>`;
    return `<hp:ctrl><hp:footer id="${nid()}" applyPageType="BOTH"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="BOTTOM" linkListIDRef="0" linkListNextIDRef="0" textWidth="${f.w}" textHeight="${f.h}" hasTextRef="0" hasNumRef="0">`
      + p(20, 14, `${num('PAGE')}<hp:t> / </hp:t>${num('TOTAL_PAGE')}<hp:t/>`) + (f.copy ? p(22, 13, `<hp:t>${esc(f.copy)}</hp:t>`) : '') + '</hp:subList></hp:footer></hp:ctrl>';
  }
  // doc = { cols:1|2, paras:[{runs:[{t,b,code,title}|{eq}|{img:key,w_mm,h_mm}], align:'CENTER'|'CHOICE', pageBreak, colBreak}], images:{key:{bytes,ext}} }
  function build(doc) {
    const imgs = new Map(); const bins = [];
    let bi = 1;
    for (const [k, v] of Object.entries(doc.images || {})) {
      const ext = (v.ext || 'png').toLowerCase().replace('jpeg', 'jpg'), id = 'BIN' + String(bi++).padStart(4, '0');
      imgs.set(k, { id, ext }); bins.push({ id, ext, bytes: v.bytes });
    }
    const paras = [...(doc.head || []).map(p => ({ ...p, _head: true })), ...(doc.paras || [])];
    let body = '', text = [];
    // 용지: A4(기본) 또는 A3(시험지 양식). 여백은 mm
    const pg = doc.paper === 'A3' ? { w: 84188, h: 119055, l: 20, r: 20, t: 12, b: 12, hd: 8, ft: 10 }
      : doc.paper === 'A4F' ? { w: 59528, h: 84186, l: 14, r: 14, t: 10, b: 10, hd: 6, ft: 8 }   // A4 시험지 양식(여백 좁게)
      : { w: 59528, h: 84186, l: 30, r: 30, t: 20, b: 15, hd: 15, ft: 15 };
    const gap = Math.round((doc.colGap || 8) * MM), bodyW = pg.w - Math.round((pg.l + pg.r) * MM);
    const colW = doc.cols === 2 ? Math.floor((bodyW - gap) / 2) : bodyW;
    SC = doc.scale || 1; HS = doc.headScale || 1;
    const colXml = n => n === 2 ? `<hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="2" sameSz="1" sameGap="${gap}"><hp:colLine type="SOLID" width="0.12 mm" color="#000000"/></hp:colPr></hp:ctrl>` : '<hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl>';
    const secHead = HWPX_SKEL.secHead.replace(/<hp:pagePr [^>]*>\s*<hp:margin [^>]*\/>/, `<hp:pagePr landscape="WIDELY" width="${pg.w}" height="${pg.h}" gutterType="LEFT_ONLY"><hp:margin header="${Math.round(pg.hd * MM)}" footer="${Math.round(pg.ft * MM)}" gutter="0" left="${Math.round(pg.l * MM)}" right="${Math.round(pg.r * MM)}" top="${Math.round(pg.t * MM)}" bottom="${Math.round(pg.b * MM)}"/>`);
    const foot = doc.footer ? footerXml({ ...doc.footer, w: bodyW, h: 1800 }) : '';
    const firstBody = paras.findIndex(p => !p._head);
    paras.forEach((p, i) => {
      if (p.box) p = { ...p, runs: [{ box: { w: colW - 200, paras: p.box } }] };
      if (p.choiceGrid) p = { ...p, runs: [{ grid: choiceGrid(p.choiceGrid, colW - 200) }] };
      if (p.choiceTab) p = { ...p, runs: [{ grid: choiceTabGrid(p.choiceTab, colW - 200) }] };
      if (p.full) p = { ...p, runs: p.full(bodyW, colW) };
      const runs = (p.runs || []).map(r => runXml(r, imgs)).join('') || '<hp:run charPrIDRef="0"><hp:t/></hp:run>';
      const pid = p.keep ? KEEP[PARA[p.align] || 0] : PARA[p.align] || 0;
      if (i === 0) {
        const col = colXml(p._head ? 1 : doc.cols);
        body += secHead.replace(/^[\s\S]*?(<hp:p )/, '$1').replace('paraPrIDRef="0"', `paraPrIDRef="${pid}"`) + col + foot + '</hp:run>' + runs + '</hp:p>';
      } else if (i === firstBody && paras[0]._head && doc.cols === 2) {
        // 머리(1단) 다음부터 2단으로 바꿔요
        body += `<hp:p id="${nid()}" paraPrIDRef="${pid}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">${colXml(2)}</hp:run>${runs}</hp:p>`;
      } else body += `<hp:p id="${nid()}" paraPrIDRef="${pid}" styleIDRef="0" pageBreak="${p.pageBreak ? 1 : 0}" columnBreak="${p.colBreak ? 1 : 0}" merged="0">${runs}</hp:p>`;
      text.push(p.runs?.[0]?.box ? p.runs[0].box.paras.map(b => (b.runs || []).map(r => r.t || '').join('')).join('\n') : (p.runs || []).map(r => r.t || (r.eq != null ? r.eq : '')).join(''));
    });
    if (!paras.length) body += secHead.replace(/^[\s\S]*?(<hp:p )/, '$1') + '<hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl></hp:run><hp:run charPrIDRef="0"><hp:t/></hp:run></hp:p>';
    SC = 1; HS = 1;
    const secOpen = HWPX_SKEL.secHead.match(/^[\s\S]*?<hs:sec[^>]*>/)[0];
    const section = secOpen + body + '</hs:sec>';
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const mime = { png: 'image/png', jpg: 'image/jpg', gif: 'image/gif', bmp: 'image/bmp' };
    const hpf = HWPX_SKEL.hpfHead.replace(/<opf:title\/>|<opf:title>[^<]*<\/opf:title>/, `<opf:title>${esc(doc.title || '')}</opf:title>`)
      .replace(/(name="CreatedDate" content="text">)[^<]*/, `$1${now}`).replace(/(name="ModifiedDate" content="text">)[^<]*/, `$1${now}`)
      .replace(/(name="date" content="text">)[^<]*/, '$1')
      + '<opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/>'
      + bins.map(b => `<opf:item id="${b.id}" href="BinData/${b.id}.${b.ext}" media-type="${mime[b.ext] || 'image/png'}" isEmbeded="1"/>`).join('')
      + '</opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>';
    const files = [
      { name: 'mimetype', data: enc.encode('application/hwp+zip') },
      { name: 'version.xml', data: enc.encode(HWPX_SKEL.version) },
      { name: 'Contents/header.xml', data: enc.encode(header()) },
      { name: 'Contents/section0.xml', data: enc.encode(section) },
      { name: 'settings.xml', data: enc.encode(HWPX_SKEL.settings) },
      { name: 'Preview/PrvText.txt', data: enc.encode(text.join('\r\n').slice(0, 1000)) },
      { name: 'META-INF/container.xml', data: enc.encode(HWPX_SKEL.container) },
      { name: 'META-INF/manifest.xml', data: enc.encode(HWPX_SKEL.manifest) },
      { name: 'META-INF/container.rdf', data: enc.encode(HWPX_SKEL.rdf) },
      { name: 'Contents/content.hpf', data: enc.encode(hpf) },
      ...bins.map(b => ({ name: `BinData/${b.id}.${b.ext}`, data: b.bytes })),
    ];
    return zip(files);
  }

  // ---------- typed → 문단 ----------
  // "글 $수식$ [[그림1]]" → runs
  function lineRuns(line, figKey) {
    const runs = []; const re = /\$([^$]+)\$|\[\[그림\s*(\d+)\]\]/g; let last = 0, m;
    while ((m = re.exec(line))) {
      if (m.index > last) runs.push({ t: line.slice(last, m.index) });
      if (m[1] != null) runs.push({ eq: m[1] }); else { const f = figKey(+m[2]); if (f) runs.push(f); }
      last = re.lastIndex;
    }
    if (last < line.length) runs.push({ t: line.slice(last) });
    return runs;
  }
  // 본문 줄을 나눠요: '<보기>' 줄 다음의 ㄱ. ㄴ. ㄷ. 줄(이어지는 줄 포함)을 상자 하나로
  function bogiSplit(lines) {
    const out = []; let box = null;
    for (const ln of lines) {
      if (/^\s*[<〈＜《]\s*보\s*기\s*[>〉＞》]\s*$/.test(ln)) { box = { box: true, items: [] }; out.push(box); continue; }
      if (box && (/^\s*[ㄱ-ㅎ]\s*[.)]/.test(ln) || (box.items.length && ln.trim() && !/^\s*[①-⑩]/.test(ln) && !/[?？]\s*$/.test(ln)))) { box.items.push(ln); continue; }
      box = null; out.push({ ln });
    }
    return out.map(x => x.box && !x.items.length ? { ln: '<보기>' } : x);
  }
  const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];
  /* 선지 길이 → 한 줄에 몇 개(3·2·1). 글자 수를 대충 너비로 봐요(한글 1, 영문·숫자 0.55, 수식은 스크립트 길이의 0.5) */
  const textW = c => { let w = 0; String(c).replace(/\$([^$]*)\$/g, (_, e) => { w += e.replace(/\b(rm|it|over|sqrt|LEFT|RIGHT)\b|[{}^_~` ]/g, '').length * 0.6; return ''; }).replace(/\[\[그림\d+\]\]/g, () => { w += 99; return ''; }).split('').forEach(ch => { w += /[\u3131-\uD7A3①-⑳]/.test(ch) ? 1 : ch === ' ' ? 0.35 : 0.55; }); return w; };
  function choicePer(ch, colChars) { const m = Math.max(...ch.map(textW)) + 2.5; return m <= colChars / 3 ? 3 : m <= colChars / 2 ? 2 : 1; }
  // 선지 표: 테두리 없는 칸에 ①②③ / ④⑤ 처럼
  function choiceGrid(cg, w) {
    const per = cg.per, cw = Math.floor(w / per), rows = [];
    for (let i = 0; i < cg.items.length; i += per) rows.push(cg.items.slice(i, i + per).map(runs => ({ paras: [{ align: 'PLAIN', runs }], h: 1300, va: 'CENTER' })));
    rows.forEach(r => { while (r.length < per) r.push({ paras: [{}], h: 1300 }); });
    return { widths: Array(per).fill(cw), rows, bf: 5, pad: [0, 120], mt: 150, mb: 150 };
  }
  /* ---------- 표로 된 선지(정서진 12-26) ---------- */
  // '|'로 칸 나누기. 수식($…$) 안의 '|'(절댓값)는 그대로 둬요
  function splitCells(c) {
    const out = ['']; String(c ?? '').split(/(\$[^$]*\$)/).forEach((p, i) => { if (i % 2) out[out.length - 1] += p; else p.split('|').forEach((x, k) => { if (k) out.push(x); else out[out.length - 1] += x; }); });
    return out.map(x => x.trim());
  }
  const joinCells = cells => cells.map(x => String(x ?? '').replace(/\s*\n\s*/g, ' ').trim()).join(' | ');
  // typed → { head, rows, line } (표 선지가 아니면 null). 칸 수가 안 맞으면 빈칸으로 맞춰요
  function choiceTable(t) {
    const ct = t && t.choice_table, ch = ((t && t.choices) || []).filter(c => String(c).trim() !== '');
    if (!ct || typeof ct !== 'object' || !ch.length) return null;
    const rows = ch.map(splitCells), head = (Array.isArray(ct.head) ? ct.head : []).map(x => String(x ?? '').trim());
    const n = Math.max(head.length, ...rows.map(r => r.length)); if (n < 2) return null;
    const pad = r => [...r, ...Array(n - r.length).fill('')];
    return { head: pad(head), rows: rows.map(pad), line: ct.line !== false };
  }
  // 칸 너비(글자 수). 수식은 상자 크기로 재요
  // 칸 너비용 글자 폭(함초롬바탕을 한글 뷰어에서 잰 값). textW 는 대문자를 좁게 봐서 NaOH·HCHO 가 칸 안에서 두 줄이 됐어요
  const chW = ch => /[MWm%]/.test(ch) ? 0.92 : /[A-Zw]/.test(ch) ? (/[IJ]/.test(ch) ? 0.33 : 0.75) : /[.,:()·ijlft]/.test(ch) ? 0.37 : ch === ' ' ? 0.5 : ch < '\u0250' ? 0.62 : 1;
  const cellW = c => { let w = 0; const s = String(c).replace(/\$([^$]*)\$/g, (_, e) => { try { w += EqM.measure(e.trim()).width / 1100 + 0.2; } catch { w += textW('$' + e + '$'); } return ''; }); for (const ch of s) w += chW(ch); return w; };
  /* 표 선지 배치. chars = 한 줄 글자 수. → { per(한 줄에 몇 개), num(번호 칸), w[칸], gap(칸 사이), bgap(묶음 사이) } 모두 글자 수
     테두리 있는 표는 한 줄에 하나, 없는 표는 좁으면 원본 시험지처럼 두 개씩(①② / ③④ / ⑤) */
  function tabLayout(T, chars) {
    const pad = T.line ? 1.6 : 0.3, num = T.line ? 2.4 : 1.8;
    let w = T.head.map((h, j) => Math.max(T.line ? 3 : 2, ...[h, ...T.rows.map(r => r[j])].map(c => cellW(c) + pad)));
    const n = w.length, sum = () => w.reduce((a, b) => a + b, 0);
    let gap = T.line ? 0 : 1.2; const block = () => num + sum() + gap * n;
    if (!T.line && T.rows.length > 3 && block() * 2 + 1 <= chars) return { per: 2, num, w, gap, bgap: Math.min(3, chars - block() * 2) };
    const room = chars - num - gap * n;
    if (sum() > room) {   // 넘치면 넓은 칸부터 줄여요(칸 안에서 줄이 바뀌어요)
      let cap = Math.max(...w); const fit = c => w.reduce((a, b) => a + Math.min(b, c), 0);
      while (cap > 2 && fit(cap) > room) cap -= 0.1;
      w = w.map(x => Math.min(x, cap)); }
    else if (!T.line) gap = Math.min(3.5, gap + (room - sum()) / n);
    return { per: 1, num, w, gap, bgap: 0 };
  }
  function choiceTabGrid(ct, maxW) {
    const T = ct.T, U = 1000 * SC, L = tabLayout(T, maxW / U), run = c => [{ align: 'CENTER', runs: ct.runs(c) }], u = x => Math.max(200, Math.round(x * U));
    // 여러 줄이 되는 칸이 있어도 한글이 글에 맞춰 늘려요
    if (T.line) return { widths: [u(L.num), ...L.w.map(u)], bf: 3, pad: [100, 90], mt: 200, mb: 200, rows: [
      ...(T.head.some(Boolean) ? [[{ paras: [{}], bf: 6, h: 1500 }, ...T.head.map(h => ({ paras: run(h), bf: 6, h: 1500 }))]] : []),
      ...T.rows.map((r, i) => [{ paras: [{ align: 'CENTER', runs: [{ t: CIRC[i] || String(i + 1) }] }], h: 1400 }, ...r.map(c => ({ paras: run(c), h: 1400 }))])] };
    const n = T.head.length, one = [u(L.num), ...L.w.flatMap(w => [u(w), u(L.gap)])], widths = [], hasHead = T.head.some(Boolean);
    for (let k = 0; k < L.per; k++) { widths.push(...one); if (k < L.per - 1) widths[widths.length - 1] += u(L.bgap); }
    const E = { paras: [{}], h: 1300 }, blk = (num, cells, bf) => [{ paras: [{ align: 'PLAIN', runs: num ? [{ t: num }] : [] }], h: 1300 }, ...cells.flatMap(c => [{ paras: c === '' ? [{}] : run(c), bf: bf && c !== '' ? bf : 5, h: 1300 }, E])];
    const rows = hasHead ? [Array.from({ length: L.per }, () => blk('', T.head, 7)).flat()] : [];
    for (let i = 0; i < T.rows.length; i += L.per) rows.push(Array.from({ length: L.per }, (_, k) => T.rows[i + k] ? blk(CIRC[i + k] || String(i + k + 1), T.rows[i + k]) : Array(1 + n * 2).fill(E)).flat());
    return { widths, rows, bf: 5, pad: [0, 90], mt: 150, mb: 150 };
  }
  /* 글 선지 → 표로 바꿔 보기(편집 화면 '표로 바꾸기', 예전 타이핑 고치기). 빗금·쉼표·'-'로 이어 쓴 것, '㉠ a, ㉡ b'처럼 제목이 칸마다 들어간 것을 알아봐요.
     → { head, rows } 또는 null */
  function guessTable(choices) {
    const ch = (choices || []).map(c => String(c).trim()).filter(Boolean); if (ch.length < 2) return null;
    const cut = (c, re) => { const out = ['']; c.split(/(\$[^$]*\$)/).forEach((p, i) => { if (i % 2) out[out.length - 1] += p; else p.split(re).forEach((x, k) => { if (k) out.push(x); else out[out.length - 1] += x; }); }); return out.map(x => x.trim().replace(/,$/, '').trim()); };
    let rows = null;
    // 1) '|' 2) ㉠·(가) 같은 제목이 칸마다 3) 빗금·쉼표·줄표
    const LAB = /(?:^|[\s,]+)(?=(?:[㉠-㉭]|\([가-하]\))\s)/, ok = R => { const n = R[0].length; return n > 1 && R.every(r => r.length === n && r.every(Boolean)) ? R : null; };
    rows = ok(ch.map(splitCells));
    if (!rows) { const R = ch.map(c => cut(c, LAB).filter(Boolean)), h = R[0].map(x => x.split(/\s/)[0]); if (R.every(r => r.length === h.length && r.every((x, j) => x.split(/\s/)[0] === h[j]))) rows = ok(R); }
    for (const re of [/\s\/\s/, /,\s+/, /\s[-–—]\s/]) if (!rows) rows = ok(ch.map(c => cut(c, re)));
    if (!rows) return null;
    const tok = c => c.match(/\$[^$]*\$|[^\s$]+|\s+/g) || [];
    const head = rows[0].map((_, j) => { const T = rows.map(r => tok(r[j])); let k = 0;
      while (T.every(a => a.length > k + 1 && a[k] === T[0][k])) k++;
      const h = T[0].slice(0, k).join('').trim().replace(/[:=]$/, '').trim(); if (h) rows.forEach((r, i) => { r[j] = T[i].slice(k).join('').trim().replace(/^[:=]\s*/, ''); });
      return h; });
    return { head, rows };
  }
  /* 한글 파일을 읽을 때: 표 줄은 '| 중성 | 염기성'처럼 읽혀요 → 표 선지로 */
  function readTable(q) {
    const cells = c => splitCells(c.replace(/\n[\s\S]*$/, '')).filter(Boolean), ch = q.choices || []; if (ch.length < 3 || !ch.every(c => /^\|/.test(c))) return q;
    const rows = ch.map(cells), n = rows[0].length; if (n < 2 || rows.some(r => r.length !== n)) return q;
    const L = q.stem.split('\n'), h = splitCells(L[L.length - 1] || '').filter(Boolean), isHead = L.length > 1 && /\|/.test(L[L.length - 1]) && h.length >= n && h.length % n === 0;
    return { ...q, stem: (isHead ? L.slice(0, -1) : L).join('\n').trim(), choices: rows.map(joinCells), choice_table: { head: isHead ? h.slice(0, n) : Array(n).fill(''), line: h.length <= n } };
  }
  // 문제 하나 → 문단들. opts: {num, code, withAnswer, figKey:(n)=>run|null}
  function questionParas(q, opts = {}) {
    const fk = opts.figKey || (() => null), out = [];
    const lines = String(q.stem || '').split('\n');
    bogiSplit(lines).forEach((seg, i) => {
      if (seg.box) { out.push({ box: [{ align: 'CENTER', runs: [{ t: '< 보 기 >' }] }, ...seg.items.map(ln => ({ align: 'CHOICE', runs: lineRuns(ln, fk) }))] }); return; }
      const runs = lineRuns(seg.ln, fk);
      if (i === 0 && opts.num != null) runs.unshift({ t: opts.num + '. ', num: true });
      if (i === 0 && opts.pts) runs.push({ t: ` [${opts.pts}점]` });   // 배점 표시(시험지 만들기)
      // 그림만 있는 줄은 가운데로
      const onlyImg = runs.length && runs.every(r => r.img != null || (r.t != null && !r.t.trim()));
      out.push(onlyImg ? { align: 'CENTER', runs: runs.filter(r => r.img != null) } : { runs });
    });
    const ch = (q.choices || []).filter(c => String(c).trim() !== ''), T = choiceTable(q);
    if (T) out.push({ align: T.line ? 'CENTER' : undefined, choiceTab: { T, runs: c => lineRuns(c, fk) } });
    else if (ch.length) {
      // 짧으면 ①②③ / ④⑤ 처럼 칸을 맞춰(표), 길면 한 줄에 하나씩 내어쓰기
      const per = choicePer(ch, opts.colChars || 40);
      if (per > 1) out.push({ choiceGrid: { per, items: ch.map((c, i) => [{ t: CIRC[i] + ' ' }, ...lineRuns(String(c), fk)]) } });
      else ch.forEach((c, i) => out.push({ align: 'CHOICE', runs: [{ t: CIRC[i] + ' ' }, ...lineRuns(String(c), fk)] }));
    }
    if (opts.code) out.push({ runs: [{ t: '[' + opts.code + ']', code: true }] });
    if (opts.withAnswer) {
      out.push({ runs: [{ t: '정답: ', b: true }, { t: String(q.answer || '') }] });
      if (q.explain) String(q.explain).split('\n').forEach(ln => out.push({ runs: lineRuns(ln, fk) }));
    }
    return out;
  }

  // ---------- 읽기 (HWPX → typed) ----------
  async function read(bytes) {
    const files = await unzip(bytes), dec = new TextDecoder();
    const secs = Object.keys(files).filter(n => /^Contents\/section\d+\.xml$/.test(n)).sort();
    const hpf = files['Contents/content.hpf'] ? dec.decode(files['Contents/content.hpf']) : '';
    const binHref = {}; for (const m of hpf.matchAll(/<opf:item id="([^"]+)" href="([^"]+)"/g)) binHref[m[1]] = m[2];
    const lines = [], figs = [], notes = []; wm.hit = false;
    for (const s of secs) {
      const doc = new DOMParser().parseFromString(dec.decode(files[s]), 'application/xml');
      for (const p of doc.getElementsByTagNameNS('*', 'p')) {
        if (p.parentNode && p.parentNode.localName !== 'sec') continue; // 표 안 문단은 표 처리에서
        const note = noteOf(p, files, binHref);
        let t = paraText(p, figs, files, binHref);
        if (note) t = t.replace(/^\s*zb\s*/, '');   // 문제 시작 표시(숨은 'zb' 글자)
        lines.push(t); notes.push(note);
      }
    }
    // 숨은 출처 표시(예: '족보닷컴(zocbo.com) … 무단으로 배포' 와 ==== 줄)는 문제에 넣지 않아요
    const clean = l => { const parts = String(l).split('\n'), ok = parts.filter(x => !(WM.test(x) || /^\s*[=＝]{5,}\s*$/.test(x) || /^\s*from\s*$/.test(x) && parts.some(y => WM.test(y))));
      if (ok.length < parts.length) wm.hit = true; return ok.length || !parts.length ? ok.join('\n') : null; };
    const kept = [];
    for (const l of lines) { const c = clean(l); if (c != null) kept.push(c); }
    /* 미주(각주)로 정답·해설을 단 문제 파일(문제은행 사이트 형식): 미주가 달린 문단 = 문제 시작, 미주 번호 = 문항 번호.
       이때는 본문의 '1)' 같은 번호로 나누지 않아요. */
    let qs = null;
    if (notes.filter(Boolean).length >= 1) {
      qs = []; let cur = null;
      lines.forEach((l, i) => { const n = notes[i]; if (n) { cur = { num: n.num, body: [], answer: n.answer, explain: n.explain }; qs.push(cur); }
        const c = clean(l); if (cur && c != null) cur.body.push(c); });
      qs = qs.map(q => ({ ...splitChoices(q.body.join('\n')), num: q.num, answer: q.answer, explain: q.explain }));
    }
    return { lines: kept, figs, qs, watermark: wm.hit };
  }
  const CIRC_N = '①②③④⑤⑥⑦⑧⑨';
  /* 문단에 달린 미주 → { num, answer, explain }. 정답 칸의 동그라미 숫자 그림도 글자로 읽어요. */
  function noteOf(p, files, binHref) {
    const en = [...p.getElementsByTagNameNS('*', 'endNote'), ...p.getElementsByTagNameNS('*', 'footNote')][0];
    if (!en) return null;
    const num = +en.getAttribute('number') || null;
    const txt = [...en.getElementsByTagNameNS('*', 'p')].filter(x => x.parentNode && x.parentNode.localName === 'subList' && x.parentNode.parentNode === en)
      .map(x => paraText(x, [], files, binHref)).join('\n').replace(/\[\[그림\d+\]\]/g, '');
    const a = txt.match(/\[정답\]([\s\S]*?)(?=\[해설\]|$)/), e = txt.match(/\[해설\]([\s\S]*)$/);
    let answer = a ? a[1].trim() : '';
    const circ = [...answer].filter(ch => CIRC_N.includes(ch)).map(ch => CIRC_N.indexOf(ch) + 1);
    if (circ.length) answer = circ.join(',');
    return { num, answer, explain: e ? e[1].trim() : '' };
  }
  function splitChoices(all) {
    const parts = all.split(/(?=[①②③④⑤])/), choices = [];
    for (const p of parts.slice(1)) choices.push(p.replace(/^[①②③④⑤]\s*/, '').trim());
    return readTable({ stem: parts[0].trim(), choices });
  }
  const WM = /족보닷컴|zocbo\.com|무단\s*으로\s*(배포|복제)|재판매\s*시\s*법적|무단\s*(배포|복제|전재)\s*금지/i;
  const wm = { hit: false };
  /* 수식 스크립트에 줄바꿈으로 숨겨 둔 출처 문구('from' + ==== 줄 + 안내문)를 잘라내요. 한글 수식은 줄바꿈을 띄어쓰기로 봐요. */
  function cleanEq(src) {
    const L = String(src).split(/\r?\n/); let end = L.length;
    for (let i = 0; i < L.length; i++) if (/^\s*[=＝]{5,}/.test(L[i]) || WM.test(L[i])) { end = i; break; }
    if (end < L.length) wm.hit = true;
    const keep = L.slice(0, end); while (keep.length && /^\s*(from)?\s*$/.test(keep[keep.length - 1]) && end < L.length) keep.pop();
    return keep.join(' ').replace(/\s+/g, ' ').trim();
  }
  function paraText(p, figs, files, binHref) {
    let out = '';
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType !== 1) continue;
        const ln = c.localName;
        if (ln === 't') { let tx = ''; for (const k of c.childNodes) tx += k.nodeType === 3 ? k.nodeValue : k.localName === 'lineBreak' ? '\n' : (k.localName === 'tab' || k.localName === 'nbSpace' || k.localName === 'fwSpace') ? ' ' : k.textContent;
          out += tx.replace(/[\u{F0000}-\u{FFFFD}\uE000-\uF8FF]/gu, '•'); }   // 한글 전용 글머리 기호(사용자 영역 글자)   // 한글 전용 글머리 기호(사용자 영역 글자)
        else if (ln === 'equation') { const sc = [...c.childNodes].find(x => x.localName === 'script');
          // 흰 글씨 수식은 숨은 글이에요(출처 표시 등) → 빼요
          if (/^#?f{6}$/i.test((c.getAttribute('textColor') || '').replace('#', ''))) { if (sc && WM.test(sc.textContent)) wm.hit = true; continue; }
          const e = sc ? cleanEq(sc.textContent) : ''; if (e) out += '$' + e + '$'; }
        else if (ln === 'endNote' || ln === 'footNote') continue;
        else if (ln === 'pic') {
          const img = c.getElementsByTagNameNS('*', 'img')[0], sz = [...c.childNodes].find(x => x.localName === 'sz');
          // 선지·정답 번호를 작은 동그라미 숫자 그림(원본 이름 '3.jpg')으로 넣은 파일 → 글자 ③ 으로
          const cm = [...c.childNodes].find(x => x.localName === 'shapeComment'), nm = cm && cm.textContent.match(/원본 그림의 이름:\s*(\d)\.(?:jpe?g|png|bmp|gif)/i);
          if (nm && +nm[1] >= 1 && +nm[1] <= 9 && sz && +sz.getAttribute('width') <= 1500 && +sz.getAttribute('height') <= 1500) { out += CIRC_N[+nm[1] - 1] + ' '; continue; }
          const ref = img && img.getAttribute('binaryItemIDRef'), href = binHref[ref];
          figs.push({ ref, href, bytes: href && files[href], w_mm: sz ? +sz.getAttribute('width') / MM : 40, h_mm: sz ? +sz.getAttribute('height') / MM : 30 });
          out += `[[그림${figs.length}]]`;
        } else if (ln === 'tbl') {
          const rows = [...c.getElementsByTagNameNS('*', 'tr')].map(tr => [...tr.getElementsByTagNameNS('*', 'tc')].map(tc => [...tc.getElementsByTagNameNS('*', 'p')].map(pp => paraText(pp, figs, files, binHref)).join(' ')).join(' | '));
          out += '\n' + rows.join('\n') + '\n';
        } else if (ln === 'run' || ln === 'ctrl' || ln === 'container' || ln === 'drawText' || ln === 'subList' || ln === 'rect') walk(c);
      }
    };
    walk(p); return out;
  }
  // 문단 줄들 → 문제들로 나누기 ("1." "2)" "3번" 으로 시작하는 줄 기준)
  function splitQuestions(lines) {
    const qs = []; let cur = null;
    for (const raw of lines) {
      const ln = raw.replace(/\s+$/, '');
      const m = ln.match(/^\s*(\d{1,3})\s*(?:[.)]|번)\s*(.*)$/);
      if (m) { cur = { num: +m[1], body: [m[2]] }; qs.push(cur); }
      else if (cur) cur.body.push(ln);
    }
    return qs.map(q => {
      const all = q.body.join('\n'); const choices = [];
      const parts = all.split(/(?=[①②③④⑤])/);
      const stem = parts[0].trim();
      for (const p of parts.slice(1)) choices.push(p.replace(/^[①②③④⑤]\s*/, '').trim());
      return readTable({ num: q.num, stem, choices });
    });
  }
  return { build, zip, unzip, questionParas, lineRuns, read, splitQuestions, bogiSplit, splitCells, joinCells, choiceTable, tabLayout, guessTable, MM };
})();
if (typeof module !== 'undefined') module.exports = Hwpx;
