#!/usr/bin/env python3
"""
Siapkan data + naskah narasi untuk video, LANGSUNG dari CSV pipeline.

Naskah tidak diketik tangan: setiap angka yang diucapkan narator dihitung di
sini dari data/curated/, dengan logika yang sama dengan situs. Jadi angka di
video tidak bisa berbeda dengan angka di situs, dan begitu pipeline menarik
data baru, cukup jalankan ulang skrip ini (lalu buat ulang suaranya).

Keluaran: video/src/data.json

Pakai:
    python video/siapkan.py
"""

from __future__ import annotations

import csv
import json
import re
import statistics
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
CURATED = AKAR / "data" / "curated"
STAGING = AKAR / "data" / "staging"
KELUAR = Path(__file__).resolve().parent / "src" / "data.json"

PPU = "6409"
PROVINSI = "6499"
TOTAL = re.compile(r"produk domestik|^pdrb", re.I)
URUT_TRI = {"Triwulan I": 1, "Triwulan II": 2, "Triwulan III": 3, "Triwulan IV": 4}


def baca(p: Path) -> list[dict]:
    return list(csv.DictReader(p.open(encoding="utf-8")))


def angka(n: float, desimal: int = 1) -> str:
    """Format Indonesia: koma desimal, titik ribuan."""
    s = f"{n:,.{desimal}f}"
    return s.replace(",", "_").replace(".", ",").replace("_", ".")


def angka_en(n: float, desimal: int = 1) -> str:
    return f"{n:,.{desimal}f}"


SEBUTAN = {
    1: "satu", 2: "dua", 3: "tiga", 4: "empat", 5: "lima", 6: "enam", 7: "tujuh",
    8: "delapan", 9: "sembilan", 10: "sepuluh", 11: "sebelas", 12: "dua belas",
    13: "tiga belas", 14: "empat belas", 15: "lima belas", 16: "enam belas",
    17: "tujuh belas",
}


def awal_kalimat(n: int) -> str:
    """Kalimat bahasa Indonesia tidak diawali angka: 16 -> 'Enam belas'."""
    return SEBUTAN.get(n, str(n)).capitalize()


def bersih(s: str) -> str:
    return re.sub(r"<[^>]+>", "", s).strip()


# ---------- pertumbuhan: pra vs pasca ----------
did = baca(CURATED / "analisis_did_pertumbuhan.csv")
laju_did = [r for r in did if r["indikator"].startswith("Laju")]
ppu_did = next(r for r in laju_did if r["wilayah_id"] == PPU)
laju_pra, laju_pasca = float(ppu_did["pra_2015_2021"]), float(ppu_did["pasca_2022_2025"])

# rata-rata pasca-2022 tiap kab/kota, untuk adegan "satu titik menjauh"
wilayah_pasca = sorted(
    [
        {
            "id": r["wilayah_id"],
            "nama": r["wilayah"],
            "pra": float(r["pra_2015_2021"]),
            "pasca": float(r["pasca_2022_2025"]),
            "grup": r["grup"],
        }
        for r in laju_did
        if r["wilayah_id"] != PROVINSI
    ],
    key=lambda d: d["pasca"],
)

# laju tahunan tertinggi daerah lain 2022+ (kalimat yang sama dengan situs)
fakta = baca(STAGING / "facts_long.csv")
laju_tahunan = [
    r for r in fakta
    if r["layer"] == "A" and r["var_id"] == "95" and r["periode"] == "Tahunan" and int(r["tahun"]) >= 2022
]
lain_maks = max(float(r["nilai"]) for r in laju_tahunan if r["wilayah_id"] not in (PPU, PROVINSI))

# ---------- porsi konstruksi PPU ----------
sektor = baca(CURATED / "komposisi_sektor.csv")
konstruksi = sorted(
    (
        {"tahun": int(r["tahun"]), "nilai": float(r["nilai"])}
        for r in sektor
        if r["wilayah_id"] == PPU
        and r["indikator"].startswith("Distribusi")
        and bersih(r["sektor"]).startswith("F. Konstruksi")
    ),
    key=lambda d: d["tahun"],
)
puncak = max(konstruksi, key=lambda d: d["nilai"])
konstruksi_awal = konstruksi[0]

# ---------- tambahan nilai riil 2021 -> tahun terakhir ----------
adhk: dict[str, dict[int, float]] = {}
for r in sektor:
    if r["wilayah_id"] != PPU or not r["indikator"].startswith("PDRB ADHK"):
        continue
    nama = bersih(r["sektor"])
    if TOTAL.search(nama):
        continue
    adhk.setdefault(nama, {})[int(r["tahun"])] = float(r["nilai"])
