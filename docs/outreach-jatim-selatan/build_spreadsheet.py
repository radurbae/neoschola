#!/usr/bin/env python3
"""Generate NeoSchola Jatim Selatan Outreach Dashboard (.xlsx) from CSV prospects."""

import csv
import os
import re
import urllib.parse

import openpyxl
from openpyxl.chart import BarChart, Reference
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(BASE_DIR, "prospek-sekolah-jatim-selatan.csv")
OUT_XLSX = os.path.join(BASE_DIR, "Dashboard-Outreach-NeoSchola-Jatim-Selatan.xlsx")

# Cohesive NeoSchola Palette
NAVY = "0F172A"
NAVY_SUB = "1E293B"
TEAL = "0D9488"
EMERALD = "059669"
EMERALD_DARK = "047857"
EMERALD_BG = "ECFDF5"
EMERALD_CF = "D1FAE5"
AMBER = "D97706"
AMBER_DARK = "B45309"
AMBER_BG = "FEF3C7"
RED = "DC2626"
RED_DARK = "B91C1C"
RED_BG = "FEE2E2"
ORANGE_DARK = "C2410C"
ORANGE_BG = "FFEDD5"
INDIGO = "4F46E5"
INDIGO_BG = "EEF2FF"
SURFACE = "F8FAFC"
SLATE_BG = "F1F5F9"
SLATE_TEXT = "475569"
GRAY_BG = "E2E8F0"
GRAY_TEXT = "64748B"
INPUT_BG = "FFFBEB"
BORDER_HEX = "CBD5E1"
WHITE = "FFFFFF"
BLUE_BG = "DBEAFE"
BLUE_DARK = "1D4ED8"

FONT_NAME = "Calibri"

STATUS_OPTIONS = [
    "Belum Dikirim",
    "Sudah Dikirim",
    "Sudah FU H+3",
    "Sudah FU H+7",
    "Dibalas - Tertarik",
    "Demo Dijadwalkan",
    "Pilot Aktif",
    "Tidak Tertarik / Stop",
    "Nomor Tidak Aktif",
]

WILAYAH_ORDER = [
    "Kab. Trenggalek",
    "Kab. Tulungagung",
    "Kota Kediri",
    "Kab. Kediri",
    "Kota Blitar",
    "Kab. Blitar",
]

JENJANG_ORDER = [
    "KB/PAUD",
    "RA",
    "TK",
    "SD/MI",
    "SMP/MTs",
    "SMA/MA/SMK",
]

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

THIN_SIDE = Side(style="thin", color=BORDER_HEX)
MED_NAVY_SIDE = Side(style="medium", color=NAVY)
BORDER_ALL = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)
BORDER_CARD = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)
BORDER_TOTAL = Border(top=THIN_SIDE, bottom=Side(style="double", color=NAVY), left=THIN_SIDE, right=THIN_SIDE)


def f_font(size=10, bold=False, color=NAVY, underline=None, italic=False):
    return Font(name=FONT_NAME, size=size, bold=bold, color=color, underline=underline, italic=italic)


def f_fill(color):
    return PatternFill(start_color=color, end_color=color, fill_type="solid")


def is_islamic_school(nama: str, jenjang: str) -> bool:
    low = f" {nama.lower()} {jenjang.lower()} "
    if any(k in low for k in ("katolik", "kristen", "santa ", "santo ", "st. ", "petra", "ybpk", "yohanes")):
        return False
    return any(k in low for k in ISLAMIC_KEYWORDS)


def extract_sapaan(kontak: str, salam: str, nama: str) -> str:
    k = (kontak or "").strip()
    m = re.match(r"^(Bu|Pak|Bunda|Ustadzah|Ustadz|Ust\.?)\s+([A-Za-z'.]+(?:\s+[A-Za-z'.]+)?)", k)
    if m:
        title, person = m.group(1), m.group(2).rstrip(".,;")
        return f"{salam} {title} {person} ({nama})"
    if "(Operator)" in k:
        person = k.split("(")[0].strip()
        return f"{salam} Bapak/Ibu {person} ({nama})"
    return f"{salam} Bapak/Ibu Admin/Pimpinan {nama}"


def build_fu_h3_url(wa_62: str, nama: str, jenjang: str, kontak: str) -> str:
    salam = "Assalamu'alaikum" if is_islamic_school(nama, jenjang) else "Selamat pagi/siang"
    sapaan = extract_sapaan(kontak, salam, nama)
    text = (
        f"{sapaan}, izin follow up singkat dari pesan saya beberapa hari lalu terkait NeoSchola v1.0.0.\n\n"
        f"Apakah Bapak/Ibu sudah sempat melihat brosur 1 halaman atau link demo https://neoschola.floc.site?\n\n"
        f"Tidak perlu buru-buru — kalau bulan ini agenda sekolah sedang padat, boleh infokan saja apakah lebih cocok kita jadwalkan demo singkat 15 menit minggu depan, atau ditunda dulu ke awal semester depan? Terima kasih, Bapak/Ibu."
    )
    return f"https://wa.me/{wa_62}?text={urllib.parse.quote(text)}"


def build_fu_h7_url(wa_62: str, nama: str, jenjang: str, kontak: str) -> str:
    salam = "Assalamu'alaikum" if is_islamic_school(nama, jenjang) else "Selamat siang"
    sapaan = extract_sapaan(kontak, salam, nama)
    text = (
        f"{sapaan}, semoga kegiatan di {nama} berjalan lancar.\n\n"
        f"Saya izin konfirmasi terakhir agar tidak mengganggu jadwal Bapak/Ibu: apakah kuota Pilot Gratis 1 Bulan NeoSchola untuk {nama} masih relevan untuk kita bahas bulan ini, atau sementara saya simpan dulu untuk periode berikutnya?\n\n"
        f'Cukup balas "Lanjut" atau "Nanti dulu" saja sudah sangat membantu saya. Terima kasih banyak, Bapak/Ibu.'
    )
    return f"https://wa.me/{wa_62}?text={urllib.parse.quote(text)}"


