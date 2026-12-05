#!/usr/bin/env python3
"""Build the printable A4 card variants (black and white, single-sided) and an overview page."""
import os, shutil, segno

ROOT = '/Users/jurek/Downloads/AI/Claude/Projects/Jerzyk/Niepotrzebne/'
OUT = ROOT + 'karta/'
URL = 'https://jerzyk.gzowo.fun'
os.makedirs(OUT, exist_ok=True)
for name in ('jerzyk.png', 'arrow.png', 'dripline.png'):
    if os.path.exists(ROOT + 'out/' + name):
        shutil.copy(ROOT + 'out/' + name, OUT + name)

QR = segno.make(URL, error='h').svg_inline(border=0, omitsize=True, dark='#000')

CSS = """
@page { size: %(page)s; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { font-family: -apple-system, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif; color: #000;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { position: relative; width: %(w)smm; height: %(h)smm; overflow: hidden; background: #fff; }
.sheet + .sheet { break-before: page; }
.panel { position: absolute; overflow: hidden; }
.abs { position: absolute; }
.fold { position: absolute; border: 0 dashed #8d8d8d; }
.fold.h { left: 0; right: 0; border-top-width: .2mm; }
.fold.v { top: 0; bottom: 0; border-left-width: .2mm; }
.cut { position: absolute; border: .25mm dashed #000; }
.mark { position: absolute; font-size: 2mm; letter-spacing: .12em; text-transform: uppercase; color: #777; font-weight: 600; white-space: nowrap; }
.cap { font-size: 2.5mm; letter-spacing: .16em; text-transform: uppercase; font-weight: 700; }
.url { font-weight: 700; letter-spacing: -.025em; line-height: 1; }
.big { font-weight: 800; letter-spacing: -.035em; line-height: 1.02; }
.small { font-size: 2.9mm; line-height: 1.45; color: #000; }
.muted { color: #6a6a6a; }
.qr svg { display: block; width: 100%%; height: auto; }
.slots { display: flex; align-items: flex-end; gap: 1.6mm; }
.slots i { display: block; width: var(--sw, 6.4mm); height: var(--sh, 9mm); border-bottom: var(--st, .8mm) solid #000; }
.slots b { display: block; width: var(--sl, 4.2mm); height: var(--sh, 9mm); position: relative; }
.slots b::after { content: ''; position: absolute; left: 50%%; top: -6%%; bottom: -4%%; width: .45mm; background: #000; transform: rotate(18deg); }
.steps { display: flex; flex-direction: column; gap: 1.5mm; }
.steps div { display: flex; align-items: baseline; gap: 2.4mm; font-size: 3.5mm; font-weight: 500; }
.steps span { font-size: 2.5mm; font-weight: 700; width: 4.4mm; height: 4.4mm; border: .3mm solid #000; border-radius: 50%%; display: inline-flex; align-items: center; justify-content: center; flex: none; transform: translateY(-.3mm); }
img { display: block; }
.how { display: flex; align-items: center; gap: 3mm; }
.how svg { width: 13mm; height: 13mm; flex: none; }
.how p { margin: 0; font-size: 2.3mm; line-height: 1.35; color: #555; }
"""

SLOTS = '<div class="slots"><i></i><i></i><b></b><i></i><i></i><b></b><i></i><i></i><i></i><i></i></div>'
STEPS = ('<div class="steps"><div><span>1</span>Zeskanuj kod albo wpisz adres</div>'
         '<div><span>2</span>Wpisz hasło</div><div><span>3</span>Weź puszkę ze stołu i maluj</div></div>')


def icon(kind):
    s = '<svg viewBox="0 0 40 40" fill="none" stroke="#555" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">'
    if kind == 'half-h':
        s += '<rect x="9" y="4" width="22" height="32"/><path d="M9 20h22" stroke-dasharray="2 2"/><path d="M35 9c3 6 3 13 0 20M35 29l.4-4.2M35 29l-3.8-1.6"/>'
    elif kind == 'half-v':
        s += '<rect x="4" y="9" width="32" height="22"/><path d="M20 9v22" stroke-dasharray="2 2"/><path d="M9 5c6-3 13-3 20 0M9 5l4.2-.4M9 5l1.6 3.8"/>'
    elif kind == 'z':
        s += '<rect x="9" y="3" width="22" height="34"/><path d="M9 14.3h22M9 25.6h22" stroke-dasharray="2 2"/><path d="M35 6c2 3 2 6 0 9M35 15l.6-3.4M35 15l-3.2-1.2M5 34c-2-3-2-6 0-9M5 25l-.6 3.4M5 25l3.2 1.2"/>'
    elif kind == 'cut':
        s += '<rect x="4" y="12" width="32" height="16" stroke-dasharray="2 2"/><circle cx="9" cy="33" r="2.4"/><circle cx="15" cy="33" r="2.4"/><path d="M10.5 31l8-8M13.5 31l-8-8"/>'
    elif kind == 'wrap':
        s += '<path d="M13 8c0-2 14-2 14 0v24c0 2-14 2-14 0z"/><path d="M13 14c4 2 10 2 14 0M13 27c4 2 10 2 14 0"/><path d="M33 16c3 3 3 7 0 10M33 26l.3-3.6M33 26l-3.4-1"/>'
    return s + '</svg>'


