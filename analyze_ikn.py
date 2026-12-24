#!/usr/bin/env python3
"""
Analisis dampak IKN: dari tabel tidy long -> temuan yang bisa diklaim.

Pertanyaannya bukan "berapa pertumbuhan PPU" (itu sudah ada di curated), tapi
"seberapa banyak dari lonjakan itu yang TIDAK terjadi di wilayah pembanding".
Karena itu dipakai difference-in-differences sederhana.

Desain:
  Perlakuan  : PPU 6409 (lokasi IKN) sebagai inti; Balikpapan 6471, Samarinda
               6472, Kutai Kartanegara 6403 sebagai ring penyangga.
  Kontrol    : 6 kab/kota Kaltim non-penyangga (Paser, Kutai Barat, Kutai Timur,
               Berau, Mahakam Ulu, Bontang).
  Pra        : 2015-2021.  Pasca: 2022-2025 (UU IKN Feb 2022, groundbreaking 2022).
  DiD        : (rata2 pasca - rata2 pra) wilayah  MINUS  hal yang sama di kontrol.

CATATAN yang JANGAN dihapus saat menulis narasi dashboard:
  - Agregat Provinsi Kaltim (6499) TIDAK dipakai sebagai kontrol. Wilayah
    penyangga adalah bagian dari provinsi itu, jadi kontrolnya terkontaminasi.
  - Kelompok kontrol didominasi ekonomi batu bara (Kutai Timur, Berau, Bontang).
    Lonjakan harga batu bara 2021-2022 mengangkat kontrol, sehingga estimasi DiD
    di sini cenderung KONSERVATIF (dampak IKN kemungkinan diremehkan, bukan
    dilebih-lebihkan). Sebut ini di dashboard.
  - Ini bukan uji kausal formal: uji ketahanan ada di uji_ikn.py, tapi tidak ada inferensi
    statistik, n wilayah kecil. Sajikan sebagai selisih deskriptif yang terstruktur.
  - Porsi konstruksi memakai harga BERLAKU. Di daerah batu bara porsinya bisa turun
    hanya karena harga batu bara naik, bukan karena pembangunan berkurang. Karena
    itu nilai riil konstruksi (harga konstan) selalu dihitung berdampingan.

Pakai:
    python analyze_ikn.py

Output:
    data/curated/analisis_did_pertumbuhan.csv
    data/curated/analisis_sektor_konstruksi.csv
    data/curated/analisis_kesejahteraan.csv

Data bersumber dari API Badan Pusat Statistik (BPS).
"""

from __future__ import annotations

import csv
import re
import statistics
from pathlib import Path

STAGING = Path("data/staging/facts_long.csv")
CURATED = Path("data/curated")

CORE_ID = "6409"                                   # Penajam Paser Utara
RING_IDS = ["6471", "6472", "6403"]                # Balikpapan, Samarinda, Kukar
TREATED_IDS = [CORE_ID] + RING_IDS
CONTROL_IDS = ["6401", "6402", "6404", "6405", "6411", "6474"]
PROVINCE_AGG = "6499"

PRE = range(2015, 2022)     # 2015-2021
POST = range(2022, 2026)    # 2022-2025

# Indikator dirujuk lewat var_id, BUKAN pencocokan substring judul: label var 93
# ("PDRB ADHK menurut kab/kota") adalah substring dari label var 95 ("Laju
# pertumbuhan PDRB ADHK menurut kab/kota"), jadi substring saling menimpa.
VAR_GROWTH = "95"       # Laju pertumbuhan PDRB ADHK (%)
VAR_PERCAPITA = "526"   # PDRB per kapita ADHK (Juta Rp)
VAR_POVERTY = "111"     # Persentase penduduk miskin P0 (%)
VAR_TPT = "59"          # TPT (%)
VAR_POP = "943"         # Proyeksi penduduk SP2020 (Ribu Jiwa)
IND_SHARE = "Distribusi PDRB ADHB menurut lapangan usaha"
IND_RIIL = "PDRB ADHK menurut lapangan usaha"
TAHUN_DASAR = 2021          # tahun terakhir sebelum pembangunan IKN

