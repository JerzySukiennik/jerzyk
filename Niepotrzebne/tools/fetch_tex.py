# Jerzyk: downloads CC0 Poly Haven PBR maps and recompresses them for the web.
import json, os, sys, urllib.request, io
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "assets", "tex")
RAW = os.path.join(ROOT, "Niepotrzebne", "raw-tex")
os.makedirs(OUT, exist_ok=True)
os.makedirs(RAW, exist_ok=True)

JOBS = [
    ("concrete_wall_008", "beton", {"Diffuse": ("2k", 84), "nor_gl": ("2k", 86), "Rough": ("1k", 80), "Displacement": ("1k", 82)}),
    ("whitewashed_brick", "cegla", {"Diffuse": ("2k", 84), "nor_gl": ("2k", 86), "Rough": ("1k", 80), "Displacement": ("1k", 82)}),
    ("plastered_wall_04", "tynk", {"Diffuse": ("2k", 84), "nor_gl": ("2k", 86), "Rough": ("1k", 80), "Displacement": ("1k", 82)}),
    ("ash_veneer", "stol", {"Diffuse": ("1k", 84), "nor_gl": ("1k", 86), "Rough": ("1k", 80)}),
    ("concrete_floor_worn_001", "podloga", {"Diffuse": ("1k", 82), "nor_gl": ("1k", 84), "Rough": ("1k", 78)}),
]
SHORT = {"Diffuse": "diff", "nor_gl": "nor", "Rough": "rough", "Displacement": "disp"}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "texture-fetch/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


for asset, name, maps in JOBS:
    files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    for key, (res, q) in maps.items():
        entry = files.get(key) or files.get(key.lower())
        if not entry:
            print("missing", asset, key, list(files.keys()))
            continue
        fmt = "jpg" if "jpg" in entry[res] else "png"
        url = entry[res][fmt]["url"]
        raw = os.path.join(RAW, f"{asset}_{SHORT[key]}_{res}.{fmt}")
        if not os.path.exists(raw):
            open(raw, "wb").write(get(url))
        im = Image.open(raw)
        if key in ("Rough", "Displacement"):
            im = im.convert("L")
        else:
            im = im.convert("RGB")
        out = os.path.join(OUT, f"{name}_{SHORT[key]}.jpg")
        im.save(out, "JPEG", quality=q, optimize=True, progressive=True)
        print(name, key, res, im.size, os.path.getsize(out) // 1024, "KB")
