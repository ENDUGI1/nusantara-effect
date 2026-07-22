#!/usr/bin/env python3
"""
Cari & verifikasi var_id BPS untuk satu domain.

Dipakai kalau ada tabel kosong di coverage_report.csv. Ingat: var_id BPS
bersifat PER-DOMAIN -- angka yang sama berarti tabel berbeda di domain berbeda,
dan API mengembalikan tabel yang salah TANPA error. Karena itu jangan pernah
memilih var_id dari judul katalog saja; selalu --probe dulu dan lihat
`labelvervar` pada respons nyata.

Pakai:
    python discover_vars.py 6403 --cari "lapangan usaha"
    python discover_vars.py 6403 --probe 42 49 56
    python discover_vars.py 6400 --cari "penduduk" --simpan

Data bersumber dari API Badan Pusat Statistik (BPS).
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import time
from pathlib import Path

from extract_ikn import SESSION, SLEEP_BETWEEN, api_get, die  # noqa: F401

CATALOG_DIR = Path("data/catalog")


def fetch_catalog(domain: str, key: str) -> list[dict]:
    """Tarik seluruh katalog variabel satu domain (endpoint ini paginated)."""
    out: list[dict] = []
    page = 1
    while True:
        payload = api_get(f"list/model/var/lang/ind/domain/{domain}/page/{page}", key)
        time.sleep(SLEEP_BETWEEN)
        if payload.get("data-availability") != "available":
            break
        data = payload.get("data", [])
        if not (isinstance(data, list) and len(data) >= 2):
            break
        meta, items = data[0], data[1]
        out += [v for v in items if isinstance(v, dict)]
        if page >= int(meta.get("pages", 1) or 1):
            break
        page += 1
    return out


def probe(domain: str, var: str, key: str) -> None:
    """Ambil 2 tahun terbaru lalu laporkan dimensi SEBENARNYA dari tabel itu."""
    th = api_get(f"list/model/th/lang/ind/domain/{domain}/var/{var}", key)
    time.sleep(SLEEP_BETWEEN)
    try:
        th_ids = sorted(int(t["th_id"]) for t in th["data"][1])
    except (KeyError, IndexError, TypeError):
        print(f"  {domain}/{var:>5}  -- tidak punya daftar tahun (var tidak dipakai di domain ini)")
        return

    sel = ":".join(str(t) for t in th_ids[-2:])
    p = api_get(f"list/model/data/lang/ind/domain/{domain}/var/{var}/th/{sel}", key)
    time.sleep(SLEEP_BETWEEN)
    if p.get("status") != "OK":
        print(f"  {domain}/{var:>5}  -- {p.get('message', 'gagal')[:60]}")
        return

    vervar = p.get("vervar", [])
    info = p.get("var", [{}])[0]
    print(f"  {domain}/{var:>5}  labelvervar={p.get('labelvervar', '')!r}  "
          f"n_vervar={len(vervar)}  n_turtahun={len(p.get('turtahun', []))}  "
          f"nilai={len(p.get('datacontent', {}))}")
    print(f"          judul : {info.get('label', '')[:95]}  [{info.get('unit', '')}]")
    print(f"          dimensi: {[v.get('label', '')[:24] for v in vervar[:4]]}")


def main() -> None:
    ap = argparse.ArgumentParser(description="Cari & verifikasi var_id BPS per domain")
    ap.add_argument("domain", help="kode domain, mis. 6400 / 6471 / 6403")
    ap.add_argument("--cari", metavar="REGEX", help="filter judul variabel (case-insensitive)")
    ap.add_argument("--probe", nargs="+", metavar="VAR",
                    help="verifikasi var_id ke API, lihat labelvervar sebenarnya")
    ap.add_argument("--simpan", action="store_true",
                    help=f"simpan katalog domain ke {CATALOG_DIR}/")
    args = ap.parse_args()

    key = os.environ.get("BPS_API_KEY")
    if not key:
        die('BPS_API_KEY belum di-set. PowerShell: $env:BPS_API_KEY="token_anda"')

    if args.probe:
        print(f"\n=== probe domain {args.domain} (dimensi nyata, bukan judul katalog) ===")
        for var in args.probe:
            probe(args.domain, var, key)
        return

    catalog = fetch_catalog(args.domain, key)
    print(f"\n=== domain {args.domain}: {len(catalog)} variabel ===")

    rows = catalog
    if args.cari:
        rx = re.compile(args.cari, re.I)
        rows = [v for v in catalog if rx.search(str(v.get("title", "")))]
        print(f"cocok dengan /{args.cari}/: {len(rows)}\n")
    for v in rows:
        print(f"  var {str(v.get('var_id')):>5} | {str(v.get('title'))[:88]} | {v.get('unit', '')}")

    if args.simpan:
        CATALOG_DIR.mkdir(parents=True, exist_ok=True)
        (CATALOG_DIR / f"varlist_{args.domain}.json").write_text(
            json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
        csv_path = CATALOG_DIR / f"var_candidates_{args.domain}.csv"
        with csv_path.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["var_id", "title", "subject", "unit"])
            w.writeheader()
            for v in catalog:
                w.writerow({
                    "var_id": v.get("var_id", ""),
                    "title": v.get("title", ""),
                    "subject": v.get("subj", v.get("sub_name", "")),
                    "unit": v.get("unit", ""),
                })
        print(f"\n- Katalog disimpan: {csv_path}")

    if not args.probe:
        print("\nCatatan: judul katalog TIDAK cukup untuk memilih var_id.")
        print(f"Verifikasi dulu:  python discover_vars.py {args.domain} --probe <var_id> ...")


if __name__ == "__main__":
    main()
