# Railway 이전 (Supabase → Railway, 선생님 명의)

계획 문서: https://claude.ai/artifact/Vvfw9PqBAPMbVoq5Dk4yFS

Supabase 와 주소 모양이 같은 최소 구성을 Railway 에 올려요. 화면(supabase-js)·SQL·RLS 는 그대로 쓰고 서버 주소만 바뀌어요.

| Railway 서비스 | 무엇 | 소스 |
| --- | --- | --- |
| `Postgres` | DB | Railway Postgres 템플릿 (18, 싱가포르). Supabase 17 → 18 로 옮겨요 |
| `auth` | 로그인 서버 GoTrue | Docker 이미지 `supabase/gotrue:v2.199.0` |
| `rest` | 자동 API PostgREST | Docker 이미지 `postgrest/postgrest:v14.1` |
| `api` | 입구 서버 (공개 주소 하나) + 배포 때 마이그레이션 | 이 저장소, `railway/api/Dockerfile` |
| `sms` | 알림톡·문자 발송 (고정 IP) | 이 저장소, Root Directory `sms-server` |
| `transfer` | 이관 작업 (한 번만 실행) | 이 저장소, Root Directory `railway/transfer` |

공개 주소는 `api` 와 `sms` 만 만들어요. `auth`·`rest`·`Postgres` 는 내부망(`*.railway.internal`)으로만 접근해요.

## 1. 비밀값 만들기

```
cd railway/api && npm ci && node keys.mjs
```
`JWT_SECRET`, `AUTHENTICATOR_PASSWORD`, `AUTH_DB_PASSWORD`, `ANON_KEY`(화면에 넣는 공개 키)가 나와요. Railway 변수에만 넣고 저장소·채팅에는 두지 않아요.
Railway 에서는 프로젝트 공유 변수(Shared Variables)로 `JWT_SECRET` 을 한 번 넣고 각 서비스가 `${{shared.JWT_SECRET}}` 로 참조해요.

## 2. 서비스 변수

**api** (Settings: Config-as-code 경로 `railway/api/railway.json`, 공개 도메인 생성)
```
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_SECRET=${{shared.JWT_SECRET}}
AUTHENTICATOR_PASSWORD=...
AUTH_DB_PASSWORD=...
AUTH_URL=http://${{auth.RAILWAY_PRIVATE_DOMAIN}}:9999
REST_URL=http://${{rest.RAILWAY_PRIVATE_DOMAIN}}:3000
PUBLIC_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
STAFF_DATA_KEY=${{shared.STAFF_DATA_KEY}}   # 조교 계좌번호·주민번호 암호 열쇠. 바꾸거나 지우면 저장된 번호를 못 풀어요
MIGRATIONS_BASELINE=018
# 전환 전에는 /config 가 Supabase 를 가리키게:
SWITCH_URL=https://yiwyuswjgfwygwfsqiqo.supabase.co
SWITCH_KEY=sb_publishable_1xCdTRFGthd1IIE6GmEutA_VC_pGdKP
```
배포 순서상 `api` 를 먼저 배포해요. pre-deploy 의 `migrate.mjs` 가 역할·스키마(bootstrap)를 만들어야 `auth` 가 접속할 수 있어요.

**auth**
```
PORT=9999
GOTRUE_API_HOST=::
API_EXTERNAL_URL=https://<api 공개 주소>/auth/v1
GOTRUE_DB_DRIVER=postgres
GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:<AUTH_DB_PASSWORD>@${{Postgres.RAILWAY_PRIVATE_DOMAIN}}:5432/railway?search_path=auth
GOTRUE_SITE_URL=https://seojin080429-crypto.github.io/5sciecnJ/
GOTRUE_JWT_SECRET=${{shared.JWT_SECRET}}
GOTRUE_JWT_EXP=3600
GOTRUE_JWT_AUD=authenticated
GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated
GOTRUE_JWT_ADMIN_ROLES=service_role
GOTRUE_DISABLE_SIGNUP=true
GOTRUE_EXTERNAL_EMAIL_ENABLED=true
GOTRUE_MAILER_AUTOCONFIRM=true
```

**rest**
```
PGRST_DB_URI=postgres://authenticator:<AUTHENTICATOR_PASSWORD>@${{Postgres.RAILWAY_PRIVATE_DOMAIN}}:5432/railway
PGRST_DB_SCHEMAS=public
PGRST_DB_ANON_ROLE=anon
PGRST_JWT_SECRET=${{shared.JWT_SECRET}}
PGRST_SERVER_HOST=*
PGRST_SERVER_PORT=3000
```

**transfer** (Restart Policy = Never, 실행할 때만 배포)
```
SOURCE_DATABASE_URL=<Supabase > Connect > Session pooler 주소, 비밀번호 포함>
TARGET_DATABASE_URL=${{Postgres.DATABASE_URL}}
RESET=1        # 리허설을 다시 할 때만
```

## 3. 이관

1. `api` → `auth` → `rest` 순서로 배포 (빈 DB 에 기본 설정과 auth 표가 생겨요)
2. `transfer` 배포 → 로그에 비교표가 나오고 마지막 줄이 `결과: 모두 같아요` 여야 해요
3. `api` 를 다시 배포 → 로그에 `기준점 기록: …개 (018 까지)`
4. 직원은 새 서버로 바뀐 뒤 한 번 다시 로그인해요 (비밀번호는 그대로)

