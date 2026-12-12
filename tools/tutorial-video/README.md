# 조교 교육 영상 만들기 (튜토리얼 탭 '영상으로 배우기')
가짜 데이터로 운영실(index.html)을 띄워 Playwright로 실제로 눌러 보며 녹화해요. 실제 서버·학생 정보는 쓰지 않아요.

- `mock.js` 가짜 서버(window.supabase 대신 메모리 DB). 가짜 조교 '김조교', 가짜 반 2개, 가짜 학생 14명.
- `overlay.js` 커서·클릭 물결·강조 테두리·자막·확대·제목/정리 카드.
- `scripts.mjs` 영상 대본(업무 하나 = 영상 하나). 순서가 튜토리얼 탭 순서예요.
- `record.mjs` 녹화 → `tutorial/videos/<id>.mp4`(1920x1080, H.264), `<id>.jpg`(썸네일), `index.json`(길이).

```bash
npm pack pretendard@1.3.9 && tar xzf pretendard-1.3.9.tgz   # 글꼴 (PRETENDARD 환경변수로 woff2 경로 지정 가능)
NODE_PATH=$(npm root -g) node tools/tutorial-video/record.mjs            # 전부
NODE_PATH=$(npm root -g) node tools/tutorial-video/record.mjs attend    # 하나만
```
필요: Playwright(Chromium), ffmpeg. 화면이 바뀌면 다시 녹화해 push하면 앱 업데이트 없이 영상만 바뀌어요(GitHub Pages에서 재생).
새 영상을 넣으면 index.html의 `TUT_VIDEOS`에 id·메뉴(nav)·제목·설명·길이(secs, index.json 참고)를 추가해요.
앱(Tauri)은 CSP `media-src`에 GitHub Pages 주소가 있어야 재생돼요(v0.1.77부터).

## 음성 설명(TTS)
- 자막마다 한국어 음성 설명이 같이 나와요. `tts.py`가 Supertonic 3(sherpa-onnx, 인터넷 없이 기기 안에서 생성)로 문장을 읽고, 녹화 중 자막이 뜬 시각에 맞춰 섞어요. 음성이 끝나야 다음 자막으로 넘어가요.
- 준비: `pip install sherpa-onnx soundfile numpy`, 모델 `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`를 풀고 `TTS_MODEL`에 폴더 지정. 목소리 `TTS_SID`(0~4 여성, 5~9 남성, 기본 1), 빠르기 `TTS_SPEED`(기본 1.12).
- 대본에서 읽는 문장은 자막(cap)에서 태그를 뺀 것. 발음이 어색하면 단계에 `say`, 정리 카드는 `outroSay`로 따로 적어요(예: Enter → 엔터, 안 온 → 오지 않은).
