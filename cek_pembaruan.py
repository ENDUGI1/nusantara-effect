#!/usr/bin/env python3
"""
Tanya BPS: adakah data yang lebih baru daripada yang tersimpan di repo?

Hanya membaca, tidak mengubah satu berkas pun. Untuk tiap tabel yang dipakai,
skrip ini meminta tahun terakhir yang tersimpan PLUS tahun sesudahnya (tempat
rilis baru dan revisi hampir selalu muncul), lalu membandingkan nilainya satu
per satu dengan data/raw/. Cukup satu permintaan per tabel: API mengabaikan
tahun yang belum ada, jadi daftar tahunnya tidak perlu ditanyakan dulu.

Batasannya: revisi pada tahun-tahun lama tidak terlihat di sini. Untuk itu
tarik ulang semuanya dengan `extract_ikn.py --quarterly --refresh`.

Pakai:
    set BPS_API_KEY=token_anda            # PowerShell: $env:BPS_API_KEY="..."
    python cek_pembaruan.py               # 35 tabel, sekitar 4 menit
    python cek_pembaruan.py --utama       # empat tabel penentu cerita, +-15 detik

Kode keluar: 0 = tidak ada yang baru, 10 = ada data baru, 1 = galat.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time

import extract_ikn as ex

# Tabel yang langsung mengubah isi tulisan: PDRB tahunan, PDRB triwulanan,
# laju triwulanan, dan komposisi sektor Penajam Paser Utara.
UTAMA = {("6400", "93"), ("6400", "1018"), ("6400", "1022"), ("6409", "33")}


def daftar_tabel() -> list[tuple[str, str, str]]:
    a = {**ex.COMPARISON_VARS, **ex.COMPARISON_VARS_QUARTERLY}
    tabel = [(ex.PROVINCE_DOMAIN, v, d) for v, d in a.items()]
    for dom, isi in ex.SECTORAL_VARS_BY_DOMAIN.items():
        tabel += [(dom, v, f"{ex.KAB_DOMAINS[dom]}: {d}") for v, d in isi.items()]
    return tabel


def tersimpan(domain: str, var: str) -> tuple[dict[str, object], int]:
    """Semua nilai yang tersimpan, dan th_id terakhirnya (0 kalau kosong)."""
    nilai: dict[str, object] = {}
    akhir = 0
    for f in sorted((ex.RAW_DIR / f"{domain}_{var}").glob("th*.json")):
        p = json.loads(f.read_text(encoding="utf-8"))
        if ex.is_valid_payload(p):
            nilai.update(p["datacontent"])
            akhir = max([akhir] + [int(th["val"]) for th in p["tahun"]])
    return nilai, akhir


def bandingkan(lama: dict, baru: dict) -> tuple[list[str], list[str]]:
    """Kunci yang belum pernah ada, dan kunci yang nilainya direvisi."""
    tambah = [k for k in baru if k not in lama]
    ubah = [k for k in baru if k in lama and str(baru[k]) != str(lama[k])]
    return tambah, ubah


def main() -> None:
    ap = argparse.ArgumentParser(description="Cek data baru di BPS tanpa mengubah berkas")
    ap.add_argument("--utama", action="store_true", help="Hanya empat tabel penentu cerita")
    args = ap.parse_args()
    key = os.environ.get("BPS_API_KEY")
    if not key:
        ex.die('BPS_API_KEY belum di-set. PowerShell: $env:BPS_API_KEY="token_anda"')

    ada_baru, bermasalah = [], []
    for domain, var, label in daftar_tabel():
        if args.utama and (domain, var) not in UTAMA:
            continue
        lama, akhir = tersimpan(domain, var)
        if not akhir:
            bermasalah.append(f"{domain}/{var}")
            print(f"  !!  {domain}/{var}  belum ada di data/raw/  -- {label}")
            continue
        # Sudah di tahun berjalan: mundur satu, supaya revisi tahun lalu terlihat.
        awal = min(akhir, ex.TH_ID_MAX - 1)
        p = ex.api_get(f"list/model/data/lang/ind/domain/{domain}/var/{var}/th/{awal}:{awal + 1}", key)
        time.sleep(ex.SLEEP_BETWEEN)
        if not ex.is_valid_payload(p):
            bermasalah.append(f"{domain}/{var}")
            print(f"  !!  {domain}/{var}  respons kosong  -- {label}")
            continue
        tambah, ubah = bandingkan(lama, p["datacontent"])
        tanda = "BARU" if tambah or ubah else "sama"
        print(f"  {tanda}  {domain}/{var:<5} s/d {ex.labels(p, 'tahun')[-1]}  "
              f"+{len(tambah)} nilai baru, {len(ubah)} direvisi  "
              f"(BPS: {str(p.get('last_update', ''))[:10]})  -- {label}", flush=True)
        if tambah or ubah:
            ada_baru.append(f"{domain}/{var}")

    if bermasalah:
        print(f"\nTidak bisa dicek: {', '.join(bermasalah)}")
    if ada_baru:
        print(f"\nADA DATA BARU di {len(ada_baru)} tabel. Langkah berikutnya: README.id.md, "
              "bagian 'Kalau BPS merilis data baru'.")
        sys.exit(10)
    if bermasalah:
        sys.exit(1)
    print("\nTidak ada yang baru.")


if __name__ == "__main__":
    main()
