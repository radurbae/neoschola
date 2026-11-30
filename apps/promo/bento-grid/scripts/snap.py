#!/usr/bin/env python3
"""Stills at chosen times for review: python3 scripts/snap.py 0.5 4.2 9.7 -> out/still_<t>.png (1440x1080)"""
import io, os, sys
from playwright.sync_api import sync_playwright
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML_URL = 'file://' + os.path.join(BASE_DIR, 'index.html')

CHROME_CANDIDATES = [
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    os.path.expanduser('~/.hermes/tools/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
]
CHROME_PATH = next((c for c in CHROME_CANDIDATES if os.path.exists(c)), None)

os.makedirs('out', exist_ok=True)
with sync_playwright() as p:
    kw = {'executable_path': CHROME_PATH} if CHROME_PATH else {}
    b = p.chromium.launch(args=['--force-color-profile=srgb', '--font-render-hinting=none'], **kw)
    pg = b.new_page(viewport={'width': 1024, 'height': 768}, device_scale_factor=2.8125)
    pg.add_init_script('window.__PLAYWRIGHT_RENDER__ = true;')
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(HTML_URL)
    pg.evaluate('document.fonts.ready')
    for t in sys.argv[1:]:
        pg.evaluate(f'draw({float(t)})')
        Image.open(io.BytesIO(pg.screenshot())).convert('RGB').resize((1440, 1080), Image.LANCZOS).save(
            f'out/still_{t}.png'
        )
    print('page errors:', errs[:3])
    b.close()