tahun_akhir = max(t for d in adhk.values() for t in d)
tambah = {k: d[tahun_akhir] - d[2021] for k, d in adhk.items() if 2021 in d and tahun_akhir in d}
tambah_konstruksi = next(v for k, v in tambah.items() if k.startswith("F. Konstruksi"))
lain = {k: v for k, v in tambah.items() if not k.startswith("F. Konstruksi")}
tambah_lain = sum(lain.values())

# ---------- momentum triwulanan ----------
tri = [r for r in baca(CURATED / "triwulanan.csv") if r["wilayah_id"] == PPU and r["periode"] in URUT_TRI]


def seri(var: str) -> list[dict]:
    out = [
        {
            "t": int(r["tahun"]) + (URUT_TRI[r["periode"]] - 1) / 4,
            "label": f"{r['tahun']} Q{URUT_TRI[r['periode']]}",
            "tahun": int(r["tahun"]),
            "q": URUT_TRI[r["periode"]],
            "nilai": float(r["nilai"]),
        }
        for r in tri
        if r["var_id"] == var
    ]
    return sorted(out, key=lambda d: d["t"])


yoy = seri("1022")
level = seri("1018")
yoy_puncak = max(yoy, key=lambda d: d["nilai"])
y2025 = [d for d in yoy if d["tahun"] == 2025]
awal25, akhir25 = y2025[0], y2025[-1]

# Setelah 2025: apakah pertumbuhan pulih? Arah kalimat penutup ditentukan
# data, sama dengan logika situs (naik >= 2 poin dari titik terendah).
lembah = min((d for d in yoy if d["t"] > yoy_puncak["t"]), key=lambda d: d["nilai"])
terakhir = yoy[-1]
naik_lagi = terakhir["t"] > lembah["t"] and terakhir["nilai"] - lembah["nilai"] >= 2
level_rekor = all(d["nilai"] <= level[-1]["nilai"] for d in level)
URUTAN = {1: "pertama", 2: "kedua", 3: "ketiga", 4: "keempat"}

# ---------- naskah narasi ----------
# Ditulis untuk eleven_v4: angka dalam bentuk tertulis biasa. Angka miliaran
# diubah ke triliun karena "5.758 miliar" mudah terbaca sebagai desimal.
triliun_k = tambah_konstruksi / 1000
triliun_l = tambah_lain / 1000

naskah = [
    {
        "id": "pembuka",
        "teks": (
            "Pada 2022, pemerintah mulai membangun ibu kota baru di Kecamatan Sepaku, "
            "Penajam Paser Utara, Kalimantan Timur. [pause] "
            "Apa yang terjadi pada ekonomi di sekitarnya?"
        ),
    },
    {
        "id": "peta",
        "teks": (
            "Kalimantan Timur terdiri atas sepuluh kabupaten dan kota. "
            "Sebelum pembangunan dimulai, ekonomi Penajam Paser Utara nyaris tidak bergerak: "
            f"rata-rata tumbuh hanya {angka(laju_pra, 2)} persen per tahun."
        ),
    },
    {
        "id": "lonjakan",
        "teks": (
            f"Sejak IKN dibangun, angka itu melonjak menjadi {angka(laju_pasca, 1)} persen per tahun. "
            "Sembilan kabupaten dan kota lainnya? "
            f"Tidak satu pun tumbuh lebih dari {angka(lain_maks, 1)} persen dalam setahun."
        ),
    },
    {
        "id": "konstruksi",
        "teks": (
            "Hampir seluruh lonjakan itu datang dari satu sektor. "
            "Porsi konstruksi dalam ekonomi Penajam Paser Utara naik dari sekitar "
            f"{angka(konstruksi_awal['nilai'], 0)} persen… "
            f"menjadi {angka(puncak['nilai'], 1)} persen pada {puncak['tahun']}."
        ),
    },
    {
        "id": "rupiah",
        "teks": (
            f"Dalam rupiah, antara 2021 dan {tahun_akhir}, konstruksi menambah hampir "
            f"{angka(round(triliun_k, 1), 1)} triliun rupiah. "
            f"{awal_kalimat(len(lain))} lapangan usaha lainnya, digabung, hanya menambah sekitar "
            f"{angka(triliun_l, 1)} triliun."
        ),
    },
    {
        "id": "momentum",
        "teks": (
            "Tapi lonjakan itu sudah berhenti. "
            f"Pada awal {awal25['tahun']}, ekonominya masih tumbuh {angka(awal25['nilai'], 0)} persen. "
            f"Di akhir tahun yang sama, tinggal {angka(akhir25['nilai'], 1)} persen."
        ),
    },
    {
        "id": "penutup",
        "teks": (
            (
                "Ekonominya tidak menyusut, hanya mendatar. [pause] "
                f"Lalu, pada triwulan {URUTAN[terakhir['q']]} {terakhir['tahun']}, "
                f"ekonominya tumbuh lagi, {angka(terakhir['nilai'], 1)} persen. "
                + ("Nilainya kini yang tertinggi sepanjang catatan. [pause] " if level_rekor else "[pause] ")
                if naik_lagi
                else "Ekonominya tidak menyusut — hanya berhenti bertambah. [pause] "
            )
            + "Pertanyaannya sekarang: apakah ukuran barunya akan bertahan, "
            "ketika proyek pembangunan selesai?"
        ),
    },
]