def page(name, page_size, w, h, body):
    sheets = body if isinstance(body, list) else [body]
    html = ('<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Jerzyk: kartka ' + name + '</title><style>'
            + CSS % {'page': page_size, 'w': w, 'h': h} + '</style></head><body>'
            + ''.join('<div class="sheet">' + b + '</div>' for b in sheets) + '</body></html>')
    open(OUT + 'karta-' + name.lower() + '.html', 'w').write(html)


def variant_a():
    front = """
<div class="panel" style="left:105mm;top:148.5mm;width:105mm;height:148.5mm">
  <img src="dripline.png" class="abs" style="left:-8mm;top:5.5mm;width:150mm">
  <img src="jerzyk.png" class="abs" style="left:5.5mm;top:52mm;width:94mm">
  <div class="abs cap muted" style="left:0;right:0;bottom:9mm;text-align:center">Mikołajki 2026</div>
</div>"""
    back = """
<div class="panel" style="left:0;top:148.5mm;width:105mm;height:148.5mm">
  <div class="abs" style="left:12mm;right:12mm;bottom:10mm">
    <div class="how">%s<p>Zegnij kartkę na pół wzdłuż poziomej linii, nadrukiem na zewnątrz.</p></div>
    <div class="how" style="margin-top:2.5mm">%s<p>Potem jeszcze raz na pół, tak żeby napis Jerzyk był na okładce.</p></div>
  </div>
  <div class="abs url" style="left:0;right:0;top:66mm;text-align:center;font-size:4.2mm">jerzyk.gzowo.fun</div>
</div>""" % (icon('half-h'), icon('half-v'))
    inside = """
<div class="panel" style="left:0;top:0;width:210mm;height:148.5mm;transform:rotate(180deg)">
  <div class="abs" style="left:14mm;top:17mm;width:77mm">
    <div class="big" style="font-size:9.6mm">Spreje już masz.<br>Tu masz ścianę.</div>
    <div class="abs qr" style="left:0;top:36mm;width:52mm">%s</div>
    <img src="arrow.png" class="abs" style="left:50mm;top:25mm;width:27mm;transform:rotate(100deg) scaleY(-1)">
    <div class="abs url" style="left:0;top:92mm;font-size:6mm">jerzyk.gzowo.fun</div>
    <div class="abs cap muted" style="left:0;top:100.5mm">zeskanuj albo wpisz adres</div>
  </div>
  <div class="abs" style="left:119mm;top:17mm;width:77mm">
    <div class="cap">Hasło</div>
    <div style="margin-top:7mm;--sw:6.2mm;--sh:11mm">%s</div>
    <div style="margin-top:22mm">%s</div>
    <div class="abs" style="left:0;top:104mm;font-size:4.4mm;font-weight:600;letter-spacing:-.01em">Wesołych Mikołajek<br><span class="muted" style="font-weight:500">Jurek</span></div>
  </div>
</div>""" % (QR, SLOTS, STEPS)
    folds = ('<div class="fold h" style="top:148.5mm"></div><div class="fold v" style="left:105mm"></div>'
             '<div class="mark" style="left:3mm;top:144.6mm">1 zegnij</div><div class="mark" style="left:106.5mm;top:292mm">2 zegnij</div>')
    page('A', 'A4 portrait', 210, 297, inside + back + front + folds)


