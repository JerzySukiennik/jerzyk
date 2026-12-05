#!/usr/bin/env python3
"""Freesound HTML search. usage: fs.py "query" [cc0|by|any] [dl|rate] [page]"""
import sys, re, urllib.request, urllib.parse, html
q = sys.argv[1]
lic = sys.argv[2] if len(sys.argv) > 2 else 'cc0'
sort = sys.argv[3] if len(sys.argv) > 3 else ''
page = sys.argv[4] if len(sys.argv) > 4 else '1'
params = {'q': q, 'page': page, 'g': '0'}
if lic == 'cc0': params['f'] = 'license:"Creative Commons 0"'
elif lic == 'by': params['f'] = 'license:"Attribution"'
if sort == 'dl': params['s'] = 'Downloads (most first)'
elif sort == 'rate': params['s'] = 'Rating (highest first)'
url = 'https://freesound.org/search/?' + urllib.parse.urlencode(params)
req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (sfx-fetch)'})
h = urllib.request.urlopen(req, timeout=30).read().decode()
for b in h.split('class="bw-search__result"')[1:]:
    def g(p):
        m = re.search(p, b, re.S)
        return html.unescape(m.group(1)).strip() if m else ''
    sid = g(r'data-sound-id="(\d+)"'); user = g(r'data-username="([^"]*)"')
    title = g(r'data-title="([^"]*)"'); dur = g(r'data-duration="([^"]*)"')
    dl = g(r'data-num-downloads="(\d+)"'); lic_ = g(r'title="License: ([^"]*)"')
    desc = g(r'<div class="max-h-60px-md-50px text-black overflow-hidden v-spacing-1" >(.*?)</div>')
    desc = re.sub(r'<[^>]+>', '', desc); desc = re.sub(r'\s+', ' ', desc)[:130]
    try: d = float(dur)
    except ValueError: d = 0
    print(f"{sid:>7} {d:6.1f}s dl={dl:>6} [{lic_[:14]}] {user}: {title[:48]} | {desc}")
