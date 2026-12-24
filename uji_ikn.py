#!/usr/bin/env python3
"""
Uji ketahanan temuan: seberapa jauh lonjakan PPU bisa dipercaya?

analyze_ikn.py menghitung SELISIH. Skrip ini mencoba merobohkannya:

  1. Tren sebelum IKN   Apakah PPU sudah menyimpang dari pembandingnya sebelum
                        2022? Kalau ya, selisih sesudahnya bukan hal baru.
  2. Plasebo waktu      Geser tanggal mulai ke tahun palsu (2018, 2019, 2020)
                        memakai data pra-IKN saja. Harusnya tidak muncul apa-apa.
  3. Pembanding sintetis  Campuran berbobot enam wilayah pembanding yang paling
                        mirip PPU selama 2015-2021 (metode kontrol sintetis:
                        bobot >= 0, jumlah = 1), lalu diteruskan ke 2022+.
  4. Buang satu         Hitung ulang (3) sambil membuang tiap pembanding.
  5. Plasebo wilayah    Jalankan (3) untuk SETIAP wilayah lain seolah-olah IKN
                        dibangun di sana. PPU hanya istimewa kalau hasilnya
                        jauh lebih besar daripada hasil plasebo.

YANG JANGAN DIHAPUS SAAT MENULIS NARASI:
  - Dengan 7 wilayah (PPU + 6 pembanding), nilai p terkecil yang MUNGKIN adalah
    1/7 = 0,14. Metode ini tidak akan pernah menghasilkan "signifikan 5%" di
    sini, sebesar apa pun lonjakannya. Jangan menulis "signifikan".
  - Pada ukuran rasio RMSPE, Samarinda (wilayah penyangga) MELAMPAUI PPU karena
    kecocokan pra-IKN-nya kebetulan sangat rapat. Laporkan, jangan sembunyikan.
  - Pembandingnya berada di provinsi yang sama. Kalau IKN ikut mengangkat atau
    menguras mereka, selisihnya ikut bergeser.

Pembobotan dihitung EKSAK tanpa pustaka tambahan: dengan <= 6 pembanding hanya
ada 63 himpunan bagian, jadi semuanya diselesaikan (sistem KKT) dan yang
galatnya terkecil dengan bobot tak negatif dipakai.

Pakai:
    python uji_ikn.py        (setelah transform_ikn.py)

Output (data/curated/):
    uji_pratren.csv  uji_plasebo_waktu.csv  uji_sintetis.csv
    uji_bobot.csv    uji_plasebo_wilayah.csv  uji_plasebo_jalur.csv

Data bersumber dari API Badan Pusat Statistik (BPS).
"""

from __future__ import annotations

import csv
import math
import statistics
from itertools import combinations

from analyze_ikn import (CONTROL_IDS, CORE_ID, CURATED, POST, PRE, RING_IDS,
                         VAR_GROWTH, load, name_of, series)

VAR_LEVEL = "93"        # PDRB ADHK (Miliar Rp)
TAHUN_PALSU = (2018, 2019, 2020)


def solve(a: list[list[float]], b: list[float]) -> list[float] | None:
    """Eliminasi Gauss dengan pivot parsial. None kalau singular."""
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(m[r][c]))
        if abs(m[p][c]) < 1e-10:
            return None
        m[c], m[p] = m[p], m[c]
        for r in range(n):
            if r != c:
                k = m[r][c] / m[c][c]
                for j in range(c, n + 1):
                    m[r][j] -= k * m[c][j]
    return [m[i][n] / m[i][i] for i in range(n)]


def bobot_sintetis(target: list[float], donor: dict[str, list[float]]) -> dict[str, float]:
    """Bobot w >= 0, sum(w) = 1 yang meminimalkan sum((target - donor*w)^2)."""
    terbaik: tuple[float, dict[str, float]] | None = None
    ids = list(donor)
    for k in range(1, len(ids) + 1):
        for s in combinations(ids, k):
            # KKT: [2D'D  1; 1' 0] [w; lambda] = [2D'y; 1]
            a = [[2 * sum(x * y for x, y in zip(donor[i], donor[j])) for j in s] + [1.0]
                 for i in s] + [[1.0] * k + [0.0]]
            b = [2 * sum(x * y for x, y in zip(donor[i], target)) for i in s] + [1.0]
            sol = solve(a, b)
            if sol is None or min(sol[:k]) < -1e-9:
                continue
            w = {i: max(0.0, v) for i, v in zip(s, sol)}
            galat = sum((t - sum(w[i] * donor[i][n] for i in s)) ** 2
                        for n, t in enumerate(target))
            if terbaik is None or galat < terbaik[0] - 1e-12:
                terbaik = (galat, w)
    assert terbaik is not None      # himpunan satu anggota selalu layak
    return {i: terbaik[1].get(i, 0.0) for i in ids}


def rmspe(xs: list[float]) -> float:
    return math.sqrt(statistics.fmean(x * x for x in xs))