# ---------- naskah bahasa Inggris ----------
# Angkanya dari variabel yang sama dengan naskah Indonesia di atas.
SEBUTAN_EN = {
    10: "ten", 11: "eleven", 12: "twelve", 13: "thirteen", 14: "fourteen",
    15: "fifteen", 16: "sixteen", 17: "seventeen",
}
URUTAN_EN = {1: "first", 2: "second", 3: "third", 4: "fourth"}

naskah_en = [
    {
        "id": "pembuka",
        "teks": (
            "In 2022, Indonesia began building its new capital, Nusantara, in the district of Sepaku, "
            "in Penajam Paser Utara, East Kalimantan. [pause] "
            "What happened to the economy around it?"
        ),
    },
    {
        "id": "peta",
        "teks": (
            "East Kalimantan is made up of ten regencies and cities. "
            "Before construction began, the economy of Penajam Paser Utara was barely moving: "
            f"it grew by an average of just {angka_en(laju_pra, 2)} percent a year."
        ),
    },
    {
        "id": "lonjakan",
        "teks": (
            f"Since construction began, that figure has jumped to {angka_en(laju_pasca, 1)} percent a year. "
            "And the nine other regencies and cities? "
            f"Not one of them grew more than {angka_en(lain_maks, 1)} percent in a single year."
        ),
    },
    {
        "id": "konstruksi",
        "teks": (
            "Almost all of that surge came from one sector. "
            "Construction's share of the Penajam Paser Utara economy rose from about "
            f"{angka_en(konstruksi_awal['nilai'], 0)} percent… "
            f"to {angka_en(puncak['nilai'], 1)} percent in {puncak['tahun']}."
        ),
    },
    {
        "id": "rupiah",
        "teks": (
            f"In rupiah, between 2021 and {tahun_akhir}, construction added almost "
            f"{angka_en(round(triliun_k, 1), 1)} trillion. "
            f"The {SEBUTAN_EN.get(len(lain), str(len(lain)))} other sectors, combined, added only about "
            f"{angka_en(triliun_l, 1)} trillion."
        ),
    },
    {
        "id": "momentum",
        "teks": (
            "But that surge has stopped. "
            f"In early {awal25['tahun']}, the economy was still growing at {angka_en(awal25['nilai'], 0)} percent. "
            f"By the end of the same year, just {angka_en(akhir25['nilai'], 1)} percent."
        ),
    },
    {
        "id": "penutup",
        "teks": (
            (
                "The economy did not shrink. It leveled off. [pause] "
                f"Then, in the {URUTAN_EN[terakhir['q']]} quarter of {terakhir['tahun']}, "
                f"it grew again, by {angka_en(terakhir['nilai'], 1)} percent. "
                + ("Its output is now the highest on record. [pause] " if level_rekor else "[pause] ")
                if naik_lagi
                else "The economy did not shrink. It leveled off. [pause] "
            )
            + "The question now is whether its new size will last, once the building is done."
        ),
    },
]

data = {
    "lajuPra": laju_pra,
    "lajuPasca": laju_pasca,
    "lajuLainMaks": lain_maks,
    "wilayahPasca": wilayah_pasca,
    "konstruksi": konstruksi,
    "puncak": puncak,
    "tahunAkhirRiil": tahun_akhir,
    "tambahKonstruksi": tambah_konstruksi,
    "tambahLain": tambah_lain,
    "jumlahSektorLain": len(lain),
    "yoy": yoy,
    "level": level,
    "yoyPuncak": yoy_puncak,
    "awal2025": awal25,
    "akhir2025": akhir25,
    "terakhirYoy": terakhir,
    "naikLagi": naik_lagi,
    "levelRekor": level_rekor,
    "naskah": naskah,
    "naskahEn": naskah_en,
}

KELUAR.parent.mkdir(parents=True, exist_ok=True)
KELUAR.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

total = sum(len(re.sub(r"\[[^\]]+\]", "", s["teks"])) for s in naskah)
print(f"data.json ditulis -> {KELUAR}")
print(f"naskah: {len(naskah)} segmen, ~{total} karakter")
for s in naskah + naskah_en:
    print(f"  [{s['id']}] {s['teks']}")