# Penyebut per kapita memakai proyeksi penduduk SP2020. Untuk PPU proyeksi itu
# melonjak 178 -> 523 ribu jiwa (2020->2026) karena SUDAH memuat asumsi migrasi
# IKN. Memakainya sebagai penyebut membuat "dampak IKN" sebagian berasal dari
# asumsi IKN -- sirkular. Karena itu jendela per kapita dipotong di 2024, dan
# hasilnya tetap dilaporkan sebagai indikatif saja.
POST_PERCAPITA = range(2022, 2025)  # 2022-2024

TOTAL_ROW = re.compile(r"produk domestik regional bruto", re.I)


def load() -> list[dict]:
    rows = list(csv.DictReader(STAGING.open(encoding="utf-8")))
    for r in rows:
        r["tahun"] = int(r["tahun"])
        r["nilai"] = float(r["nilai"])
        r["sektor"] = re.sub(r"<[^>]+>", "", r["sektor"]).strip()
    return rows


def series(rows: list[dict], var_id: str, wilayah_id: str) -> dict[int, float]:
    return {r["tahun"]: r["nilai"] for r in rows
            if r["layer"] == "A" and r["periode"] == "Tahunan"
            and r["var_id"] == var_id and r["wilayah_id"] == wilayah_id}


def mean_of(s: dict[int, float], years) -> float | None:
    vals = [s[y] for y in years if y in s]
    return statistics.fmean(vals) if vals else None


def name_of(rows: list[dict], wid: str) -> str:
    return next((r["wilayah"] for r in rows if r["wilayah_id"] == wid), wid)


def did_table(rows: list[dict], var_id: str, label: str,
              post_years=POST) -> list[dict]:
    """Hitung pra/pasca/selisih tiap wilayah + DiD terhadap rata-rata kontrol."""
    def stats_for(wid: str) -> tuple[float | None, float | None, float | None]:
        s = series(rows, var_id, wid)
        pre, post = mean_of(s, PRE), mean_of(s, post_years)
        delta = post - pre if (pre is not None and post is not None) else None
        return pre, post, delta

    control_deltas = [d for wid in CONTROL_IDS if (d := stats_for(wid)[2]) is not None]
    control_delta = statistics.fmean(control_deltas) if control_deltas else 0.0

    out: list[dict] = []
    for wid in TREATED_IDS + CONTROL_IDS + [PROVINCE_AGG]:
        pre, post, delta = stats_for(wid)
        if pre is None or post is None:
            continue
        if wid == CORE_ID:
            grup = "perlakuan-inti"
        elif wid in RING_IDS:
            grup = "perlakuan-ring"
        elif wid == PROVINCE_AGG:
            grup = "agregat-provinsi"
        else:
            grup = "kontrol"
        out.append({
            "indikator": label,
            "wilayah_id": wid,
            "wilayah": name_of(rows, wid),
            "grup": grup,
            "pra_2015_2021": round(pre, 2),
            "pasca_2022_2025": round(post, 2),
            "selisih": round(delta, 2),
            # DiD tidak bermakna untuk anggota kontrol itu sendiri / agregat
            "did_vs_kontrol": round(delta - control_delta, 2)
            if grup.startswith("perlakuan") else "",
        })
    return out


def construction_share(rows: list[dict]) -> list[dict]:
    """Porsi dan nilai riil sektor Konstruksi di 10 kabupaten/kota."""
    def seri_konstruksi(wid: str, indikator: str) -> dict[int, float]:
        return {r["tahun"]: r["nilai"] for r in rows
                if r["layer"] == "B" and r["wilayah_id"] == wid
                and r["periode"] == "Tahunan"
                and r["indikator"].startswith(indikator)
                and r["sektor"].startswith("F. Konstruksi")}

    out: list[dict] = []
    for wid in TREATED_IDS + CONTROL_IDS:
        s = seri_konstruksi(wid, IND_SHARE)
        riil = seri_konstruksi(wid, IND_RIIL)
        akhir = max(riil)
        pre, post = mean_of(s, PRE), mean_of(s, POST)
        if pre is None or post is None:
            continue
        puncak = max(((y, v) for y, v in s.items() if y in POST), key=lambda t: t[1])
        out.append({
            "wilayah_id": wid,
            "wilayah": name_of(rows, wid),
            "pangsa_konstruksi_pra": round(pre, 2),
            "pangsa_konstruksi_pasca": round(post, 2),
            "perubahan_poin_persen": round(post - pre, 2),
            "puncak_tahun": puncak[0],
            "puncak_pangsa": round(puncak[1], 2),
            "grup": "inti" if wid == CORE_ID else "ring" if wid in RING_IDS else "kontrol",
            "tahun_akhir": akhir,
            "riil_2021_miliar": round(riil[TAHUN_DASAR], 2),
            "riil_akhir_miliar": round(riil[akhir], 2),
            "tumbuh_riil_persen": round((riil[akhir] / riil[TAHUN_DASAR] - 1) * 100, 1),
        })
    return sorted(out, key=lambda r: -r["perubahan_poin_persen"])


