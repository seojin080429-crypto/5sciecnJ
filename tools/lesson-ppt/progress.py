#!/usr/bin/env python3
"""수업 PPT 진도(lesson_units) 값을 만드는 도구.
수업 PPT 폴더(<과목>/<코드>/Zero. … .html)를 읽어 '다 만든 단원·장 수·파일 SHA-256'을 SQL로 적어요.
교재 단원과 쪽수는 units.json(교재 차례·본문 쪽)이 기준이에요. 새 교재가 생기면 units.json에 단원을 먼저 넣어요.

  python3 -I tools/lesson-ppt/progress.py /mnt/project-files > 새_마이그레이션_값.sql

PPT를 새로 만들거나 고친 뒤 이 SQL을 다음 번호 마이그레이션으로 넣으면 화면의 '만든 것'과 '예전 판' 표시가 바뀌어요.
자료실에 올리는 일(ops.lesson_import)이 끝나면 089의 트리거가 알아서 '자료실'까지 바꿔요."""
import glob, hashlib, json, os, re, sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files'
UNITS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'units.json'), encoding='utf8'))
FOLDER = {'통합과학1': '통합과학'}          # 과목 이름과 폴더 이름이 다른 것
q = lambda s: 'null' if s is None else "'" + str(s).replace("'", "''") + "'"

rows, none = [], []
for u in UNITS:
    fs = glob.glob(os.path.join(ROOT, FOLDER.get(u['subject'], u['subject']), u['code'], 'Zero. *.html'))
    if len(fs) > 1: sys.exit(f"{u['subject']} {u['code']}: HTML이 {len(fs)}개예요. 하나만 남겨 주세요.")
    sha = slides = None
    if fs:
        b = open(fs[0], 'rb').read(); sha = hashlib.sha256(b).hexdigest()
        h = b.decode('utf8'); slides = len(re.findall(r'<section\b[^>]*class="[^"]*\bslide', h[h.find('<body'):]))
    else: none.append(f"{u['subject']} {u['code']}")
    rows.append(f"({q(u['subject'])}, {q(u['code'])}, {q(u['big'])}, {q(u['name'])}, {q(u['pages'])}, {q('done' if fs else 'none')}, {slides or 'null'}, {q(sha)})")
print('insert into public.lesson_units (subject, code, big, name, pages, state, slides, html_sha256) values')
print(',\n'.join(rows))
print('''on conflict (subject, code) do update set big = excluded.big, name = excluded.name, pages = excluded.pages,
  state = case when excluded.state = 'done' then 'done' else lesson_units.state end,
  slides = coalesce(excluded.slides, lesson_units.slides), html_sha256 = coalesce(excluded.html_sha256, lesson_units.html_sha256);''')
print(f"만든 수업 PPT {len(rows) - len(none)}/{len(rows)}개" + (' · 아직: ' + ', '.join(none) if none else ''), file=sys.stderr)
