#!/usr/bin/env python3
"""Buat teks terjemahan WebVTT untuk pemutar video di situs.

Memakai stempel waktu kata dari ElevenLabs (src/narasi.json) dan jadwal adegan
yang sama dengan Remotion (tema.ts): jeda 0,5 dtk sebelum narasi tiap adegan,
0,9 dtk sesudahnya, 30 fps. Kalau angka itu diubah di tema.ts, ubah juga di sini.
"""
import json
import re
import sys
from pathlib import Path

FPS, DEPAN, BELAKANG = 30, 0.5, 0.9
akar = Path(__file__).resolve().parent
narasi = json.loads((akar / "src" / "narasi.json").read_text(encoding="utf-8"))
keluar = Path(sys.argv[1]) if len(sys.argv) > 1 else akar / "out" / "efek-nusantara.vtt"


def jam(d: float) -> str:
    m, s = divmod(d, 60)
    return f"00:{int(m):02d}:{s:06.3f}"


baris, mulai = [], 0
for seg in narasi:
    awal_detik = mulai / FPS + DEPAN
    kini = []
    for k in seg["kata"]:
        if k[0] == "—":
            continue
        kini.append(k)
        if re.search(r"[.?!:]$", k[0]) or (k[0].endswith(",") and len(kini) >= 7) or len(kini) >= 13:
            baris.append(kini); kini = []
    if kini:
        baris.append(kini)
    # ubah baris segmen ini ke waktu global
    for i in range(len(baris)):
        if isinstance(baris[i], list):
            b = baris[i]
            teks = " ".join(k[0].replace("…", "") for k in b)
            baris[i] = (awal_detik + b[0][1], awal_detik + b[-1][2] + 0.4, teks)
    mulai += round((DEPAN + seg["durasi"] + BELAKANG) * FPS)

# Akhir tiap baris tidak boleh melewati awal baris berikutnya, kalau tidak dua
# baris tampil bertumpuk sesaat (jeda 0,4 dtk di atas bisa melampauinya).
for i in range(len(baris) - 1):
    a, z, t = baris[i]
    baris[i] = (a, min(z, baris[i + 1][0] - 0.05), t)

isi = ["WEBVTT", ""]
for n, (a, z, t) in enumerate(baris, 1):
    isi += [str(n), f"{jam(a)} --> {jam(z)}", t, ""]
keluar.parent.mkdir(parents=True, exist_ok=True)
keluar.write_text("\n".join(isi), encoding="utf-8")
print(f"  {len(baris)} baris teks -> {keluar}")
