"""조교 교육 영상 음성 설명(TTS) — Supertonic 3(한국어, 기기 안에서 돌아감) + sherpa-onnx.
  python3 tts.py synth in.json out_dir   # in.json = ["문장", ...] → out_dir/<sha1>.wav, 길이(초)를 JSON으로 출력
  python3 tts.py mix plan.json out.wav   # plan.json = {"secs": 영상 길이, "clips": [[시작 초, wav 경로], ...]}
모델: https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2
     (TTS_MODEL 환경변수로 풀어 둔 폴더 지정). 목소리 TTS_SID(기본 1 = 밝은 여성 목소리), 빠르기 TTS_SPEED(기본 1.12).
"""
import hashlib, json, os, sys
import numpy as np
import soundfile as sf

def synth(texts, out):
    import sherpa_onnx
    D = os.environ.get('TTS_MODEL', '/home/user/tts/sherpa-onnx-supertonic-3-tts-int8-2026-05-11').rstrip('/') + '/'
    sid, speed = int(os.environ.get('TTS_SID', '1')), float(os.environ.get('TTS_SPEED', '1.12'))
    os.makedirs(out, exist_ok=True)
    tts, res = None, {}
    for t in texts:
        key = hashlib.sha1(f'{sid}|{speed}|{t}'.encode()).hexdigest()[:16]
        f = os.path.join(out, key + '.wav')
        if not os.path.exists(f):
            if tts is None:
                st = sherpa_onnx.OfflineTtsSupertonicModelConfig(
                    duration_predictor=D + 'duration_predictor.int8.onnx', text_encoder=D + 'text_encoder.int8.onnx',
                    vector_estimator=D + 'vector_estimator.int8.onnx', vocoder=D + 'vocoder.int8.onnx',
                    tts_json=D + 'tts.json', unicode_indexer=D + 'unicode_indexer.bin', voice_style=D + 'voice.bin')
                tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(supertonic=st, num_threads=4)))
            g = sherpa_onnx.GenerationConfig(); g.sid = sid; g.num_steps = 10; g.speed = speed; g.extra = {'lang': 'ko'}
            a = tts.generate(t, g)
            x = np.asarray(a.samples, dtype=np.float32)
            nz = np.where(np.abs(x) > 0.01)[0]   # 앞뒤 무음 다듬기
            if len(nz): x = x[max(0, nz[0] - 800): nz[-1] + 9000]
            sf.write(f, x, a.sample_rate)
        x, sr = sf.read(f)
        res[t] = {'wav': f, 'secs': len(x) / sr}
    return res

def mix(plan, out):
    sr = 44100
    buf = np.zeros(int((plan['secs'] + 0.5) * sr), dtype=np.float32)
    for start, f in plan['clips']:
        x, r = sf.read(f, dtype='float32')
        assert r == sr
        i = max(0, int(start * sr)); n = min(len(x), len(buf) - i)
        if n > 0: buf[i:i + n] += x[:n]
    peak = np.abs(buf).max() or 1
    sf.write(out, buf * min(1.0, 0.89 / peak), sr)

if __name__ == '__main__':
    mode, a, b = sys.argv[1:4]
    if mode == 'synth': print(json.dumps(synth(json.load(open(a)), b), ensure_ascii=False))
    else: mix(json.load(open(a)), b)