def variant_b():
    front = """
<div class="panel" style="left:148.5mm;top:0;width:148.5mm;height:210mm">
  <img src="dripline.png" class="abs" style="left:-10mm;top:6mm;width:200mm">
  <img src="jerzyk.png" class="abs" style="left:8mm;top:74mm;width:133mm">
  <div class="abs cap muted" style="left:0;right:0;bottom:11mm;text-align:center">Mikołajki 2026</div>
</div>"""
    back = """
<div class="panel" style="left:0;top:0;width:148.5mm;height:210mm">
  <div class="abs" style="left:18mm;top:22mm;right:16mm">
    <div class="big" style="font-size:11mm">Spreje już masz.<br>Tu masz ścianę.</div>
    <div style="display:flex;gap:9mm;margin-top:15mm;align-items:flex-start">
      <div class="qr" style="width:50mm;flex:none">%s</div>
      <div>
        <div class="cap muted">zeskanuj albo wpisz</div>
        <div class="url" style="font-size:5.4mm;margin-top:2.5mm">jerzyk.gzowo.fun</div>
        <div class="cap" style="margin-top:14mm">Hasło</div>
        <div style="margin-top:5mm;--sw:4.4mm;--sh:8mm;--sl:3mm;--st:.7mm">%s</div>
      </div>
    </div>
    <div style="margin-top:15mm">%s</div>
  </div>
  <div class="abs" style="left:18mm;right:16mm;bottom:11mm;display:flex;justify-content:space-between;align-items:flex-end">
    <div style="font-size:4.4mm;font-weight:600">Wesołych Mikołajek<br><span class="muted" style="font-weight:500">Jurek</span></div>
    <div class="how" style="width:62mm">%s<p>Zegnij na pół, nadrukiem na zewnątrz. Środek jest czysty, możesz tam coś dopisać ręcznie.</p></div>
  </div>
</div>""" % (QR, SLOTS, STEPS, icon('half-v'))
    folds = '<div class="fold v" style="left:148.5mm"></div><div class="mark" style="left:150mm;top:204.5mm">zegnij</div>'
    page('B', 'A4 landscape', 297, 210, back + front + folds)


def variant_c():
    top = """
<div class="panel" style="left:0;top:0;width:210mm;height:99mm">
  <img src="jerzyk.png" class="abs" style="left:27mm;top:14mm;width:156mm">
</div>"""
    mid = """
<div class="panel" style="left:0;top:99mm;width:210mm;height:99mm">
  <img src="dripline.png" class="abs" style="left:-6mm;top:0;width:222mm">
  <div class="abs big" style="left:22mm;top:36mm;font-size:13mm">Spreje już masz.<br>Tu masz ścianę.</div>
  <img src="arrow.png" class="abs" style="left:103mm;top:22mm;width:34mm;transform:rotate(-8deg)">
  <div class="abs qr" style="left:140mm;top:30mm;width:48mm">%s</div>
  <div class="abs cap muted" style="left:140mm;top:81.5mm;width:48mm;text-align:center">zeskanuj</div>
</div>""" % QR
    bot = """
<div class="panel" style="left:0;top:198mm;width:210mm;height:99mm">
  <div class="abs" style="left:22mm;top:15mm">
    <div class="cap">Hasło</div>
    <div style="margin-top:6mm;--sw:7mm;--sh:11mm">%s</div>
    <div class="url" style="font-size:6.4mm;margin-top:13mm">jerzyk.gzowo.fun</div>
  </div>
  <div class="abs" style="left:124mm;top:15mm;width:66mm">%s
    <div style="margin-top:12mm;font-size:4.4mm;font-weight:600">Wesołych Mikołajek<br><span class="muted" style="font-weight:500">Jurek</span></div>
  </div>
  <div class="abs how" style="left:22mm;bottom:8mm;width:120mm">%s<p>Zegnij w harmonijkę: górę do tyłu, dół do przodu. Napis Jerzyk zostaje na wierzchu. Pasuje do koperty DL.</p></div>
</div>""" % (SLOTS, STEPS, icon('z'))
    folds = ('<div class="fold h" style="top:99mm"></div><div class="fold h" style="top:198mm"></div>'
             '<div class="mark" style="right:3mm;top:95mm">1 do tyłu</div><div class="mark" style="right:3mm;top:194mm">2 do przodu</div>')
    page('C', 'A4 portrait', 210, 297, top + mid + bot + folds)


CANS = [('Zielony', 'zielonej'), ('Czerwony', 'czerwonej'), ('Czarny', 'czarnej')]


