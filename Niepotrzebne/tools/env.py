#!/usr/bin/env python3
"""Print the loud segments of audio files. usage: env.py file... [--gate dB] [--gap s]"""
import sys, subprocess, numpy as np
args = sys.argv[1:]
gate = -34.0; gap = 0.18
files = []
i = 0
while i < len(args):
    if args[i] == '--gate': gate = float(args[i + 1]); i += 2
    elif args[i] == '--gap': gap = float(args[i + 1]); i += 2
    else: files.append(args[i]); i += 1
SR = 22050
for f in files:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
    hop = SR // 100
    n = len(x) // hop
    e = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(e)
    pk = db.max()
    on = db > pk + gate
    segs = []
    s = None
    for k in range(n):
        if on[k] and s is None: s = k
        if s is not None and (not on[k]):
            j = k
            while j < n and not on[j] and j - k < gap * 100: j += 1
            if j >= n or not on[j]:
                segs.append((s, k)); s = None
    if s is not None: segs.append((s, n))
    zc = lambda a, b: float(np.mean(np.abs(np.diff(np.sign(x[a * hop:b * hop]))) > 0)) * SR / 2
    print(f"## {f.split('/')[-1]}  dur={n / 100:.1f}s peak={pk:.1f}dB floor={np.percentile(db, 10):.1f}dB segs={len(segs)}")
    for a, b in segs[:40]:
        print(f"   {a / 100:7.2f}-{b / 100:7.2f} ({(b - a) / 100:5.2f}s) max={db[a:b].max():6.1f} mean={db[a:b].mean():6.1f} zc={zc(a, b):6.0f}Hz")