2026-12-08 기준 실제 Supabase DB 에는 010·011·012 가 적용돼 있지 않아요. 이관은 파일이 아니라 실제 DB 를 그대로 복사하니 결과도 똑같아요.
기준점은 018 까지 전부 '적용됨'으로 기록돼요 (010 은 '건너뜀'). 011·012 를 나중에 쓰려면 새 번호 파일로 다시 만들어요.

## 4. 이후 DB 변경

`supabase/migrations/` 에 다음 번호 파일(예: `019_….sql`)을 추가하고 push 하면, `api` 배포 전에 아직 적용하지 않은 파일만 순서대로 실행돼요.
파일마다 트랜잭션이라 실패하면 그 파일은 되돌려지고 배포가 멈춰요. 기존 서버는 계속 돌아가요. 기록은 `ops.schema_migrations`.

## 로컬 리허설

```
cd railway/rehearsal && npm ci && ./rehearse.sh
```
가짜 Supabase(실제 Supabase 이미지 + 실제 DB 에 있는 마이그레이션 + 가짜 학생 40명)를 만들고, 같은 구성으로 옮긴 뒤,
화면과 같은 호출(supabase-js) 23가지를 확인해요: 학부모 링크, 관리자·조교 로그인(이관된 비밀번호), 반별 권한, 출결 입력, 관리자 함수, 입구 서버 보안.

## 할 일 → 노션 (선택)

`api` 서비스 변수에 둘 다 넣으면 켜져요. 없으면 꺼져 있어요(로그 `노션 할 일 동기화: 꺼짐`).
```
NOTION_TOKEN=<노션 내부 통합 비밀 키>
NOTION_TODO_PAGE=<데이터베이스를 만들 노션 페이지 주소>
```
1. https://www.notion.so/profile/integrations 에서 새 통합(Internal) 만들기 → 비밀 키 복사 → Railway `api` 변수 `NOTION_TOKEN` 에만 넣기
2. 노션에서 할 일을 둘 페이지 → 오른쪽 위 `…` → 연결(Connections) → 방금 만든 통합 추가 → 그 페이지 주소를 `NOTION_TODO_PAGE` 에 넣기
3. api 가 다시 켜지면 그 페이지 안에 `5CIENCE 할 일` 데이터베이스를 만들고(ID 는 `ops.notion_state`), 1분마다 새로 생기거나 바뀐 할 일을 보내요. 앱에서 지운 할 일은 노션에서 보관(archive)돼요.
한 방향이에요. 노션에서 고친 내용은 앱으로 돌아오지 않아요. 코드: `railway/api/notion-todos.mjs`.

### 운영실 기록 → 노션 (분야별, 040)
같은 변수로 켜져요(`NOTION_RECORDS=0` 이면 꺼요). 그 페이지 안에 `5CIENCE 운영실 기록` 페이지를 만들고, 그 안에 분야별 데이터베이스 10개를 만들어요:
반 · 학생 · 수업 기록 · 출결 · 숙제 검사 · 주간 요약 · 시험 성적 · 학교 시험 · 클리닉 · 월말 평가.
3분마다 DB 를 읽어 줄 내용을 만들고, 지난번과 달라진 줄만 보내요(`ops.notion_rows` 의 hash, 한 번에 최대 150줄, 남으면 1분 뒤 이어서). 앱에서 지운 기록은 보관(archive)돼요.
전화번호·학부모 연락처·리포트/투표 링크 토큰·학생 메모·상담·문자 기록·급여는 넣지 않아요. 노션에서 데이터베이스를 지우면 다음 번에 새로 만들어 전부 다시 보내요. 코드: `railway/api/notion-records.mjs`.

## 문제은행 백업 (매일 새벽 5시 이후, 학생 기록 엑셀 바로 뒤)
- 어디에: 밤 백업과 같은 Drive '5CIENCE 백업/YYYY-MM/문제은행_전체_YYYY-MM-DD.jsonl.gz'. 결과는 `public.backup_runs`(kind = 'bank')와 api 로그 '문제은행 백업 완료'.
- 들어가는 것: `public.bank_*` 표 전부(오답노트 `bank_note*` 빼고)와 `ops.drive_files` 중 문제은행 파일 목록. 학생 정보는 없어요.
- 안 들어가는 것: 그림·한글 파일 자체(이미 Drive 'DB 파일'에 있고 백업에는 주소만). Drive에서 'DB 파일'을 지우면 이 백업으로 그림은 못 살려요.
- 올린 뒤 Drive에서 다시 받아 SHA-256 과 표마다 줄 수를 DB와 맞춰요. 다르면 실패로 남고 1시간 뒤 다시 해요(하루 3번까지). 학생 기록 백업과는 서로 영향이 없어요.
- 오래된 파일을 지우는 기능은 없어요.

되돌리기(사람이 직접, `railway/api`에서 `npm ci` 뒤):
1. Drive에서 되돌릴 날짜의 파일을 내려받아요. 먼저 지금 상태를 한 번 백업해 두세요(앱 '지금 백업하기').
2. 보기만: `DATABASE_URL=… node restore-bank.mjs 파일.jsonl.gz` → 표마다 없는 것·달라진 것 수.
3. 지운 문제만 다시 넣기: 끝에 `--apply`. 달라진 문제도 그날 값으로: `--apply --overwrite`.
- 백업 뒤에 새로 넣은 문제는 지우지 않고, 문제 id·코드가 그대로 살아나서 시험지·오답노트와 다시 이어져요. 중간에 실패하면 하나도 안 바뀌어요. superuser 접속이 필요해요.
