# Jerzyk: draws the can and marker label textures (unwrapped cylinders) from the reference photos.
import math, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "assets", "label")
os.makedirs(OUT, exist_ok=True)
SUP = "/System/Library/Fonts/Supplemental/"
PX = 10


def font(path, size, name=None):
    if name is None:
        return ImageFont.truetype(path, size)
    for i in range(12):
        try:
            f = ImageFont.truetype(path, size, index=i)
        except Exception:
            break
        if " ".join(f.getname()) == name:
            return f
    raise SystemExit("font not found: " + name)


def futura_bold(size):
    return font(SUP + "Futura.ttc", size, "Futura Bold")


def futura_med(size):
    return font(SUP + "Futura.ttc", size, "Futura Medium")


def rounded(size):
    return font(SUP + "Arial Rounded Bold.ttf", size)


def din(size):
    return font(SUP + "DIN Alternate Bold.ttf", size)


def dinc(size):
    return font(SUP + "DIN Condensed Bold.ttf", size)


def text_layer(txt, fnt, fill, stroke=0, stroke_fill=None, spacing=0, pad=40):
    widths = [fnt.getlength(c) for c in txt]
    w = int(sum(widths) + spacing * (len(txt) - 1) + pad * 2 + stroke * 2)
    asc, desc = fnt.getmetrics()
    h = int(asc + desc + pad * 2 + stroke * 2)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x = pad + stroke
    for c, cw in zip(txt, widths):
        d.text((x, pad + stroke), c, font=fnt, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill or fill)
        x += cw + spacing
    return im.crop(im.getbbox())


def paste_rot(base, layer, cx, cy, angle):
    r = layer.rotate(angle, expand=True, resample=Image.BICUBIC)
    base.alpha_composite(r, (int(cx - r.width / 2), int(cy - r.height / 2)))


def drip_mask(w, h, seed, top, bottom, run=None):
    rnd = random.Random(seed)
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    pts = []
    ph = [rnd.uniform(0, 6.28) for _ in range(4)]
    for x in range(0, w + 8, 8):
        u = x / w * 6.283
        y = top + 26 * math.sin(u * 1 + ph[0]) + 18 * math.sin(u * 2 + ph[1]) + 10 * math.sin(u * 5 + ph[2])
        pts.append((x, y))
    pts2 = []
    for x in range(w, -8, -8):
        u = x / w * 6.283
        y = bottom + 22 * math.sin(u * 1 + ph[3]) + 14 * math.sin(u * 3 + ph[1]) + 8 * math.sin(u * 4 + ph[0])
        pts2.append((x, y))
    d.polygon(pts + pts2, fill=255)
    n = 9
    for i in range(n):
        x = (i + rnd.uniform(0.2, 0.8)) / n * w
        r = rnd.uniform(14, 34)
        ln = rnd.uniform(30, 150)
        d.rounded_rectangle((x - r, top - 60 - ln, x + r, top + 40), radius=r, fill=255)
    for i in range(7):
        x = (i + rnd.uniform(0.2, 0.8)) / 7 * w
        r = rnd.uniform(12, 30)
        ln = rnd.uniform(20, 90)
        d.rounded_rectangle((x - r, bottom - 40, x + r, bottom + 30 + ln), radius=r, fill=255)
    if run:
        x0, y0, x1, y1, r = run
        cut = Image.new("L", (w, h), 0)
        c = ImageDraw.Draw(cut)
        steps = 80
        for i in range(steps + 1):
            t = i / steps
            x = x0 + (x1 - x0) * t + 12 * math.sin(t * 5.2)
            y = y0 + (y1 - y0) * t
            rr = r * (1.25 - 0.55 * math.sin(t * 3.14159))
            c.ellipse((x - rr, y - rr, x + rr, y + rr), fill=255)
        for i in range(steps + 1):
            t = i / steps
            x = x0 + 58 - 50 * t + 6 * math.sin(t * 4)
            y = y0 + (y1 - y0) * 0.3 * t
            rr = r * 0.7
            c.ellipse((x - rr, y - rr, x + rr, y + rr), fill=255)
        bl = rnd.uniform(0, 1)
        c.ellipse((x0 - 40, y0 - 60, x0 + 70, y0 + 20), fill=255)
        m = Image.composite(Image.new("L", (w, h), 0), m, cut)
    return m.filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 127 else 0).filter(ImageFilter.GaussianBlur(1.2))


