#!/usr/bin/env python3
"""Aggregate regional school prospect JSON files and generate WhatsApp outreach CSV & Markdown."""

import csv
import glob
import json
import os
import re
import urllib.parse
from collections import Counter, defaultdict

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "raw")
OUT_CSV = os.path.join(BASE_DIR, "prospek-sekolah-jatim-selatan.csv")
OUT_MD = os.path.join(BASE_DIR, "DAFTAR-OUTREACH-WA-NEOSCHOLA.md")
OUT_SUMMARY = os.path.join(BASE_DIR, "summary.json")

ISLAMIC_KEYWORDS = (
    "islam", "sdit", "smpit", "smait", "tkit", "kbit", "paudit", "paud it",
    "kb it", "kb-it", "tk-it", "smp it", "sma it", "smk it", "sdi ", "smpi ",
    "ra ", "ra.", "ba ", "mi ", "mi.", "mts", "ma ", "ma.", "mbs ",
    "muhammadiyah", "aisyiyah", "tk aba", "kb aba", "muslimat", "maarif", "ma'arif",
    "al-", "al ", "ar-", "at-", "as-", "an-nur", "annur", "nurul", "nur ",
    "darul", "darus", "baitul", "luqman", "hidayat", "hidayah", "azhar", "azhaar",
    "ibadurrahman", "insan", "rahmat", "risalah", "falah", "hikmah", "madrasah",
    "pesantren", "tahfidz", "quran", "qur'an", "sabilillah", "kh.", "plus ",
    "miftahul", "bina insani", "permata ummat", "yaa bunayya", "arrohmah",
    "wahid hasyim", "wachid hasyim", "roudlo", "raudl", "muttaq", "nahdlatul",
    "nu ", "sunan", "wali", "elfawz", "imam syafi",
)


def normalize_wa(raw: str) -> str:
    """Return normalized Indonesian mobile number (628...) or empty string."""
    if not raw:
        return ""
    # Extract first plausible Indonesian mobile number if string contains multiple contacts.
    candidates = re.findall(r"(?:\+?62|0)?8[\d\s\-().]{7,16}", str(raw))
    for cand in candidates:
        digits = re.sub(r"\D", "", cand)
        if digits.startswith("08"):
            digits = "62" + digits[1:]
        elif digits.startswith("8"):
            digits = "62" + digits
        if re.fullmatch(r"628\d{8,12}", digits):
            return digits
    return ""


def categorize_jenjang(jenjang: str, nama: str) -> str:
    val = f"{jenjang} {nama}".upper()
    if any(k in val for k in ("KB ", "KB.", "KELOMPOK BERMAIN", "PAUD", "TPA", "SPS")) or jenjang.upper() in ("KB", "PAUD", "TPA"):
        if "TK" in jenjang.upper() and "KB" not in jenjang.upper() and "PAUD" not in jenjang.upper():
            return "TK"
        if "RA" == jenjang.upper():
            return "RA"
        return "KB/PAUD"
    if jenjang.upper() == "RA" or re.search(r"\bRA\b|RAUDHATUL", val):
        return "RA"
    if "TK" in jenjang.upper() or re.search(r"\bTK\w*\b|TAMAN KANAK", val):
        return "TK"
    if any(k in jenjang.upper() for k in ("SD", "MI")) or re.search(r"\b(SD|SDIT|SDI|SDN|MI|MIN|MIS)\b", val):
        return "SD/MI"
    if any(k in jenjang.upper() for k in ("SMP", "MTS")) or re.search(r"\b(SMP|SMPIT|SMPI|SMPN|MTS|MTSN)\b", val):
        return "SMP/MTs"
    if any(k in jenjang.upper() for k in ("SMA", "SMK", "MA")) or re.search(r"\b(SMA|SMAIT|SMAN|SMK|SMKN|MA|MAN|MAS)\b", val):
        return "SMA/MA/SMK"
    return jenjang.strip() or "Lainnya"


def normalize_wilayah(w: str) -> str:
    s = (w or "").strip()
    low = s.lower()
    if "trenggalek" in low:
        return "Kab. Trenggalek"
    if "tulungagung" in low:
        return "Kab. Tulungagung"
    if "kota kediri" in low:
        return "Kota Kediri"
    if "kediri" in low:
        return "Kab. Kediri"
    if "kota blitar" in low:
        return "Kota Blitar"
    if "blitar" in low:
        return "Kab. Blitar"
    return s


def is_islamic_school(nama: str, jenjang: str) -> bool:
    low = f" {nama.lower()} {jenjang.lower()} "
    if any(k in low for k in ("katolik", "kristen", "santa ", "santo ", "st. ", "petra", "ybpk", "yohanes")):
        return False
    return any(k in low for k in ISLAMIC_KEYWORDS)


