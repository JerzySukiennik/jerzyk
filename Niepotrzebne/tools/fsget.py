#!/usr/bin/env python3
"""Download Freesound HQ preview and record its licence. usage: fsget.py id [id...]"""
import sys, re, urllib.request, urllib.parse, html, json, os, time
RAW = '/Users/jurek/Downloads/AI/Claude/Projects/Jerzyk/Niepotrzebne/sfx-raw'
MD = os.path.join(RAW, 'meta')
os.makedirs(MD, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (sfx-fetch)'}
for sid in sys.argv[1:]:
    key = f'fs_{sid}'
    if os.path.exists(os.path.join(MD, key + '.json')) and os.path.exists(os.path.join(RAW, key + '.mp3')):
        print('have', key); continue
    r = urllib.request.urlopen(urllib.request.Request(f'https://freesound.org/s/{sid}/', headers=UA), timeout=60)
    page_url = r.geturl(); h = r.read().decode()
    lm = re.search(r'href="(https?://creativecommons.org/[^"]+)"', h)
    lic_url = lm.group(1) if lm else ''
    if 'publicdomain/zero' in lic_url: lic = 'CC0'
    elif '/licenses/by/' in lic_url:
        v = re.search(r'/by/([\d.]+)', lic_url); lic = 'CC-BY ' + (v.group(1) if v else '')
    else: lic = 'OTHER:' + lic_url
    if lic.startswith('OTHER') or 'nc' in lic_url:
        print('SKIP licence', sid, lic_url); continue
    tm = re.search(r'<title>Freesound - (.*) by ([^<]*)</title>', h)
    title = html.unescape(tm.group(1)) if tm else sid
    user = html.unescape(tm.group(2)).strip() if tm else urllib.parse.unquote(re.search(r'/people/([^/]+)/sounds/', page_url).group(1))
    mp3 = re.search(r'data-mp3="([^"]*)"', h).group(1).replace('-lq.mp3', '-hq.mp3')
    data = urllib.request.urlopen(urllib.request.Request(mp3, headers=UA), timeout=60).read()
    open(os.path.join(RAW, key + '.mp3'), 'wb').write(data)
    json.dump({'title': title, 'author': user, 'license': lic.strip(), 'license_url': lic_url, 'source': page_url.split('?')[0]},
              open(os.path.join(MD, key + '.json'), 'w'), indent=1)
    print('got', key, lic, user, '|', title, len(data))
    time.sleep(2.5)
