#!/usr/bin/env python3
"""
Pemeriksaan otomatis: apakah data konsisten dengan dirinya sendiri, dan apakah
video masih mengucapkan angka yang sama dengan data?

Dijalankan setelah pipeline dan di GitHub Actions. Keluar dengan kode 1 kalau
ada yang gagal, supaya angka usang ketahuan sebelum terbit.

Pakai:
    python periksa_ikn.py
"""

from __future__ import annotations

import csv
import json
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

from analyze_ikn import CONTROL_IDS, CORE_ID, POST, PROVINCE_AGG, RING_IDS

ROOT = Path(__file__).resolve().parent
CURATED = ROOT / "data/curated"
KAB = [CORE_ID] + RING_IDS + CONTROL_IDS
TRIWULAN = ["Triwulan I", "Triwulan II", "Triwulan III", "Triwulan IV"]
gagal: list[str] = []


def baca(p: Path) -> list[dict]:
    return list(csv.DictReader(p.open(encoding="utf-8")))


def cek(nama: str, masalah: list[str]) -> None:
    print(f"  {'GAGAL' if masalah else 'ok   '} {nama}")
    for m in masalah[:5]:
        print(f"          {m}")
    if len(masalah) > 5:
        print(f"          ... dan {len(masalah) - 5} lagi")
    if masalah:
        gagal.append(nama)


fakta = baca(ROOT / "data/staging/facts_long.csv")
nilai = {(r["layer"], r["domain"], r["var_id"], r["wilayah_id"], r["sektor_id"],
          int(r["tahun"]), r["periode"]): float(r["nilai"]) for r in fakta}


def a(var: str, w: str, th: int, periode: str = "Tahunan") -> float | None:
    return nilai.get(("A", "6400", var, w, "", th, periode))


print("=== DATA ===")
hitung = Counter((r["layer"], r["domain"], r["var_id"], r["wilayah_id"], r["sektor_id"],
                  r["tahun"], r["periode"]) for r in fakta)
cek("tidak ada baris ganda", [str(k) for k, n in hitung.items() if n > 1])

# Salinan dobel dari BPS boleh ditolak; nilai yang benar-benar hilang tidak.
cek("tidak ada nilai yang gagal di-decode",
    [str(r) for r in baca(ROOT / "data/staging/rejects.csv") if not r["alasan"].startswith("salinan")])

tahun = sorted({int(r["tahun"]) for r in fakta if r["var_id"] == "95" and r["layer"] == "A"})
cek("10 kabupaten/kota lengkap tiap tahun (PDRB, laju, kemiskinan)",
    [f"var {v} {w} {t} kosong" for v in ("93", "95", "111") for w in KAB for t in tahun
     if a(v, w, t) is None])

# Laju yang diterbitkan BPS harus cocok dengan laju yang dihitung dari nilainya.
cek("laju tahunan cocok dengan nilai PDRB (selisih <= 0,1 poin)",
    [f"{w} {t}: terbit {a('95', w, t)} hitung {h:.2f}" for w in KAB + [PROVINCE_AGG]
     for t in tahun[1:] if abs((h := (a("93", w, t) / a("93", w, t - 1) - 1) * 100) - a("95", w, t)) > 0.1])

cek("laju triwulanan cocok dengan nilai PDRB (selisih <= 0,1 poin)",
    [f"{w} {t} {q}: terbit {a('1022', w, t, q)} hitung {(x / y - 1) * 100:.2f}"
     for w in KAB for t in range(2023, 2100) for q in TRIWULAN
     if (x := a("1018", w, t, q)) and (y := a("1018", w, t - 1, q))
     and a("1022", w, t, q) is not None and abs((x / y - 1) * 100 - a("1022", w, t, q)) > 0.1])

cek("jumlah empat triwulan cocok dengan PDRB setahun (selisih <= 0,5%)",
    [f"{w} {t}: triwulanan {sum(q):.0f} tahunan {a('93', w, t):.0f}"
     for w in KAB for t in range(2022, tahun[-1] + 1)
     if None not in (q := [a("1018", w, t, k) for k in TRIWULAN])
     and abs(sum(q) / a("93", w, t) - 1) > 0.005])

pangsa: dict = defaultdict(float)
for r in fakta:
    if r["layer"] == "B" and r["indikator"].startswith("Distribusi") and r["periode"] == "Tahunan" \
            and not re.match(r"(<[^>]+>)*\s*(produk domestik|pdrb)", r["sektor"], re.I):
        pangsa[(r["wilayah_id"], r["tahun"])] += float(r["nilai"])