def extract_person_sapaan(kontak: str, salam: str, nama: str) -> str:
    k = kontak.strip()
    m = re.match(r"^(Bu|Pak|Bunda|Ustadzah|Ustadz|Ust\.?)\s+([A-Za-z'.]+(?:\s+[A-Za-z'.]+)?)", k)
    if m:
        title, person = m.group(1), m.group(2).rstrip(".,;")
        return f"{salam} {title} {person} ({nama}),"
    if "(Operator)" in k:
        person = k.split("(")[0].strip()
        return f"{salam} Bapak/Ibu {person} ({nama}),"
    return f"{salam} Bapak/Ibu Admin/Pimpinan {nama},"


def build_message(row: dict) -> str:
    nama = row["nama_sekolah"].strip()
    kat = row["kategori_jenjang"]
    kontak = row["kontak_nama"].strip()
    salam = "Assalamu'alaikum" if is_islamic_school(nama, row["jenjang"]) else "Selamat pagi/siang"
    sapaan = extract_person_sapaan(kontak, salam, nama)

    if kat in ("KB/PAUD", "TK", "RA"):
        fitur = (
            "presensi harian anak, izin sakit dari orang tua, edaran resmi berstatus sudah dibaca "
            "(agar tidak tenggelam di grup WA), laporan perkembangan/rapor PDF, hingga tagihan & kuitansi SPP digital"
        )
        tanya = f"Saat ini di {nama}, rekap kehadiran, izin orang tua, dan bukti transfer SPP masih dicatat manual di grup WA/Excel atau sudah memakai sistem sendiri?"
    elif kat == "SD/MI":
        fitur = (
            "presensi per jam/harian yang langsung muncul di kalender HP orang tua, izin sakit daring, "
            "edaran berstatus terbaca, rapor PDF, hingga verifikasi & kuitansi SPP digital (ekspor Excel sekali klik)"
        )
        tanya = f"Di {nama}, apakah rekap presensi bulanan dan verifikasi bukti transfer SPP masih direkap manual lewat grup WA/Excel?"
    elif kat == "SMP/MTs":
        fitur = (
            "presensi per jam pelajaran (WIB) yang langsung tersinkron ke HP wali murid, izin sakit digital, "
            "edaran resmi berstatus terbaca, nilai & rapor PDF, hingga verifikasi SPP & ekspor laporan Excel (.xlsx)"
        )
        tanya = f"Di {nama}, apakah presensi per jam, izin siswa, dan verifikasi SPP dari wali murid saat ini masih berjalan manual lewat grup WA/Excel?"
    else:
        fitur = (
            "presensi per jam pelajaran (WIB) yang transparan ke orang tua, izin daring, edaran resmi berstatus terbaca, "
            "rekap nilai & rapor PDF, hingga administrasi SPP digital dengan ekspor Excel (.xlsx) untuk Tata Usaha"
        )
        tanya = f"Di {nama}, apakah rekap presensi per jam, izin siswa, dan verifikasi SPP saat ini masih direkap manual atau sudah terintegrasi dalam portal?"

    return (
        f"{sapaan}\n\n"
        f"Perkenalkan, saya Raditya dari FLOC Creative — pengembang NeoSchola (portal web operasional sekolah).\n\n"
        f"{tanya}\n\n"
        f"Kami baru merilis NeoSchola v1.0.0 untuk merapikan {fitur} dalam satu portal web — tanpa mewajibkan wali murid instal aplikasi tambahan.\n\n"
        f"Bulan ini kami membuka Program Pilot 1 Bulan Gratis (Rp 0) untuk 1–3 sekolah perintis di wilayah Jatim Selatan, cukup diuji coba di 1–2 kelas dulu dan data awal Excel sekolah kami bantu siapkan.\n\n"
        f"Bolehkah saya kirimkan ringkasan penawaran 1 halaman (PDF) untuk bahan pertimbangan Bapak/Ibu?\n\n"
        f"Terima kasih sebelumnya, Bapak/Ibu."
    )


