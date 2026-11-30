#!/usr/bin/env python3
"""Deterministic frame render using fast CDP Page.captureScreenshot with resume support.
Usage: python3 scripts/render.py [--fps 60] [--seconds 24] [--scale 1.40625] [--workers 3] [--out frames]"""
import argparse, base64, io, os
from multiprocessing import Process

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML_URL = 'file://' + os.path.join(BASE_DIR, 'index.html')


def worker(w, a):
    from playwright.sync_api import sync_playwright
    from PIL import Image
    N = round(a.fps * a.seconds)
    rng = [i for i in range(w * N // a.workers, (w + 1) * N // a.workers) if not os.path.exists(f'{a.out}/{i:05d}.png')]
    if not rng:
        return
    with sync_playwright() as p:
        kw = dict(args=['--force-color-profile=srgb', '--font-render-hinting=none'])
        if a.chrome:
            kw['executable_path'] = a.chrome
        b = p.chromium.launch(**kw)
        pg = b.new_page(viewport={'width': 1024, 'height': 768}, device_scale_factor=a.scale)
        pg.add_init_script('window.__PLAYWRIGHT_RENDER__ = true;')
        pg.goto(HTML_URL)
        pg.evaluate('document.fonts.ready')
        cdp = pg.context.new_cdp_session(pg)
        direct_1440 = abs(a.scale - 1.40625) < 1e-4
        for i in rng:
            pg.evaluate(f'draw({i / a.fps})')
            raw = base64.b64decode(cdp.send('Page.captureScreenshot', {'format': 'png'})['data'])
            out_path = f'{a.out}/{i:05d}.png'
            if direct_1440:
                with open(out_path, 'wb') as f:
                    f.write(raw)
            else:
                Image.open(io.BytesIO(raw)).convert('RGB').resize((1440, 1080), Image.LANCZOS).save(
                    out_path, compress_level=1
                )
        b.close()


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--fps', type=float, default=60)
    ap.add_argument('--seconds', type=float, default=24)
    ap.add_argument('--scale', type=float, default=1.40625)
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--out', default='frames')
    CHROME_CANDIDATES = [
        '/usr/bin/google-chrome',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        os.path.expanduser('~/.hermes/tools/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
    ]
    default_chrome = next((c for c in CHROME_CANDIDATES if os.path.exists(c)), None)
    ap.add_argument('--chrome', default=default_chrome)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    ps = [Process(target=worker, args=(w, a)) for w in range(a.workers)]
    [p.start() for p in ps]
    [p.join() for p in ps]
    print('frames:', len([f for f in os.listdir(a.out) if f.endswith('.png')]))