def show(title: str, rows: list[dict], cols: list[str], widths: list[int]) -> None:
    print(f"\n{title}")
    print("  " + "".join(c[:w].ljust(w + 1) for c, w in zip(cols, widths)))
    for r in rows:
        cells = []
        for c, w in zip(cols, widths):
            v = r[c]
            cells.append((f"{v:.2f}" if isinstance(v, float) else str(v))[:w].ljust(w + 1))
        print("  " + "".join(cells))


def main() -> None:
    rows = load()
    CURATED.mkdir(parents=True, exist_ok=True)

    print("=" * 78)
    print("ANALISIS DAMPAK IKN -- difference-in-differences deskriptif")
    print(f"pra {PRE.start}-{PRE.stop - 1}  vs  pasca {POST.start}-{POST.stop - 1}")
    print(f"kontrol: {len(CONTROL_IDS)} kab/kota Kaltim non-penyangga")
    print("=" * 78)

    did_rows: list[dict] = []
    specs = [
        (VAR_GROWTH, "Laju pertumbuhan PDRB ADHK (%)", POST),
        (VAR_PERCAPITA, "PDRB per kapita ADHK (Juta Rp) [pasca dipotong 2024]",
         POST_PERCAPITA),
        (VAR_POVERTY, "Penduduk miskin P0 (%)", POST),
        (VAR_TPT, "TPT (%)", POST),
    ]
    for var_id, label, post_years in specs:
        t = did_table(rows, var_id, label, post_years)
        did_rows += t
        show(label, t,
             ["wilayah", "grup", "pra_2015_2021", "pasca_2022_2025", "selisih", "did_vs_kontrol"],
             [20, 16, 9, 9, 8, 8])

    sektor = construction_share(rows)
    show("Sektor Konstruksi: porsi terhadap PDRB (%) dan pertumbuhan riil", sektor,
         ["wilayah", "pangsa_konstruksi_pra", "pangsa_konstruksi_pasca",
          "perubahan_poin_persen", "riil_2021_miliar", "riil_akhir_miliar", "tumbuh_riil_persen"],
         [20, 9, 9, 9, 9, 9, 9])

    def dump(name: str, data: list[dict]) -> None:
        p = CURATED / name
        with p.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(data[0].keys()))
            w.writeheader()
            w.writerows(data)
        print(f"  {p}  ({len(data)} baris)")

    print("\n=== KELUARAN ===")
    dump("analisis_did_pertumbuhan.csv",
         [r for r in did_rows if r["indikator"].startswith(("Laju", "PDRB"))])
    dump("analisis_kesejahteraan.csv",
         [r for r in did_rows if r["indikator"].startswith(("Penduduk", "TPT"))])
    dump("analisis_sektor_konstruksi.csv", sektor)

    pop = series(rows, VAR_POP, CORE_ID)
    print("\n=== PERINGATAN UNTUK NARASI DASHBOARD ===")
    print("  - Kontrol didominasi ekonomi batu bara; boom harga 2021-22 mengangkat")
    print("    kontrol, jadi angka DiD di atas cenderung MEREMEHKAN dampak IKN.")
    print("  - Selisih deskriptif; uji ketahanannya di uji_ikn.py")
    print("    terstruktur, bukan klaim kausal. Sebutkan apa adanya.")
    print("  - Porsi konstruksi memakai harga berlaku; baca berdampingan dengan nilai riilnya.")
    print(f"  - PENYEBUT PER KAPITA SIRKULAR: proyeksi penduduk PPU {pop.get(2020, 0):.0f}"
          f" -> {pop.get(2026, 0):.0f} ribu jiwa (x{pop.get(2026, 1) / pop.get(2020, 1):.1f}),")
    print("    sudah memuat asumsi migrasi IKN dari BPS. Angka per kapita PPU karena itu")
    print("    dipotong di 2024 dan tetap harus disajikan sebagai indikatif, bukan bukti.")


if __name__ == "__main__":
    main()