def main() -> None:
    rows = load()
    pra, pasca = list(PRE), list(POST)
    tahun = pra + pasca
    semua = [CORE_ID] + RING_IDS + CONTROL_IDS
    nama = {w: name_of(rows, w) for w in semua}

    level = {w: series(rows, VAR_LEVEL, w) for w in semua}
    # Indeks 2015 = 100 supaya wilayah kecil dan besar bisa dicampur.
    idx = {w: {t: level[w][t] / level[w][pra[0]] * 100 for t in tahun} for w in semua}
    laju = {w: series(rows, VAR_GROWTH, w) for w in semua}

    def sintetis(w: str, donor: list[str]) -> tuple[dict[str, float], dict[int, float]]:
        b = bobot_sintetis([idx[w][t] for t in pra], {d: [idx[d][t] for t in pra] for d in donor})
        return b, {t: sum(b[d] * idx[d][t] for d in donor) for t in tahun}

    def dump(name: str, data: list[dict]) -> None:
        p = CURATED / name
        with p.open("w", newline="", encoding="utf-8") as f:
            wr = csv.DictWriter(f, fieldnames=list(data[0].keys()))
            wr.writeheader()
            wr.writerows(data)
        print(f"  {p}  ({len(data)} baris)")

    print("=== KELUARAN ===")

    # 1. Tren sebelum IKN
    dump("uji_pratren.csv", [{
        "tahun": t,
        "laju_ppu": round(laju[CORE_ID][t], 2),
        "laju_pembanding": round(statistics.fmean(laju[c][t] for c in CONTROL_IDS), 2),
        "selisih": round(laju[CORE_ID][t] - statistics.fmean(laju[c][t] for c in CONTROL_IDS), 2),
        "jendela": "pra" if t in PRE else "pasca",
    } for t in tahun])

    # 2. Plasebo waktu: hanya memakai data pra-IKN
    def did(awal: int, akhir: int, mulai: int) -> float:
        def delta(w: str) -> float:
            return (statistics.fmean(laju[w][t] for t in range(mulai, akhir + 1))
                    - statistics.fmean(laju[w][t] for t in range(awal, mulai)))
        return delta(CORE_ID) - statistics.fmean(delta(c) for c in CONTROL_IDS)

    dump("uji_plasebo_waktu.csv",
         [{"mulai": m, "jenis": "palsu", "did": round(did(pra[0], pra[-1], m), 2)}
          for m in TAHUN_PALSU]
         + [{"mulai": pasca[0], "jenis": "asli",
             "did": round(did(pra[0], pasca[-1], pasca[0]), 2)}])

    # 3 + 4. Pembanding sintetis dan buang-satu
    bobot, sint = sintetis(CORE_ID, CONTROL_IDS)
    tanpa = {d: sintetis(CORE_ID, [c for c in CONTROL_IDS if c != d])[1] for d in CONTROL_IDS}
    dasar = level[CORE_ID][pra[0]] / 100
    dump("uji_sintetis.csv", [{
        "tahun": t,
        "ppu_miliar": round(level[CORE_ID][t], 2),
        "sintetis_miliar": round(sint[t] * dasar, 2),
        "sintetis_min_miliar": round(min(x[t] for x in tanpa.values()) * dasar, 2),
        "sintetis_maks_miliar": round(max(x[t] for x in tanpa.values()) * dasar, 2),
        "selisih_miliar": round((idx[CORE_ID][t] - sint[t]) * dasar, 2),
        "selisih_persen": round((idx[CORE_ID][t] / sint[t] - 1) * 100, 2),
    } for t in tahun])
    dump("uji_bobot.csv", [{"wilayah_id": d, "wilayah": nama[d], "bobot": round(bobot[d], 4)}
                           for d in sorted(CONTROL_IDS, key=lambda d: -bobot[d])])

    # 5. Plasebo wilayah. Donornya selalu dari enam pembanding (minus diri
    #    sendiri): PPU dan penyangga tidak pernah jadi donor karena kena dampak.
    ringkas, jalur = [], []
    for w in semua:
        _, s = sintetis(w, [c for c in CONTROL_IDS if c != w])
        gap = {t: idx[w][t] - s[t] for t in tahun}
        r0, r1 = rmspe([gap[t] for t in pra]), rmspe([gap[t] for t in pasca])
        grup = "inti" if w == CORE_ID else "ring" if w in RING_IDS else "kontrol"
        ringkas.append({"wilayah_id": w, "wilayah": nama[w], "grup": grup,
                        "rmspe_pra": round(r0, 2), "rmspe_pasca": round(r1, 2),
                        "rasio": round(r1 / r0, 1),
                        "selisih_akhir_persen": round((idx[w][tahun[-1]] / s[tahun[-1]] - 1) * 100, 2)})
        jalur += [{"wilayah_id": w, "wilayah": nama[w], "grup": grup, "tahun": t,
                   "selisih_persen": round((idx[w][t] / s[t] - 1) * 100, 2)} for t in tahun]
    dump("uji_plasebo_wilayah.csv", sorted(ringkas, key=lambda r: -r["rasio"]))
    dump("uji_plasebo_jalur.csv", jalur)

    print("\nBobot sintetis:", ", ".join(f"{nama[d]} {b:.0%}" for d, b in bobot.items() if b > .005))
    print(f"RMSPE pra-IKN PPU: {rmspe([idx[CORE_ID][t] - sint[t] for t in pra]):.2f} (indeks 2015=100)")
    for r in sorted(ringkas, key=lambda r: -r["rasio"]):
        print(f"  {r['wilayah']:22s}{r['grup']:9s} rasio {r['rasio']:6.1f}   "
              f"selisih akhir {r['selisih_akhir_persen']:7.1f}%")


if __name__ == "__main__":
    main()