def sleeve(colour, which):
    x0, y0, sw, sh, tab = 34.5, 16, 228, 124, 24
    strip = """
<div class="cut" style="left:%(x)smm;top:%(y)smm;width:%(w)smm;height:%(h)smm"></div>
<div class="panel" style="left:%(x)smm;top:%(y)smm;width:%(w)smm;height:%(h)smm">
  <div class="abs" style="left:0;top:0;bottom:0;width:%(tab)smm;border-right:.2mm dashed #8d8d8d"></div>
  <div class="abs mark" style="left:10mm;top:74mm;transform:rotate(-90deg);transform-origin:0 0">tu taśma</div>
  <img src="dripline.png" class="abs" style="left:%(tab)smm;top:0;width:%(body)smm">
  <div class="abs" style="left:%(q)smm;top:40mm;width:40mm">
    <div class="qr">%(qr)s</div>
    <div class="url" style="font-size:3.9mm;margin-top:3.5mm;text-align:center">jerzyk.gzowo.fun</div>
  </div>
  <img src="jerzyk.png" class="abs" style="left:%(t)smm;top:38mm;width:98mm">
  <div class="abs" style="left:%(t)smm;top:89mm;width:98mm;text-align:center">
    <div class="cap muted">kolor</div>
    <div class="big" style="font-size:10mm;margin-top:1.6mm">%(colour)s</div>
  </div>
  <div class="abs" style="left:%(p)smm;top:46mm;width:44mm">
    <div class="cap">Hasło</div>
    <div style="margin-top:5mm;--sw:3.4mm;--sh:7mm;--sl:2.4mm;--st:.6mm;gap:1.1mm">%(slots)s</div>
    <div style="margin-top:9mm;font-size:3.4mm;font-weight:600">Wesołych Mikołajek<br><span class="muted" style="font-weight:500">Jurek</span></div>
  </div>
</div>""" % {'x': x0, 'y': y0, 'w': sw, 'h': sh, 'tab': tab, 'body': sw - tab, 'q': tab + 6, 't': tab + 53, 'p': tab + 157,
             'colour': colour, 'qr': QR, 'slots': SLOTS.replace('class="slots"', 'class="slots" style="gap:1.1mm"')}
    below = """
<div class="abs" style="left:34.5mm;top:152mm;width:228mm;display:flex;gap:10mm;align-items:flex-start">
  <div class="how" style="width:70mm">%s<p>Wytnij pasek po przerywanej linii.</p></div>
  <div class="how" style="width:70mm">%s<p>Owiń go wokół %s puszki, napisem Jerzyk do przodu.</p></div>
  <div class="how" style="width:70mm"><svg viewBox="0 0 40 40" fill="none" stroke="#555" stroke-width="1.1" stroke-linecap="round"><rect x="6" y="14" width="28" height="12" rx="1.5"/><path d="M12 14v12M28 14v12" stroke-dasharray="2 2"/></svg><p>Sklej końce taśmą na zakładce z tyłu. Pasuje na puszkę 400 ml (średnica 65 mm).</p></div>
</div>""" % (icon('cut'), icon('wrap'), which)
    return strip + below


def variant_d():
    page('D', 'A4 landscape', 297, 210, [sleeve(c, w) for c, w in CANS])


variant_a()
variant_b()
variant_c()
variant_d()

OVERVIEW = """<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Jerzyk: warianty kartki</title><style>
html, body { margin: 0; background: #e9e9ec; }
body { font-family: -apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif; color: #111; padding: 34px 34px 44px; }
h1 { font-size: 30px; letter-spacing: -.03em; margin: 0 0 4px; }
p.lead { margin: 0 0 26px; color: #555; font-size: 15px; }
.grid { display: grid; grid-template-columns: 420px 594px; gap: 34px 40px; }
.v h2 { font-size: 19px; margin: 0 0 3px; letter-spacing: -.02em; }
.v p { margin: 0 0 12px; font-size: 13.5px; color: #555; max-width: 520px; line-height: 1.4; }
.frame { background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.12), 0 12px 34px rgba(0,0,0,.12); overflow: hidden; }
.frame iframe { border: 0; transform-origin: 0 0; display: block; }
.p { width: 420px; height: 594px; } .p iframe { width: 210mm; height: 297mm; transform: scale(.5291); }
.l { width: 594px; height: 420px; } .l iframe { width: 297mm; height: 210mm; transform: scale(.5291); }
</style></head><body>
<h1>Kartka dla Jerzyka: 4 sposoby złożenia</h1>
<p class="lead">Wszystkie czarno-białe, jednostronne, na Brother HL-L1232W. Napis i zacieki są namalowane w symulatorze.</p>
<div class="grid">
<div class="v"><h2>A. Kartka A6</h2><p>Dwa zgięcia, wychodzi mała kartka z okładką, środkiem i tyłem. Wszystko z jednego wydruku.</p><div class="frame p"><iframe src="karta-a.html"></iframe></div></div>
<div class="v"><h2>B. Kartka A5</h2><p>Jedno zgięcie. Duży napis na okładce, kod i hasło z tyłu, środek czysty na dopisek ręką.</p><div class="frame l"><iframe src="karta-b.html"></iframe></div></div>
<div class="v"><h2>C. List w harmonijkę</h2><p>Trzy części, napis na wierzchu, po rozłożeniu kod i hasło. Wchodzi do koperty DL.</p><div class="frame p"><iframe src="karta-c.html"></iframe></div></div>
<div class="v"><h2>D. Opaska na puszkę</h2><p>Wycinasz pasek i owijasz nim jedną z puszek. Bez składania, ale potrzebne nożyczki i taśma.</p><div class="frame l"><iframe src="karta-d.html"></iframe></div></div>
</div></body></html>"""
open(OUT + 'warianty.html', 'w').write(OVERVIEW)
print('ok', sorted(os.listdir(OUT)))