def dedup_key(wilayah: str, nama: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", " ", nama.lower()).strip()
    region_root = wilayah.split()[-1].lower()
    return f"{region_root}::{clean}"


def load_and_merge():
    files = sorted(glob.glob(os.path.join(RAW_DIR, "*.json")))
    merged = {}
    raw_count = 0
    for fp in files:
        with open(fp, "r", encoding="utf-8") as f:
            items = json.load(f)
        if not isinstance(items, list):
            continue
        for item in items:
            raw_count += 1
            nama = str(item.get("nama_sekolah") or "").strip()
            if not nama:
                continue
            wilayah = normalize_wilayah(str(item.get("wilayah") or ""))
            jenjang = str(item.get("jenjang") or "").strip()
            kat = categorize_jenjang(jenjang, nama)
            wa_raw = str(item.get("wa_hp") or "").strip()
            telp = str(item.get("telepon_kantor") or "").strip()
            kontak = str(item.get("kontak_nama") or "").strip()
            wa_62 = normalize_wa(wa_raw) or normalize_wa(telp) or normalize_wa(kontak)
            status = str(item.get("status") or "Swasta").strip() or "Swasta"
            alamat = str(item.get("alamat") or "").strip()
            web_ig = str(item.get("website_ig") or "").strip()
            catatan = str(item.get("catatan") or "").strip()
            sumber = str(item.get("sumber_url") or "").strip()

            # Compute deterministic priority: A = has verified WA 628xx + Swasta (or active), B = Swasta w/ phone/web/IG or Negeri w/ WA, C = others
            if wa_62 and status.lower() != "negeri":
                prio = "A"
            elif wa_62 or telp or web_ig:
                prio = "B"
            else:
                prio = "C"

            rec = {
                "wilayah": wilayah,
                "kategori_jenjang": kat,
                "jenjang": jenjang or kat,
                "nama_sekolah": nama,
                "status": status,
                "prioritas": prio,
                "wa_hp": wa_raw if wa_62 else "",
                "wa_62": wa_62,
                "telepon_kantor": telp,
                "kontak_nama": kontak,
                "website_ig": web_ig,
                "alamat": alamat,
                "catatan": catatan,
                "sumber_url": sumber,
            }
            key = dedup_key(wilayah, nama)
            if key not in merged:
                merged[key] = rec
            else:
                # Merge richer fields into existing record
                ex = merged[key]
                for field in ("wa_hp", "wa_62", "telepon_kantor", "kontak_nama", "website_ig", "alamat", "catatan", "sumber_url"):
                    if not ex[field] and rec[field]:
                        ex[field] = rec[field]
                if ex["wa_62"] and ex["status"].lower() != "negeri":
                    ex["prioritas"] = "A"
                elif ex["wa_62"] or ex["telepon_kantor"] or ex["website_ig"]:
                    ex["prioritas"] = min(ex["prioritas"], "B")

    rows = list(merged.values())
    region_order = {
        "Kab. Trenggalek": 1,
        "Kab. Tulungagung": 2,
        "Kota Kediri": 3,
        "Kab. Kediri": 4,
        "Kota Blitar": 5,
        "Kab. Blitar": 6,
    }
    jenjang_order = {"KB/PAUD": 1, "RA": 2, "TK": 3, "SD/MI": 4, "SMP/MTs": 5, "SMA/MA/SMK": 6}
    prio_order = {"A": 1, "B": 2, "C": 3}

    rows.sort(key=lambda r: (
        region_order.get(r["wilayah"], 99),
        prio_order.get(r["prioritas"], 9),
        jenjang_order.get(r["kategori_jenjang"], 99),
        r["nama_sekolah"].lower(),
    ))

    wa_owners = defaultdict(list)
    for r in rows:
        if r["wa_62"]:
            wa_owners[r["wa_62"]].append(r["nama_sekolah"])

    for idx, r in enumerate(rows, 1):
        r["no"] = idx
        if r["wa_62"] and len(wa_owners[r["wa_62"]]) > 1:
            others = [n for n in wa_owners[r["wa_62"]] if n != r["nama_sekolah"]]
            note = f"Nomor WA sama dengan {', '.join(others)} (1 yayasan — kirim 1x saja)"
            r["catatan"] = f"{r['catatan']} | {note}" if r["catatan"] else note
        r["pesan_wa"] = build_message(r)
        r["wa_link"] = f"https://wa.me/{r['wa_62']}?text={urllib.parse.quote(r['pesan_wa'])}" if r["wa_62"] else ""

    return raw_count, rows


def write_outputs(raw_count: int, rows: list[dict]):
    fieldnames = [
        "no", "wilayah", "kategori_jenjang", "jenjang", "nama_sekolah", "status",
        "prioritas", "wa_hp", "wa_62", "telepon_kantor", "kontak_nama", "website_ig",
        "alamat", "wa_link", "pesan_wa", "catatan", "sumber_url",
    ]
    with open(OUT_CSV, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)

    by_region = Counter(r["wilayah"] for r in rows)
    by_region_wa = Counter(r["wilayah"] for r in rows if r["wa_62"])
    by_jenjang = Counter(r["kategori_jenjang"] for r in rows)
    by_prio = Counter(r["prioritas"] for r in rows)
    total_wa = sum(1 for r in rows if r["wa_62"])

    md = []
    md.append("# Daftar Prospek & Pesan Outreach WhatsApp NeoSchola — Jatim Selatan\n")
    md.append(
        f"> **Total Sekolah Unik:** {len(rows)} (dari {raw_count} entri mentah) · "
        f"**Siap Klik WA (`08xx` terverifikasi):** {total_wa} · "
        f"**Prioritas A:** {by_prio['A']} · **Prioritas B:** {by_prio['B']} · **Prioritas C:** {by_prio['C']}\n"
    )
    md.append("> **File Excel/Sheets:** `prospek-sekolah-jatim-selatan.csv`\n")
    md.append("> **Aturan Kirim Manual Aman:** Kirim 10–15 sekolah/hari kerja (Selasa–Kamis, 08.30–10.30 / 13.00–14.30 WIB). Pesan pertama *permission-based* (tanpa PDF/harga); lampirkan `01-Brosur-1-Halaman-NeoSchola-v1.0.0.pdf` + link demo `https://neoschola.floc.site` baru setelah prospek membalas.\n")

    md.append("## Ringkasan Sebaran\n")
    md.append("| Wilayah | Total Sekolah | Ada WA (`08xx`) |")
    md.append("| :--- | ---: | ---: |")
    for reg in ("Kab. Trenggalek", "Kab. Tulungagung", "Kota Kediri", "Kab. Kediri", "Kota Blitar", "Kab. Blitar"):
        if by_region[reg]:
            md.append(f"| {reg} | {by_region[reg]} | {by_region_wa[reg]} |")
    md.append("")
    md.append("| Kategori Jenjang | Jumlah |")
    md.append("| :--- | ---: |")
    for kj in ("KB/PAUD", "RA", "TK", "SD/MI", "SMP/MTs", "SMA/MA/SMK"):
        if by_jenjang[kj]:
            md.append(f"| {kj} | {by_jenjang[kj]} |")
    md.append("")

    grouped = defaultdict(list)
    for r in rows:
        grouped[r["wilayah"]].append(r)

    for reg in ("Kab. Trenggalek", "Kab. Tulungagung", "Kota Kediri", "Kab. Kediri", "Kota Blitar", "Kab. Blitar"):
        items = grouped.get(reg, [])
        if not items:
            continue
        md.append(f"---\n\n## {reg} ({len(items)} Sekolah · {sum(1 for x in items if x['wa_62'])} WA Siap Klik)\n")
        for r in items:
            wa_badge = f"[Kirim via WhatsApp (`{r['wa_62']}`)]({r['wa_link']})" if r["wa_link"] else "_Belum ada nomor WA publik — cek telepon/IG/Maps_"
            kontak_parts = []
            if r["wa_hp"]:
                kontak_parts.append(f"WA/HP: `{r['wa_hp']}`")
            if r["telepon_kantor"]:
                kontak_parts.append(f"Telp: `{r['telepon_kantor']}`")
            if r["website_ig"]:
                kontak_parts.append(f"Web/IG: {r['website_ig']}")
            kontak_str = " · ".join(kontak_parts) if kontak_parts else "-"
            md.append(f"### {r['no']}. {r['nama_sekolah']} (`{r['jenjang']}` · {r['status']} · Prioritas {r['prioritas']})")
            md.append(f"- **Alamat:** {r['alamat'] or '-'}")
            md.append(f"- **Kontak:** {kontak_str}")
            if r["catatan"]:
                md.append(f"- **Catatan:** {r['catatan']}")
            md.append(f"- **Aksi Cepat:** {wa_badge}")
            md.append("")
            md.append("```text")
            md.append(r["pesan_wa"])
            md.append("```")
            md.append("")

    with open(OUT_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(md))

    summary = {
        "raw_count": raw_count,
        "unique_count": len(rows),
        "wa_verified_count": total_wa,
        "by_region": dict(by_region),
        "by_region_wa": dict(by_region_wa),
        "by_jenjang": dict(by_jenjang),
        "by_prioritas": dict(by_prio),
    }
    with open(OUT_SUMMARY, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)

    # Self-checks
    assert len(rows) > 0, "No school rows generated"
    assert all(re.fullmatch(r"628\d{8,12}", r["wa_62"]) for r in rows if r["wa_62"]), "Invalid normalized WA found"
    assert all(r["wa_link"].startswith("https://wa.me/628") for r in rows if r["wa_62"]), "Invalid wa.me link"
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    raw_count, rows = load_and_merge()
    write_outputs(raw_count, rows)