def style_range(ws, cell_range, font=None, fill=None, border=None, alignment=None):
    for row in ws[cell_range]:
        for cell in row:
            if font:
                cell.font = font
            if fill:
                cell.fill = fill
            if border:
                cell.border = border
            if alignment:
                cell.alignment = alignment


def build_dashboard(ws, last_row: int):
    ws.views.sheetView[0].showGridLines = False
    rng_nama = f"'Prospek & Outreach'!E5:E{last_row}"
    rng_wa = f"'Prospek & Outreach'!F5:F{last_row}"
    rng_status_kirim = f"'Prospek & Outreach'!H5:H{last_row}"
    rng_status_auto = f"'Prospek & Outreach'!J5:J{last_row}"
    rng_wilayah = f"'Prospek & Outreach'!$C$5:$C${last_row}"
    rng_jenjang = f"'Prospek & Outreach'!$D$5:$D${last_row}"
    rng_wa_abs = f"'Prospek & Outreach'!$F$5:$F${last_row}"
    rng_sk_abs = f"'Prospek & Outreach'!$H$5:$H${last_row}"
    rng_sa_abs = f"'Prospek & Outreach'!$J$5:$J${last_row}"

    # Column widths (A = margin, B..M = 12-col dashboard grid)
    col_widths = {
        "A": 3,
        "B": 24,
        "C": 12,
        "D": 12,
        "E": 12,
        "F": 3,
        "G": 20,
        "H": 13,
        "I": 13,
        "J": 13,
        "K": 13,
        "L": 13,
        "M": 16,
    }
    for col, w in col_widths.items():
        ws.column_dimensions[col].width = w

    # Row 1-3: Header Banner (B1:M3)
    ws.row_dimensions[1].height = 10
    ws.row_dimensions[2].height = 28
    ws.row_dimensions[3].height = 20
    ws.row_dimensions[4].height = 10

    style_range(ws, "B1:M3", fill=f_fill(NAVY))
    ws.merge_cells("B2:J2")
    ws["B2"] = "NEOSCHOLA v1.0.0 — DASHBOARD OUTREACH SEKOLAH JATIM SELATAN"
    ws["B2"].font = f_font(15, bold=True, color=WHITE)
    ws["B2"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    ws.merge_cells("B3:J3")
    ws["B3"] = "Program Pilot 1 Bulan Gratis (Rp 0) · Trenggalek, Tulungagung, Kediri, Blitar"
    ws["B3"].font = f_font(10, italic=True, color="CBD5E1")
    ws["B3"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    ws.merge_cells("K2:M2")
    ws["K2"] = "=TODAY()"
    ws["K2"].number_format = "dd mmm yyyy"
    ws["K2"].font = f_font(12, bold=True, color=EMERALD_CF)
    ws["K2"].alignment = Alignment(horizontal="right", vertical="center")

    ws.merge_cells("K3:M3")
    ws["K3"] = "Tanggal Hari Ini (Live)"
    ws["K3"].font = f_font(9, color="94A3B8")
    ws["K3"].alignment = Alignment(horizontal="right", vertical="center")

    # Row 5-8: 6 Live KPI Cards
    ws.row_dimensions[5].height = 20
    ws.row_dimensions[6].height = 30
    ws.row_dimensions[7].height = 18
    ws.row_dimensions[8].height = 10

    kpis = [
        ("B", "C", "TOTAL PROSPEK", f"=COUNTA({rng_nama})", SURFACE, NAVY, NAVY),
        ("D", "E", "SIAP KIRIM WA", f'=COUNTIF({rng_wa},"08*")', INDIGO_BG, INDIGO, INDIGO),
        ("F", "G", "SUDAH DIKIRIM", f'=COUNTIF({rng_status_kirim},"<>Belum Dikirim")', SURFACE, TEAL, NAVY),
        ("H", "I", "PERLU FOLLOW-UP H+3", f'=COUNTIF({rng_status_auto},"Perlu Follow-Up H+3")', AMBER_BG, AMBER, AMBER_DARK),
        ("J", "K", "PERLU FOLLOW-UP H+7", f'=COUNTIF({rng_status_auto},"Perlu Follow-Up H+7")', RED_BG, RED, RED_DARK),
        (
            "L",
            "M",
            "TERTARIK / DEMO / PILOT",
            f'=COUNTIF({rng_status_kirim},"Dibalas - Tertarik")+COUNTIF({rng_status_kirim},"Demo Dijadwalkan")+COUNTIF({rng_status_kirim},"Pilot Aktif")',
            EMERALD_BG,
            EMERALD,
            EMERALD_DARK,
        ),
    ]
    # Note: Col F is spacer below row 9, but for KPI cards row 5-7 we use F:G as Card 3!
    for c1, c2, label, formula, bg, accent, val_color in kpis:
        ws.merge_cells(f"{c1}5:{c2}5")
        ws.merge_cells(f"{c1}6:{c2}6")
        ws.merge_cells(f"{c1}7:{c2}7")
        style_range(ws, f"{c1}5:{c2}7", fill=f_fill(bg), border=BORDER_CARD)
        ws[f"{c1}5"] = label
        ws[f"{c1}5"].font = f_font(9, bold=True, color=accent)
        ws[f"{c1}5"].alignment = Alignment(horizontal="center", vertical="bottom")

        ws[f"{c1}6"] = formula
        ws[f"{c1}6"].font = f_font(20, bold=True, color=val_color)
        ws[f"{c1}6"].number_format = "#,##0"
        ws[f"{c1}6"].alignment = Alignment(horizontal="center", vertical="center")

        ws[f"{c1}7"] = "Live dari Sheet Prospek"
        ws[f"{c1}7"].font = f_font(8, color=GRAY_TEXT)
        ws[f"{c1}7"].alignment = Alignment(horizontal="center", vertical="top")

    # Row 9: Spacer
    ws.row_dimensions[9].height = 10

    # Tabel 1: Funnel Status Outreach (B10:E23)
    ws.row_dimensions[10].height = 22
    ws.merge_cells("B10:E10")
    ws["B10"] = "FUNNEL STATUS OUTREACH"
    ws["B10"].font = f_font(11, bold=True, color=WHITE)
    ws["B10"].fill = f_fill(NAVY_SUB)
    ws["B10"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    ws.row_dimensions[11].height = 20
    funnel_headers = [("B", "Status Outreach", "left"), ("C", "Jumlah", "right"), ("D", "% Total", "right"), ("E", "Keterangan", "left")]
    for col, text, align in funnel_headers:
        cell = ws[f"{col}11"]
        cell.value = text
        cell.font = f_font(9, bold=True, color=NAVY)
        cell.fill = f_fill(GRAY_BG)
        cell.border = BORDER_ALL
        cell.alignment = Alignment(horizontal=align, vertical="center")

    funnel_rows = [
        ("Belum Dikirim", f'=COUNTIF({rng_status_auto},"Belum Dikirim")', "Siap dikirim bertahap", SLATE_BG, SLATE_TEXT),
        ("Menunggu Balasan (H+0..H+2)", f'=COUNTIF({rng_status_auto},"Menunggu Balasan*")', "Baru dikirim < 3 hari", WHITE, NAVY),
        ("Perlu Follow-Up H+3", f'=COUNTIF({rng_status_auto},"Perlu Follow-Up H+3")', "Kirim Draft E H+3", AMBER_BG, AMBER_DARK),
        ("Perlu Follow-Up H+7", f'=COUNTIF({rng_status_auto},"Perlu Follow-Up H+7")', "Kirim Draft E H+7", RED_BG, RED_DARK),
        ("Sudah FU H+3", f'=COUNTIF({rng_status_kirim},"Sudah FU H+3")', "Menunggu hingga H+7", WHITE, NAVY),
        ("Sudah FU H+7", f'=COUNTIF({rng_status_kirim},"Sudah FU H+7")', "Breakup halus terkirim", WHITE, NAVY),
        ("Dibalas - Tertarik", f'=COUNTIF({rng_status_kirim},"Dibalas - Tertarik")', "Kirim PDF + link demo", EMERALD_BG, EMERALD_DARK),
        ("Demo Dijadwalkan", f'=COUNTIF({rng_status_kirim},"Demo Dijadwalkan")', "Siapkan Meet 15 menit", EMERALD_BG, EMERALD_DARK),
        ("Pilot Aktif", f'=COUNTIF({rng_status_kirim},"Pilot Aktif")', "Onboarding 1–2 kelas", EMERALD_CF, EMERALD_DARK),
        ("Tidak Tertarik / Stop", f'=COUNTIF({rng_status_kirim},"Tidak Tertarik / Stop")', "Arsip / jangan hubungi", SLATE_BG, GRAY_TEXT),
        ("Nomor Tidak Aktif", f'=COUNTIF({rng_status_kirim},"Nomor Tidak Aktif")', "Cek ulang IG/telepon", SLATE_BG, GRAY_TEXT),
    ]

    for idx, (label, formula, note, bg, txt_col) in enumerate(funnel_rows, start=12):
        ws.row_dimensions[idx].height = 19
        c_lbl = ws[f"B{idx}"]
        c_cnt = ws[f"C{idx}"]
        c_pct = ws[f"D{idx}"]
        c_note = ws[f"E{idx}"]

        c_lbl.value = label
        c_cnt.value = formula
        c_pct.value = f"=IF($B$6=0,0,C{idx}/$B$6)"
        c_note.value = note

        c_lbl.font = f_font(9, bold=(bg != WHITE), color=txt_col)
        c_cnt.font = f_font(9, bold=True, color=txt_col)
        c_pct.font = f_font(9, color=txt_col)
        c_note.font = f_font(8, color=GRAY_TEXT)

        c_cnt.number_format = "#,##0"
        c_pct.number_format = "0.0%"

        c_lbl.alignment = Alignment(horizontal="left", vertical="center")
        c_cnt.alignment = Alignment(horizontal="right", vertical="center")
        c_pct.alignment = Alignment(horizontal="right", vertical="center")
        c_note.alignment = Alignment(horizontal="left", vertical="center")

        for c in (c_lbl, c_cnt, c_pct, c_note):
            c.fill = f_fill(bg)
            c.border = BORDER_ALL

    # Helper function for Wilayah & Jenjang summary tables
    def build_breakdown_table(start_row: int, title: str, items: list[str], target_abs_range: str):
        ws.merge_cells(f"G{start_row}:M{start_row}")
        ws[f"G{start_row}"] = title
        ws[f"G{start_row}"].font = f_font(11, bold=True, color=WHITE)
        ws[f"G{start_row}"].fill = f_fill(NAVY_SUB)
        ws[f"G{start_row}"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

        hdr_row = start_row + 1
        headers = [
            ("G", title.split("per ")[-1].title(), "left"),
            ("H", "Total Sekolah", "right"),
            ("I", "Ada WA (08xx)", "right"),
            ("J", "Sudah Dikirim", "right"),
            ("K", "Perlu FU H+3", "right"),
            ("L", "Perlu FU H+7", "right"),
            ("M", "Tertarik/Demo/Pilot", "right"),
        ]
        for col, htext, align in headers:
            c = ws[f"{col}{hdr_row}"]
            c.value = htext
            c.font = f_font(9, bold=True, color=NAVY)
            c.fill = f_fill(GRAY_BG)
            c.border = BORDER_ALL
            c.alignment = Alignment(horizontal=align, vertical="center")

        first_data = hdr_row + 1
        for i, item in enumerate(items):
            r = first_data + i
            bg = SURFACE if i % 2 == 0 else WHITE
            ws[f"G{r}"] = item
            ws[f"H{r}"] = f"=COUNTIF({target_abs_range},G{r})"
            ws[f"I{r}"] = f'=COUNTIFS({target_abs_range},G{r},{rng_wa_abs},"08*")'
            ws[f"J{r}"] = f'=COUNTIFS({target_abs_range},G{r},{rng_sk_abs},"<>Belum Dikirim")'
            ws[f"K{r}"] = f'=COUNTIFS({target_abs_range},G{r},{rng_sa_abs},"Perlu Follow-Up H+3")'
            ws[f"L{r}"] = f'=COUNTIFS({target_abs_range},G{r},{rng_sa_abs},"Perlu Follow-Up H+7")'
            ws[f"M{r}"] = (
                f'=COUNTIFS({target_abs_range},G{r},{rng_sk_abs},"Dibalas - Tertarik")'
                f'+COUNTIFS({target_abs_range},G{r},{rng_sk_abs},"Demo Dijadwalkan")'
                f'+COUNTIFS({target_abs_range},G{r},{rng_sk_abs},"Pilot Aktif")'
            )

            ws[f"G{r}"].font = f_font(9, bold=True, color=NAVY)
            ws[f"G{r}"].alignment = Alignment(horizontal="left", vertical="center")
            ws[f"G{r}"].fill = f_fill(bg)
            ws[f"G{r}"].border = BORDER_ALL

            for col in ("H", "I", "J", "K", "L", "M"):
                c = ws[f"{col}{r}"]
                c.font = f_font(9, color=NAVY)
                c.number_format = "#,##0"
                c.alignment = Alignment(horizontal="right", vertical="center")
                c.fill = f_fill(bg)
                c.border = BORDER_ALL

        tot_row = first_data + len(items)
        ws[f"G{tot_row}"] = "TOTAL"
        ws[f"G{tot_row}"].font = f_font(9, bold=True, color=NAVY)
        ws[f"G{tot_row}"].fill = f_fill(INDIGO_BG)
        ws[f"G{tot_row}"].border = BORDER_TOTAL
        ws[f"G{tot_row}"].alignment = Alignment(horizontal="left", vertical="center")

        for col in ("H", "I", "J", "K", "L", "M"):
            c = ws[f"{col}{tot_row}"]
            c.value = f"=SUM({col}{first_data}:{col}{tot_row - 1})"
            c.font = f_font(9, bold=True, color=NAVY)
            c.number_format = "#,##0"
            c.fill = f_fill(INDIGO_BG)
            c.border = BORDER_TOTAL
            c.alignment = Alignment(horizontal="right", vertical="center")

        return first_data, tot_row - 1

    w_start, w_end = build_breakdown_table(10, "REKAP PER WILAYAH", WILAYAH_ORDER, rng_wilayah)
    j_start, j_end = build_breakdown_table(20, "REKAP PER JENJANG", JENJANG_ORDER, rng_jenjang)

    # Kotak Panduan Singkat (B24:E29)
    ws.row_dimensions[23].height = 8
    ws.row_dimensions[24].height = 22
    ws.merge_cells("B24:E24")
    ws["B24"] = "PANDUAN SINGKAT OUTREACH"
    ws["B24"].font = f_font(10, bold=True, color=WHITE)
    ws["B24"].fill = f_fill(TEAL)
    ws["B24"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    tips = [
        "1. Klik 'Buka WA' di Sheet Prospek & Outreach untuk kirim pesan personal (tanpa PDF di pesan awal).",
        "2. Ubah dropdown 'Status Kirim' ke 'Sudah Dikirim', lalu isi 'Tanggal Kirim' (shortcut: Cmd+; / Ctrl+;).",
        "3. Pantau kartu/kolom Amber (FU H+3) & Merah (FU H+7), lalu klik tombol 'FU H+3' / 'FU H+7'.",
        "4. Aturan aman: kirim 10–15 sekolah/hari kerja (Selasa–Kamis, 08.30–10.30 & 13.00–14.30 WIB).",
    ]
    for i, tip in enumerate(tips, start=25):
        ws.row_dimensions[i].height = 20
        ws.merge_cells(f"B{i}:E{i}")
        style_range(ws, f"B{i}:E{i}", fill=f_fill(EMERALD_BG), border=BORDER_ALL)
        ws[f"B{i}"] = tip
        ws[f"B{i}"].font = f_font(8, color=NAVY)
        ws[f"B{i}"].alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)

    # Charts (Row 30+, no overlap with tables or guide box)
    ws.row_dimensions[29].height = 10

    chart1 = BarChart()
    chart1.type = "col"
    chart1.grouping = "clustered"
    chart1.title = "Prospek & Kesiapan WA per Wilayah"
    chart1.style = 10
    chart1.y_axis.title = "Jumlah Sekolah"
    data1 = Reference(ws, min_col=8, max_col=9, min_row=11, max_row=w_end)
    cats1 = Reference(ws, min_col=7, min_row=w_start, max_row=w_end)
    chart1.add_data(data1, titles_from_data=True)
    chart1.set_categories(cats1)
    chart1.width = 16.5
    chart1.height = 9.0
    if len(chart1.series) >= 2:
        chart1.series[0].graphicalProperties.solidFill = NAVY
        chart1.series[1].graphicalProperties.solidFill = TEAL
    ws.add_chart(chart1, "B30")

    chart2 = BarChart()
    chart2.type = "col"
    chart2.grouping = "clustered"
    chart2.title = "Sebaran Sekolah per Jenjang"
    chart2.style = 10
    chart2.y_axis.title = "Jumlah Sekolah"
    data2 = Reference(ws, min_col=8, max_col=9, min_row=21, max_row=j_end)
    cats2 = Reference(ws, min_col=7, min_row=j_start, max_row=j_end)
    chart2.add_data(data2, titles_from_data=True)
    chart2.set_categories(cats2)
    chart2.width = 16.5
    chart2.height = 9.0
    if len(chart2.series) >= 2:
        chart2.series[0].graphicalProperties.solidFill = INDIGO
        chart2.series[1].graphicalProperties.solidFill = EMERALD
    ws.add_chart(chart2, "H30")


def build_prospek_sheet(ws, rows: list[dict]):
    last_row = 4 + len(rows)
    ws.views.sheetView[0].showGridLines = True
    ws.freeze_panes = "F5"
    ws.auto_filter.ref = f"A4:T{last_row}"

    # Row 1-2: Mini status bar
    ws.row_dimensions[1].height = 18
    ws.row_dimensions[2].height = 22
    ws.row_dimensions[3].height = 8

    mini_items = [
        ("A", "B", "Belum Dikirim", f'=COUNTIF(J5:J{last_row},"Belum Dikirim")', SLATE_BG, SLATE_TEXT),
        ("C", "D", "Sudah Dikirim", f'=COUNTIF(H5:H{last_row},"<>Belum Dikirim")', INDIGO_BG, INDIGO),
        ("E", "F", "Perlu FU H+3", f'=COUNTIF(J5:J{last_row},"Perlu Follow-Up H+3")', AMBER_BG, AMBER_DARK),
        ("G", "H", "Perlu FU H+7", f'=COUNTIF(J5:J{last_row},"Perlu Follow-Up H+7")', RED_BG, RED_DARK),
        (
            "I",
            "J",
            "Tertarik / Pilot",
            f'=COUNTIF(H5:H{last_row},"Dibalas - Tertarik")+COUNTIF(H5:H{last_row},"Demo Dijadwalkan")+COUNTIF(H5:H{last_row},"Pilot Aktif")',
            EMERALD_BG,
            EMERALD_DARK,
        ),
    ]
    for c1, c2, lbl, formula, bg, fg in mini_items:
        ws.merge_cells(f"{c1}1:{c2}1")
        ws.merge_cells(f"{c1}2:{c2}2")
        style_range(ws, f"{c1}1:{c2}2", fill=f_fill(bg), border=BORDER_ALL)
        ws[f"{c1}1"] = lbl
        ws[f"{c1}1"].font = f_font(8, bold=True, color=fg)
        ws[f"{c1}1"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"{c1}2"] = formula
        ws[f"{c1}2"].font = f_font(12, bold=True, color=fg)
        ws[f"{c1}2"].number_format = "#,##0"
        ws[f"{c1}2"].alignment = Alignment(horizontal="center", vertical="center")

    ws.merge_cells("K1:T2")
    style_range(ws, "K1:T2", fill=f_fill(NAVY), border=BORDER_ALL)
    ws["K1"] = "TRACKER PROSPEK & OUTREACH NEOSCHOLA JATIM SELATAN (356 SEKOLAH · 165 WA SIAP KLIK)"
    ws["K1"].font = f_font(11, bold=True, color=WHITE)
    ws["K1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    # Row 4: Table Headers
    ws.row_dimensions[4].height = 26
    headers = [
        ("A", "No", 6),
        ("B", "Prioritas", 9),
        ("C", "Wilayah", 18),
        ("D", "Jenjang", 13),
        ("E", "Nama Sekolah", 32),
        ("F", "No. WA / HP", 15),
        ("G", "Kirim WA", 12),
        ("H", "Status Kirim", 21),
        ("I", "Tanggal Kirim", 14),
        ("J", "Status Otomatis", 24),
        ("K", "Jadwal FU H+3", 14),
        ("L", "Jadwal FU H+7", 14),
        ("M", "Kirim FU H+3", 12),
        ("N", "Kirim FU H+7", 12),
        ("O", "Catatan Balasan", 28),
        ("P", "Telp / Web / IG", 26),
        ("Q", "Alamat", 36),
        ("R", "Pesan WA Awal", 40),
        ("S", "wa_link", 24),
        ("T", "Catatan Riset", 28),
    ]
    for col, title, width in headers:
        ws.column_dimensions[col].width = width
        c = ws[f"{col}4"]
        c.value = title
        c.font = f_font(10, bold=True, color=WHITE)
        c.fill = f_fill(NAVY)
        c.border = BORDER_ALL
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    # Data rows (5..last_row)
    btn_wa_fill = f_fill(EMERALD)
    btn_wa_font = f_font(9, bold=True, color=WHITE, underline="single")
    btn_fu3_fill = f_fill(AMBER_BG)
    btn_fu3_font = f_font(9, bold=True, color=AMBER_DARK, underline="single")
    btn_fu7_fill = f_fill(RED_BG)
    btn_fu7_font = f_font(9, bold=True, color=RED_DARK, underline="single")
    input_fill = f_fill(INPUT_BG)

    for idx, row in enumerate(rows, start=5):
        ws.row_dimensions[idx].height = 24
        row_bg = SURFACE if idx % 2 == 1 else WHITE
        row_fill = f_fill(row_bg)

        no_val = int(row["no"]) if str(row["no"]).strip().isdigit() else row["no"]
        prio = row["prioritas"].strip()
        wilayah = row["wilayah"].strip()
        jenjang = row["kategori_jenjang"].strip()
        nama = row["nama_sekolah"].strip()
        wa_hp = row["wa_hp"].strip()
        wa_62 = row["wa_62"].strip()
        wa_link = row["wa_link"].strip()
        kontak_nama = row["kontak_nama"].strip()
        telp = row["telepon_kantor"].strip()
        web_ig = row["website_ig"].strip()
        telp_web = " · ".join(p for p in (telp, web_ig) if p)
        alamat = row["alamat"].strip()
        pesan_wa = row["pesan_wa"].strip()
        catatan = row["catatan"].strip()

        status_auto_formula = (
            f'=IF(H{idx}="Belum Dikirim","Belum Dikirim",'
            f'IF(OR(H{idx}="Dibalas - Tertarik",H{idx}="Demo Dijadwalkan",H{idx}="Pilot Aktif",H{idx}="Tidak Tertarik / Stop",H{idx}="Nomor Tidak Aktif"),H{idx},'
            f'IF(NOT(ISNUMBER(I{idx})),"Isi Tanggal Kirim!",'
            f'IF(H{idx}="Sudah Dikirim",IF(TODAY()-I{idx}>=7,"Perlu Follow-Up H+7",IF(TODAY()-I{idx}>=3,"Perlu Follow-Up H+3","Menunggu Balasan (H+"&TEXT(TODAY()-I{idx},"0")&")")),'
            f'IF(H{idx}="Sudah FU H+3",IF(TODAY()-I{idx}>=7,"Perlu Follow-Up H+7","Menunggu FU H+7 (H+"&TEXT(TODAY()-I{idx},"0")&")"),"Selesai FU H+7")))))'
        )

        values = {
            "A": no_val,
            "B": prio,
            "C": wilayah,
            "D": jenjang,
            "E": nama,
            "F": wa_hp,
            "H": "Belum Dikirim",
            "I": None,
            "J": status_auto_formula,
            "K": f'=IF(ISNUMBER(I{idx}),I{idx}+3,"")',
            "L": f'=IF(ISNUMBER(I{idx}),I{idx}+7,"")',
            "O": "",
            "P": telp_web,
            "Q": alamat,
            "R": pesan_wa,
            "S": wa_link,
            "T": catatan,
        }
        for col, val in values.items():
            c = ws[f"{col}{idx}"]
            c.value = val
            c.font = f_font(9, bold=(col in ("B", "E")), color=NAVY)
            c.fill = input_fill if col in ("I", "O") else row_fill
            c.border = BORDER_ALL
            align_h = "center" if col in ("A", "B", "H", "I", "J", "K", "L") else "left"
            c.alignment = Alignment(horizontal=align_h, vertical="center", wrap_text=False)

        ws[f"I{idx}"].number_format = "yyyy-mm-dd"
        ws[f"K{idx}"].number_format = "dd mmm yyyy"
        ws[f"L{idx}"].number_format = "dd mmm yyyy"

        # G: Kirim WA
        cg = ws[f"G{idx}"]
        cg.border = BORDER_ALL
        cg.alignment = Alignment(horizontal="center", vertical="center")
        if wa_link:
            cg.value = "Buka WA"
            cg.hyperlink = wa_link
            cg.fill = btn_wa_fill
            cg.font = btn_wa_font
        else:
            cg.value = "-"
            cg.fill = row_fill
            cg.font = f_font(9, color=GRAY_TEXT)

        # M: Kirim FU H+3
        cm = ws[f"M{idx}"]
        cm.border = BORDER_ALL
        cm.alignment = Alignment(horizontal="center", vertical="center")
        if wa_62:
            cm.value = "FU H+3"
            cm.hyperlink = build_fu_h3_url(wa_62, nama, row["jenjang"], kontak_nama)
            cm.fill = btn_fu3_fill
            cm.font = btn_fu3_font
        else:
            cm.value = "-"
            cm.fill = row_fill
            cm.font = f_font(9, color=GRAY_TEXT)

        # N: Kirim FU H+7
        cn = ws[f"N{idx}"]
        cn.border = BORDER_ALL
        cn.alignment = Alignment(horizontal="center", vertical="center")
        if wa_62:
            cn.value = "FU H+7"
            cn.hyperlink = build_fu_h7_url(wa_62, nama, row["jenjang"], kontak_nama)
            cn.fill = btn_fu7_fill
            cn.font = btn_fu7_font
        else:
            cn.value = "-"
            cn.fill = row_fill
            cn.font = f_font(9, color=GRAY_TEXT)

    # Data Validation for H5:H{last_row} referencing 'Template & Playbook'!$A$2:$A$10
    dv = DataValidation(
        type="list",
        formula1="'Template & Playbook'!$A$2:$A$10",
        allow_blank=False,
        showDropDown=False,
    )
    dv.error = "Pilih status resmi dari dropdown."
    dv.errorTitle = "Status Tidak Valid"
    ws.add_data_validation(dv)
    dv.add(f"H5:H{last_row}")

    # Conditional Formatting
    prio_range = f"B5:B{last_row}"
    ws.conditional_formatting.add(prio_range, CellIsRule(operator="equal", formula=['"A"'], fill=f_fill(EMERALD_CF), font=f_font(9, bold=True, color=EMERALD_DARK)))
    ws.conditional_formatting.add(prio_range, CellIsRule(operator="equal", formula=['"B"'], fill=f_fill(BLUE_BG), font=f_font(9, bold=True, color=BLUE_DARK)))
    ws.conditional_formatting.add(prio_range, CellIsRule(operator="equal", formula=['"C"'], fill=f_fill(GRAY_BG), font=f_font(9, bold=True, color=SLATE_TEXT)))

    j_range = f"J5:J{last_row}"
    j_rules = [
        ("Perlu Follow-Up H+3", AMBER_BG, AMBER_DARK, True),
        ("Perlu Follow-Up H+7", RED_BG, RED_DARK, True),
        ("Isi Tanggal Kirim!", ORANGE_BG, ORANGE_DARK, True),
        ("Dibalas - Tertarik", EMERALD_CF, EMERALD_DARK, True),
        ("Demo Dijadwalkan", EMERALD_CF, EMERALD_DARK, True),
        ("Pilot Aktif", EMERALD_CF, EMERALD_DARK, True),
        ("Belum Dikirim", SLATE_BG, SLATE_TEXT, False),
        ("Tidak Tertarik / Stop", GRAY_BG, GRAY_TEXT, False),
        ("Nomor Tidak Aktif", GRAY_BG, GRAY_TEXT, False),
    ]
    for val, bg, fg, is_bold in j_rules:
        ws.conditional_formatting.add(
            j_range,
            CellIsRule(operator="equal", formula=[f'"{val}"'], fill=f_fill(bg), font=f_font(9, bold=is_bold, color=fg)),
        )

    h_range = f"H5:H{last_row}"
    ws.conditional_formatting.add(
        h_range,
        CellIsRule(operator="notEqual", formula=['"Belum Dikirim"'], fill=f_fill(INDIGO_BG), font=f_font(9, bold=True, color=INDIGO)),
    )


def build_playbook_sheet(ws):
    ws.views.sheetView[0].showGridLines = True
    ws.column_dimensions["A"].width = 24
    ws.column_dimensions["B"].width = 4
    ws.column_dimensions["C"].width = 24
    ws.column_dimensions["D"].width = 22
    ws.column_dimensions["E"].width = 68
    ws.column_dimensions["F"].width = 30

    # A1:A10 — Official Dropdown Options
    ws["A1"] = "Opsi Status Kirim"
    ws["A1"].font = f_font(10, bold=True, color=WHITE)
    ws["A1"].fill = f_fill(NAVY)
    ws["A1"].border = BORDER_ALL
    ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 24

    for idx, status in enumerate(STATUS_OPTIONS, start=2):
        ws.row_dimensions[idx].height = 20
        c = ws[f"A{idx}"]
        c.value = status
        c.font = f_font(9, color=NAVY)
        c.fill = f_fill(SURFACE if idx % 2 == 0 else WHITE)
        c.border = BORDER_ALL
        c.alignment = Alignment(horizontal="left", vertical="center")

    # C1:F1 — Playbook Header
    ws.merge_cells("C1:F1")
    ws["C1"] = "PLAYBOOK & TEMPLATE PESAN OUTREACH NEOSCHOLA v1.0.0"
    ws["C1"].font = f_font(11, bold=True, color=WHITE)
    ws["C1"].fill = f_fill(NAVY)
    ws["C1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    # Table Headers C2:F2
    pb_headers = [("C", "Tahap / Draft"), ("D", "Kapan Dipakai"), ("E", "Template Pesan"), ("F", "Lampiran & Catatan")]
    for col, title in pb_headers:
        c = ws[f"{col}2"]
        c.value = title
        c.font = f_font(9, bold=True, color=NAVY)
        c.fill = f_fill(GRAY_BG)
        c.border = BORDER_ALL
        c.alignment = Alignment(horizontal="left", vertical="center")

    templates = [
        (
            "Draft D — Balasan 'Boleh'",
            "Saat sekolah membalas 'Boleh' / minta info",
            "Terima kasih banyak Bapak/Ibu [Nama].\n\n"
            "Berikut saya lampirkan:\n"
            "1. Ringkasan Penawaran 1 Halaman (PDF)\n"
            "2. Video singkat gambaran sistem NeoSchola v1.0.0 (±50 detik)\n\n"
            "Jika Bapak/Ibu ingin langsung klik-klik sendiri dari HP atau laptop (tanpa instal aplikasi), portal demonya bisa dibuka di:\n"
            "https://neoschola.floc.site\n\n"
            "Jika dirasa relevan dengan kebutuhan [Nama Sekolah], saya siap jadwalkan sesi demo singkat 15 menit via Google Meet/Zoom bersama Bapak/Ibu dan perwakilan TU/Guru.\n\n"
            "Kira-kira lebih nyaman di hari [Selasa/Rabu] pagi pukul 10.00 atau siang pukul 13.30 WIB?",
            "Lampirkan Penawaran-NeoSchola-A4.pdf + Video Promo + link demo https://neoschola.floc.site",
            175,
        ),
        (
            "Draft E — Follow-Up H+3",
            "3 hari setelah kirim pesan/brosur, belum dibalas",
            "Selamat pagi Bapak/Ibu [Nama], izin follow up singkat dari pesan saya beberapa hari lalu terkait NeoSchola v1.0.0.\n\n"
            "Apakah Bapak/Ibu sudah sempat melihat brosur 1 halaman atau link demo https://neoschola.floc.site?\n\n"
            "Tidak perlu buru-buru — kalau bulan ini agenda sekolah sedang padat, boleh infokan saja apakah lebih cocok kita jadwalkan demo singkat 15 menit minggu depan, atau ditunda dulu ke awal semester depan? Terima kasih, Bapak/Ibu.",
            "Sudah otomatis terpersonalisasi di tombol 'FU H+3' (Kolom M Sheet 2).",
            120,
        ),
        (
            "Draft E — Follow-Up H+7 (Breakup)",
            "7 hari belum dibalas (konfirmasi terakhir halus)",
            "Selamat siang Bapak/Ibu [Nama], semoga kegiatan di [Nama Sekolah] berjalan lancar.\n\n"
            "Saya izin konfirmasi terakhir agar tidak mengganggu jadwal Bapak/Ibu: apakah kuota Pilot Gratis 1 Bulan NeoSchola untuk [Nama Sekolah] masih relevan untuk kita bahas bulan ini, atau sementara saya simpan dulu untuk periode berikutnya?\n\n"
            'Cukup balas "Lanjut" atau "Nanti dulu" saja sudah sangat membantu saya. Terima kasih banyak, Bapak/Ibu.',
            "Sudah otomatis terpersonalisasi di tombol 'FU H+7' (Kolom N Sheet 2).",
            120,
        ),
        (
            "Draft F — Konfirmasi Pilot",
            "Setelah sesi demo disetujui lanjut Pilot 1 Bulan",
            "Terima kasih atas waktunya hari ini, Bapak/Ibu [Nama] dan tim [Nama Sekolah].\n\n"
            "Sesuai kesepakatan tadi, untuk memulai Program Pilot 1 Bulan Gratis (Rp 0) pada [1–2 kelas percontohan, mis. Kelas 4A]:\n"
            "1. Mohon kirimkan daftar nama siswa & NIS kelas percontohan dalam format Excel (format apa adanya tidak apa-apa, tim kami yang rapikan ke template NeoSchola).\n"
            "2. Nama wali kelas & jadwal pelajaran kelas tersebut.\n"
            "3. Logo resmi sekolah untuk dipasang di portal.\n\n"
            "Begitu file diterima, dalam 1–2 hari kerja portal [Nama Sekolah] siap dipakai beserta sesi panduan singkat 20 menit untuk guru & staf TU.",
            "Target onboarding 1–2 hari kerja; mulai dari 1–2 kelas saja.",
            155,
        ),
    ]

    for idx, (tahap, kapan, body, note, row_h) in enumerate(templates, start=3):
        ws.row_dimensions[idx].height = row_h
        bg = SURFACE if idx % 2 == 1 else WHITE
        for col, val, is_bold in [("C", tahap, True), ("D", kapan, False), ("E", body, False), ("F", note, False)]:
            c = ws[f"{col}{idx}"]
            c.value = val
            c.font = f_font(9, bold=is_bold, color=NAVY)
            c.fill = f_fill(bg)
            c.border = BORDER_ALL
            c.alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)

    # Info Box: Link Demo & Jadwal Kirim Aman
    ws.row_dimensions[8].height = 24
    ws.merge_cells("C8:F8")
    ws["C8"] = "ATURAN OPERASIONAL & LINK PENTING"
    ws["C8"].font = f_font(10, bold=True, color=WHITE)
    ws["C8"].fill = f_fill(TEAL)
    ws["C8"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    ops_rows = [
        ("Link Portal Demo", "https://neoschola.floc.site", "Bisa dibuka langsung di HP/laptop tanpa instal aplikasi."),
        ("Kuota Kirim Aman", "10–15 sekolah / hari kerja", "Hindari kirim massal sekaligus agar nomor WA aman dari blokir."),
        ("Jam Kirim Terbaik", "Selasa–Kamis · 08.30–10.30 & 13.00–14.30 WIB", "Saat staf TU & pimpinan sekolah aktif di meja kerja."),
    ]
    for offset, (k, v, desc) in enumerate(ops_rows, start=9):
        ws.row_dimensions[offset].height = 22
        ws[f"C{offset}"] = k
        ws[f"D{offset}"] = v
        ws.merge_cells(f"E{offset}:F{offset}")
        ws[f"E{offset}"] = desc
        style_range(ws, f"C{offset}:F{offset}", fill=f_fill(EMERALD_BG), border=BORDER_ALL)
        ws[f"C{offset}"].font = f_font(9, bold=True, color=NAVY)
        ws[f"D{offset}"].font = f_font(9, bold=True, color=EMERALD_DARK)
        ws[f"E{offset}"].font = f_font(9, color=NAVY)
        ws[f"C{offset}"].alignment = Alignment(horizontal="left", vertical="center")
        ws[f"D{offset}"].alignment = Alignment(horizontal="left", vertical="center")
        ws[f"E{offset}"].alignment = Alignment(horizontal="left", vertical="center")


def main():
    with open(CSV_PATH, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))

    if not rows:
        raise RuntimeError(f"No rows found in {CSV_PATH}")

    wb = openpyxl.Workbook()
    ws_dash = wb.active
    ws_dash.title = "Dashboard"
    ws_prospek = wb.create_sheet("Prospek & Outreach")
    ws_playbook = wb.create_sheet("Template & Playbook")

    last_row = 4 + len(rows)
    build_dashboard(ws_dash, last_row)
    build_prospek_sheet(ws_prospek, rows)
    build_playbook_sheet(ws_playbook)

    wb.save(OUT_XLSX)
    print(f"Generated {OUT_XLSX} with {len(rows)} prospect rows (rows 5..{last_row}).")


if __name__ == "__main__":
    main()
