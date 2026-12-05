#!/usr/bin/env python3
"""Cut the raw Freesound recordings into the game's sound files (one-shots and seamless loops)."""
import subprocess, numpy as np, os, json
RAW = '/Users/jurek/Downloads/AI/Claude/Projects/Jerzyk/Niepotrzebne/sfx-raw/'
OUT = '/Users/jurek/Downloads/AI/Claude/Projects/Jerzyk/assets/sfx/'
SR = 44100
PAD = 0.12
os.makedirs(OUT, exist_ok=True)

def dec(sid, af=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', f'{RAW}fs_{sid}.mp3', '-ac', '1', '-ar', str(SR)]
    if af: cmd += ['-af', af]
    cmd += ['-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, dtype=np.float32).copy()

def enc(name, x):
    x = np.clip(x, -1, 1).astype(np.float32)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '128k', OUT + name + '.mp3'], input=x.tobytes(), check=True)
    print(f'{name}.mp3 {len(x) / SR:.2f}s peak={20 * np.log10(np.abs(x).max() + 1e-9):.1f}dB rms={20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9):.1f}dB')

def shot(name, sid, a, b, peak_db=-2.0, fin=0.004, fout=0.05, af='highpass=f=70'):
    x = dec(sid, af)[int(a * SR):int(b * SR)].copy()
    n1, n2 = int(fin * SR), int(fout * SR)
    x[:n1] *= np.linspace(0, 1, n1)
    x[-n2:] *= np.linspace(1, 0, n2) ** 2
    x *= 10 ** (peak_db / 20) / (np.abs(x).max() + 1e-9)
    enc(name, x)

def steady(sid, length, af, lo=None, hi=None, tol=9):
    x = dec(sid, af)
    hop = SR // 100
    n = len(x) // hop
    e = 20 * np.log10(np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-9)
    w = int(length * 100)
    best = None
    k0 = int((lo or 0) * 100); k1 = int((hi or n / 100) * 100) - w
    ref = np.percentile(e, 80)
    for k in range(k0, max(k0 + 1, k1)):
        s = e[k:k + w]
        if s.min() < ref - tol: continue
        sc = s.std() - 0.15 * s.mean()
        if best is None or sc < best[0]: best = (sc, k, s.mean(), s.std(), s.min(), s.max())
    return best, ref

def loop(name, sid, length, xf, af_find, af_out, rms_db=-21.0, lo=None, hi=None, tol=9):
    best, ref = steady(sid, length + xf + 0.1, af_find, lo, hi, tol)
    if not best:
        print('NO STEADY WINDOW', name, ref); return None
    a = best[1] / 100 + 0.05
    print(f'{name}: window {a:.2f}-{a + length + xf:.2f}s mean={best[2]:.1f} std={best[3]:.2f} min={best[4]:.1f} max={best[5]:.1f} ref={ref:.1f}')
    x = dec(sid, af_out)
    L, X = int(length * SR), int(xf * SR)
    seg = x[int(a * SR):int(a * SR) + L + X].copy()
    t = np.linspace(0, 1, X)
    out = seg[:L].copy()
    out[:X] = seg[:X] * np.sin(t * np.pi / 2) + seg[L:L + X] * np.cos(t * np.pi / 2)
    out *= 10 ** (rms_db / 20) / (np.sqrt((out ** 2).mean()) + 1e-9)
    p = int(PAD * SR)
    enc(name, np.concatenate([out[-p:], out, out[:p]]))
    return length

meta = {}
meta['spray'] = loop('spray-loop', 339121, 2.8, 0.35, 'highpass=f=2500', 'highpass=f=180')
meta['marker'] = loop('marker-loop', 253901, 1.7, 0.25, 'highpass=f=400', 'highpass=f=120', rms_db=-27.0, lo=9.2, hi=11.6, tol=40)
shot('rattle-1', 850429, 12.74, 13.66, fout=0.08)
shot('rattle-2', 850429, 15.28, 16.38, fout=0.08)
shot('cap-off', 181266, 2.505, 2.86, fout=0.1)
shot('cap-on', 181266, 3.075, 3.4, fout=0.1)
shot('put', 738951, 10.385, 10.78, fout=0.12)
shot('key', 878282, 2.775, 2.96, peak_db=-6, fout=0.04)
shot('ok', 662385, 0.3, 0.62, fout=0.1)
shot('bad', 216871, 0.08, 0.62, fout=0.14)
shot('shutter', 579879, 2.08, 2.42, fout=0.08)
shot('marker-cap-off', 683704, 10.12, 10.62, fout=0.08)
shot('marker-cap-on', 683704, 8.18, 8.6, fout=0.08)
print(json.dumps({'pad': PAD, 'loops': meta}))