cek("pangsa sektor berjumlah 100% (selisih <= 0,2)",
    [f"{k}: {v:.2f}" for k, v in pangsa.items() if abs(v - 100) > 0.2])

# Jebakan var_id per domain: tabel yang salah tetap terisi rapi, tanpa error.
# Bukti tabel sektornya benar: jumlahnya sama dengan PDRB resmi daerah itu.
riil: dict = defaultdict(float)
for r in fakta:
    if r["layer"] == "B" and r["indikator"].startswith("PDRB ADHK") and r["periode"] == "Tahunan" \
            and not re.match(r"(<[^>]+>)*\s*(produk domestik|pdrb)", r["sektor"], re.I):
        riil[(r["wilayah_id"], int(r["tahun"]))] += float(r["nilai"])
cek("jumlah sektor sama dengan PDRB resmi di 10 kabupaten/kota (selisih <= 0,1%)",
    [f"{w} {t}: {riil.get((w, t))} vs {a('93', w, t)}" for w in KAB for t in tahun
     if (w, t) not in riil or abs(riil[(w, t)] / a("93", w, t) - 1) > 0.001])

print("=== ANALISIS ===")
# Jendela "sesudah" ditulis tangan (nama kolom dan teks situs menyebut tahunnya).
# Begitu PDRB setahun yang baru masuk, memperpanjangnya adalah keputusan sadar.
cek("jendela sesudah 2022 mencakup tahun data terakhir",
    [f"data sampai {tahun[-1]}, jendela sampai {POST.stop - 1}: perpanjang POST di analyze_ikn.py "
     f"dan sebutan 2022-{POST.stop - 1} di situs"] if tahun[-1] != POST.stop - 1 else [])
tri = {r["wilayah_id"] for r in baca(CURATED / "triwulanan.csv")}
cek("triwulanan.csv memuat 10 kabupaten/kota", [w for w in KAB if w not in tri])
bobot = [float(r["bobot"]) for r in baca(CURATED / "uji_bobot.csv")]
cek("bobot pembanding sintetis sah (>= 0, jumlah 1)",
    [str(bobot)] if min(bobot) < 0 or abs(sum(bobot) - 1) > 0.001 else [])
did = next(float(r["did_vs_kontrol"]) for r in baca(CURATED / "analisis_did_pertumbuhan.csv")
           if r["wilayah_id"] == CORE_ID and r["indikator"].startswith("Laju"))
uji = next(float(r["did"]) for r in baca(CURATED / "uji_plasebo_waktu.csv") if r["jenis"] == "asli")
cek("analyze_ikn.py dan uji_ikn.py sepakat soal selisih utama",
    [f"{did} vs {uji}"] if abs(did - uji) > 0.02 else [])

print("=== VIDEO ===")
# Bandingkan kata yang DIUCAPKAN (stempel waktu) dengan naskah dari data.
bersih = lambda s: re.findall(r"[\w.,]*\w", re.sub(r"\[[^\]]*\]", " ", s.lower()))
data_video = json.loads((ROOT / "video/src/data.json").read_text(encoding="utf-8"))
for bahasa, kunci, rekaman in [("Indonesia", "naskah", "narasi.json"), ("Inggris", "naskahEn", "narasi-en.json")]:
    ucapan = {s["id"]: bersih(" ".join(k[0] for k in s["kata"]))
              for s in json.loads((ROOT / "video/src" / rekaman).read_text(encoding="utf-8"))}
    naskah = {s["id"]: bersih(s["teks"]) for s in data_video[kunci]}
    cek(f"narasi {bahasa} yang diucapkan sama dengan naskah dari data",
        [f"segmen '{k}' perlu direkam ulang" for k in naskah if ucapan.get(k) != naskah[k]])

print("=== KERAHASIAAN ===")
berkas = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True).stdout.split("\n")
teks = [f for f in berkas if f.endswith((".py", ".ts", ".tsx", ".astro", ".md", ".mjs", ".json", ".csv", ".yml"))
        and not f.endswith("package-lock.json")]
cek("tidak ada yang mirip token API di berkas yang dilacak git",
    [f for f in teks if (ROOT / f).exists()
     and re.search(r"(?<![0-9a-f])[0-9a-f]{32,}(?![0-9a-f])", (ROOT / f).read_text(encoding="utf-8", errors="ignore"), re.I)])

print(f"\n{'SEMUA LOLOS' if not gagal else str(len(gagal)) + ' PEMERIKSAAN GAGAL'}")
sys.exit(1 if gagal else 0)
