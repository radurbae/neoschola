# NeoSchola Bento UI Motion Grid

Aset video promo **NeoSchola** (24 detik, `1440x1080` 4:3, `120 fps` master & `60 fps` cut untuk X/Threads) berbasis HTML/CSS/JS deterministik (`window.draw(t)`).

## Struktur
- `index.html` — 22 widget Bento NeoSchola (5 kolom, 1024×768, live preview loop 24 detik di browser biasa).
- `scripts/snap.py` — Render frame statis PNG `1440x1080` pada detik tertentu ke `out/`.
- `scripts/render.py` — Render seluruh frame (`120 fps × 24 s = 2880` frame) secara paralel ke `frames/`.
- `scripts/smoothness.py` — Deteksi lonjakan/patahan animasi per kartu dari folder `frames/`.
- `scripts/encode.sh` — Encode `frames/` menjadi `out/grid_120.mp4` (master) dan `out/grid_60.mp4` (X/Threads).

## Preview di Browser
Buka langsung `apps/promo/bento-grid/index.html` di browser (loop otomatis 24 detik), atau tambahkan hash detik tertentu untuk inspeksi frame statis, misalnya `index.html#5.2`.

## Prasyarat Render Video
`ffmpeg` sudah terpasang di mesin ini. Pasang dependensi Python + Chromium sekali saja:
```bash
pip install playwright pillow numpy
python3 -m playwright install chromium
```

## Perintah Render & Verifikasi
Jalankan dari folder `apps/promo/bento-grid`:
```bash
cd apps/promo/bento-grid

# 1. Uji still frame cepat
python3 scripts/snap.py 0.6 3 7.5 12 18

# 2. Render full 24 detik @ 120 fps (2880 frame)
python3 scripts/render.py --fps 120 --seconds 24

# 3. Cek kehalusan antar-frame per kartu
python3 scripts/smoothness.py frames

# 4. Encode master 120 fps + versi 60 fps
bash scripts/encode.sh frames out
```
