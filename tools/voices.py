# The lines said at home, read aloud: node -e "import('./acts.js').then(m => console.log(JSON.stringify(m.ACTS)))" | python3 tools/voices.py <folder with kokoro.onnx and voices.bin> <out folder>
# Kokoro (Apache 2.0) runs here, no service involved. Eleven speakers out of its eight British voices and a few American ones: a speaker is a mix of voices. Writes voice.wav and voice.json { words: [start, seconds] }.
import sys, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
WHO = {'pilot': ({'bm_george': .7, 'am_michael': .3}, 1.0), 'nell': ({'bf_emma': 1}, .98), 'rook': ({'bm_lewis': .75, 'bm_daniel': .25}, 1.0), 'hale': ({'bm_daniel': .6, 'bm_lewis': .4}, .9), 'pike': ({'bm_fable': .6, 'am_puck': .4}, 1.06), 'tully': ({'bm_fable': .5, 'am_fenrir': .5}, .95),
  'corrie': ({'bm_lewis': .5, 'am_onyx': .5}, .88), 'father': ({'bm_george': .4, 'am_onyx': .3, 'bm_lewis': .3}, .82), 'sabre': ({'bf_lily': .6, 'bf_isabella': .4}, 1.04), 'ines': ({'bf_isabella': 1}, 1.0), 'irena': ({'bf_alice': .6, 'ff_siwis': .4}, .86)}
k = Kokoro(sys.argv[1] + '/kokoro.onnx', sys.argv[1] + '/voices.bin'); out, at, spots = [], 0.0, {}
for act in json.load(sys.stdin):
    for who, text, *_ in act['beats']:
        if not text or text in spots: continue
        mix, speed = WHO[who]; a, sr = k.create(text, voice=sum(k.get_voice_style(v) * w for v, w in mix.items()), speed=speed, lang='en-gb')
        loud = np.flatnonzero(np.abs(a) > .012); a = a[max(0, loud[0] - 900):loud[-1] + 2600]; a = a * (.09 / np.sqrt(np.mean(a[np.abs(a) > .02] ** 2))); a = np.tanh(a * 1.1) / 1.1   # every speaker as loud as the next
        a[-1200:] *= np.linspace(1, 0, 1200); spots[text] = [round(at, 3), round(len(a) / sr, 3)]; gap = np.zeros(int(sr * .25)); out += [a, gap]; at += (len(a) + len(gap)) / sr; print(act['id'], who, spots[text][1], flush=True)
sf.write(sys.argv[2] + '/voice.wav', np.concatenate(out), sr); json.dump(spots, open(sys.argv[2] + '/voice.json', 'w'), ensure_ascii=False)