def fine_print(d, x, y, w, rows, color, seed, size=13):
    rnd = random.Random(seed)
    f = futura_med(size)
    words = ("spray paint acrylic formula pojemnik pod cisnieniem chronic przed dziecmi warning danger extremely flammable aerosol "
             "contains ethyl acetate butyl keep away from heat sparks open flames do not pierce or burn even after use protect "
             "from sunlight nie przekluwac ani nie spalac behalter steht unter druck recipiente a presion").split()
    for r in range(rows):
        line = ""
        while f.getlength(line) < w - 60:
            line += rnd.choice(words) + " "
        if r % 7 == 6:
            line = line[: len(line) // 2]
        d.text((x, y + r * (size + 4)), line.strip(), font=f, fill=color)


def ghs(base, cx, cy, s, kind):
    im = Image.new("RGBA", (s * 2, s * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([(s, 4), (2 * s - 4, s), (s, 2 * s - 4), (4, s)], fill=(255, 255, 255, 255), outline=(214, 30, 36, 255), width=max(5, s // 8))
    if kind == 0:
        d.rounded_rectangle((s - 5, s - s * 0.42, s + 5, s + s * 0.12), radius=4, fill=(0, 0, 0, 255))
        d.ellipse((s - 6, s + s * 0.22, s + 6, s + s * 0.22 + 12), fill=(0, 0, 0, 255))
    else:
        d.polygon([(s, s - s * 0.42), (s + s * 0.26, s + s * 0.2), (s, s + s * 0.34), (s - s * 0.26, s + s * 0.2)], fill=(0, 0, 0, 255))
        d.rectangle((s - s * 0.3, s + s * 0.36, s + s * 0.3, s + s * 0.42), fill=(0, 0, 0, 255))
    base.alpha_composite(im, (int(cx - s), int(cy - s)))


def barcode(d, x, y, w, h, seed):
    rnd = random.Random(seed)
    d.rectangle((x - 14, y - 14, x + w + 14, y + h + 40), fill=(255, 255, 255, 255))
    cx = x
    while cx < x + w:
        bw = rnd.choice([3, 3, 5, 7])
        d.rectangle((cx, y, cx + bw, y + h), fill=(10, 10, 10, 255))
        cx += bw + rnd.choice([3, 4, 6])
    d.text((x + 6, y + h + 6), "5 904 000 " + str(seed * 7919 % 100000).zfill(5), font=din(22), fill=(10, 10, 10, 255))


def can_label(name, light, seed):
    W, H = 2040, 1460
    band = (236, 231, 240, 255) if light else (112, 27, 30, 255)
    grey = (171, 171, 176, 255)
    dope = (240, 236, 245, 255) if light else (16, 15, 16, 255)
    classic = (14, 13, 14, 255) if light else (243, 240, 247, 255)
    ink = (70, 70, 74, 255)
    im = Image.new("RGBA", (W, H), band)
    mask = drip_mask(W, H, seed, 250, 1250, run=(1345, 150, 1318, 1330, 17))
    im.paste(Image.new("RGBA", (W, H), grey), (0, 0), mask)
    d = ImageDraw.Draw(im)

    f1 = futura_bold(46)
    f2 = futura_med(44)
    tx, ty = 420, 360
    d.text((tx, ty), "CLASSIC", font=f1, fill=ink)
    d.text((tx + f1.getlength("CLASSIC") + 14, ty), "400ml", font=futura_med(46), fill=ink)
    for i, line in enumerate(["ACRYLIC FORMULA", "LOW PRESSURE", "FAST DRYING", "MATT FINISH"]):
        d.text((tx, ty + 64 + i * 56), line, font=f2, fill=ink)
    d.text((tx, ty + 64 + 4 * 56 + 30), "SPRAY PAINT", font=f1, fill=ink)
    d.text((tx, ty + 64 + 4 * 56 + 86), "outdoor use", font=futura_med(30), fill=ink)
    d.line((tx, ty + 64 + 4 * 56 + 150, tx + 300, ty + 64 + 4 * 56 + 150), fill=ink, width=3)
    fine_print(d, tx, ty + 64 + 4 * 56 + 170, 330, 28, (96, 96, 100, 255), seed + 1)

    lay = text_layer("Dope", futura_bold(470), dope, spacing=-20)
    paste_rot(im, lay, 1010, 760, 90)
    lay2 = text_layer("classic", rounded(236), classic, stroke=9, spacing=-12)
    paste_rot(im, lay2, 1222, 900, 90)

    fine_print(d, 1400, 330, 300, 46, (92, 92, 96, 255), seed + 2)
    ghs(im, 1345, 1235, 46, 0)
    ghs(im, 1345, 1130, 46, 1)

    fine_print(d, 1740, 330, 280, 30, (92, 92, 96, 255), seed + 3)
    fine_print(d, 40, 330, 280, 22, (92, 92, 96, 255), seed + 4)
    barcode(d, 60, 860, 230, 150, seed)
    d.text((40, 1060), "Dope Cans", font=futura_bold(40), fill=ink)
    d.text((40, 1112), "www.dopecans.com", font=futura_med(26), fill=ink)

    shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    im = Image.alpha_composite(im, shade).convert("RGB")
    im = im.resize((1536, 1100), Image.LANCZOS)
    im.save(os.path.join(OUT, name + ".jpg"), "JPEG", quality=88, optimize=True)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name + ".jpg")) // 1024, "KB")


def dripper_label():
    W, H = 820, 850
    im = Image.new("RGBA", (W, H), (13, 13, 16, 255))
    d = ImageDraw.Draw(im)
    white = (236, 238, 242, 255)
    d.rectangle((0, 0, W, 78), fill=(20, 20, 24, 255))
    d.line((0, 80, W, 80), fill=(60, 60, 66, 255), width=2)
    f = din(30)
    d.text((250, 22), "10mm", font=f, fill=white)
    d.text((250 + f.getlength("10mm "), 22), "/ BLACK", font=f, fill=white)
    d.text((250 + f.getlength("10mm / BLACK "), 22), "INK 25ml", font=font(SUP + "DIN Condensed Bold.ttf", 34), fill=(190, 192, 198, 255))

    lay = text_layer("DRIPPER", dinc(250), white, spacing=10)
    lay = lay.resize((int(lay.width * 0.92), int(lay.height * 1.0)), Image.LANCZOS)
    paste_rot(im, lay, 330, 450, 90)
    ink = text_layer("iNK", dinc(250), (13, 13, 16, 255), stroke=5, stroke_fill=white, spacing=8)
    paste_rot(im, ink, 330, 150 + 0, 90)
    im2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    full = Image.new("RGBA", (1200, 340), (0, 0, 0, 0))
    a = text_layer("DRIPPER", dinc(240), white, spacing=10)
    b = text_layer("iNK", dinc(240), (13, 13, 16, 255), stroke=5, stroke_fill=white, spacing=8)
    full.alpha_composite(a, (0, 40))
    full.alpha_composite(b, (a.width + 24, 40 + a.height - b.height))
    full = full.crop(full.getbbox())
    sc = 690 / full.width
    full = full.resize((int(full.width * sc), int(full.height * sc)), Image.LANCZOS)
    im = Image.new("RGBA", (W, H), (13, 13, 16, 255))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 78), fill=(22, 22, 27, 255))
    d.line((0, 80, W, 80), fill=(64, 64, 70, 255), width=2)
    d.text((250, 22), "10mm / BLACK", font=f, fill=white)
    d.text((250 + f.getlength("10mm / BLACK "), 20), "INK 25ml", font=dinc(36), fill=(196, 198, 204, 255))
    paste_rot(im, full, 330, 465, 90)

    pill = Image.new("RGBA", (720, 46), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle((0, 0, 719, 45), radius=23, fill=white)
    pd.text((22, 8), "ALCOHOL BASED HiGH QUALiTY PERMANENT iNK MARKER", font=din(25), fill=(13, 13, 16, 255))
    paste_rot(im, pill, 470, 465, 90)

    d = ImageDraw.Draw(im)
    d.rectangle((600, 150, 790, 330), fill=(225, 226, 230, 255))
    rnd = random.Random(5)
    cx = 612
    while cx < 780:
        bw = rnd.choice([2, 3, 5])
        d.rectangle((cx, 160, cx + bw, 290), fill=(13, 13, 16, 255))
        cx += bw + rnd.choice([2, 3, 5])
    d.text((612, 296), "UFI: C300-N0E2-700E", font=din(18), fill=(13, 13, 16, 255))
    s = 62
    gx, gy = 695, 430
    d.polygon([(gx, gy - s), (gx + s, gy), (gx, gy + s), (gx - s, gy)], fill=white, outline=(214, 30, 36, 255), width=8)
    d.rounded_rectangle((gx - 5, gy - 28, gx + 5, gy + 8), radius=4, fill=(13, 13, 16, 255))
    d.ellipse((gx - 6, gy + 16, gx + 6, gy + 28), fill=(13, 13, 16, 255))
    for i, t in enumerate(["UWAGA", "WARNING", "ACHTUNG", "ATENCION"]):
        d.text((650, 510 + i * 24), t, font=din(20), fill=(200, 201, 206, 255))
    d.text((640, 700), "Dope", font=futura_bold(44), fill=white)
    d.text((648, 748), "Cans", font=futura_bold(30), fill=white)
    im = im.convert("RGB")
    im.save(os.path.join(OUT, "dripper.jpg"), "JPEG", quality=88, optimize=True)
    print("dripper", im.size)


can_label("dope_dark", False, 3)
can_label("dope_light", True, 11)
dripper_label()
