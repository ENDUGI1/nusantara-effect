#!/usr/bin/env python3
"""
Transform: data/raw/ (respons mentah BPS) -> tabel tidy long.

Membaca seluruh batch raw hasil extract_ikn.py, men-decode key `datacontent`,
lalu menulis satu baris per (wilayah, sektor, indikator, periode, nilai).

Cara decode key -- INI BAGIAN YANG GAMPANG SALAH:
  key = vervar_id + var_id + turvar_id + tahun_id + turtahun_id, digabung
  tanpa pemisah, mis. "640111101240" = 6401|111|0|124|0.
  Panjang tiap ID BERVARIASI (var bisa 2-4 digit, turtahun 1-2 digit), jadi
  slice dengan lebar tetap PASTI salah. Yang benar: bangun lookup dari array
  label di respons (`vervar`, `var`, `turvar`, `tahun`, `turtahun`) lalu cocokkan
  prefix. Kalau satu key menghasilkan lebih dari satu pembacaan yang mungkin,
  baris itu TIDAK ditebak -- dibuang ke data/staging/rejects.csv untuk diperiksa.

Bentuk output berbeda per layer:
  LAYER A (domain 6400): vervar = WILAYAH  -> kolom sektor kosong
  LAYER B (domain kab/kota): vervar = SEKTOR -> wilayah diambil dari domain

Pakai:
    python transform_ikn.py

Output:
    data/staging/facts_long.csv   semua baris terdecode (11 kolom)
    data/staging/rejects.csv      key yang ambigu/tak terbaca (harusnya kosong)
    data/curated/*.csv            irisan siap pakai untuk dashboard

Data bersumber dari API Badan Pusat Statistik (BPS).
"""

from __future__ import annotations

import csv
import json
import re
from collections import defaultdict
from pathlib import Path

from extract_ikn import (
    COMPARISON_VARS,
    COMPARISON_VARS_QUARTERLY,
    KAB_DOMAINS,
    PROVINCE_DOMAIN,
    SECTORAL_VARS_BY_DOMAIN,
)

RAW_DIR = Path("data/raw")
STAGING_DIR = Path("data/staging")
CURATED_DIR = Path("data/curated")

# Wilayah fokus dampak IKN. 6499 = agregat Provinsi Kaltim (pembanding).
FOCUS_IDS = {"6471", "6472", "6409", "6403"}
PROVINCE_AGG_ID = "6499"

FIELDS = [
    "layer", "domain", "wilayah_id", "wilayah", "sektor_id", "sektor",
    "var_id", "indikator", "satuan", "tahun", "periode", "nilai", "fokus",
]


def lookup(payload: dict, field: str) -> dict[str, str]:
    """{id: label} dari satu array dimensi. ID dinormalkan jadi string."""
    arr = payload.get(field, [])
    if not isinstance(arr, list):
        return {}
    return {str(x["val"]): str(x.get("label", "")) for x in arr if isinstance(x, dict) and "val" in x}


def decode_key(key: str, dims: list[dict[str, str]]) -> list[str] | None:
    """Pecah key jadi 5 ID via pencocokan prefix. None kalau nol/ambigu.

    dims urut: vervar, var, turvar, tahun, turtahun.
    """
    results: list[list[str]] = []

    def walk(rest: str, depth: int, acc: list[str]) -> None:
        if len(results) > 1:
            return  # sudah ambigu, tak perlu lanjut
        if depth == len(dims):
            if not rest:
                results.append(acc.copy())
            return
        for ident in dims[depth]:
            if rest.startswith(ident):
                acc.append(ident)
                walk(rest[len(ident):], depth + 1, acc)
                acc.pop()

    walk(key, 0, [])
    return results[0] if len(results) == 1 else None


def is_salinan(key: str, nilai, datacontent: dict, dims: list[dict[str, str]]) -> bool:
    """Benar kalau key ini hanya salinan dobel dari key lain yang sah.

    Sejak Desember 2026 BPS mengirim tabel 6472/175 dua kali dalam satu respons:
    sekali dengan turvar 0, sekali dengan turvar 135 yang tidak ada di daftar
    dimensinya. Salinan hanya diakui kalau nilainya sama dengan aslinya, atau
    beda paling banyak satu angka terakhir (0,01): enam nilai memang dibulatkan
    berbeda, dan versi turvar 0 yang berjumlah tepat 100%.

    Berau (6405/106, 2019-2024) punya kasus serupa: salinannya memakai satuan
    juta rupiah, jadi nilainya tepat 1000 kali aslinya. Itu juga diakui.
    """
    vervar, var, turvar, tahun, turtahun = dims
    for v in vervar:
        for t in tahun:
            for tt in turtahun:
                for x in var:
                    if (key.startswith(v + x) and key.endswith(t + tt)
                            and len(key) > len(v + x + t + tt)
                            and any(abs(float(datacontent.get(v + x + tv + t + tt, "nan")) - float(nilai) / k) < 0.011
                                    for tv in turvar for k in (1, 1000))):
                        return True
    return False


SALINAN = "salinan dobel dari BPS (beda <= 0,01, atau satuan juta)"


def normalize_sektor(label: str) -> str:
    """Samakan penulisan sektor antar daerah.

    Berau menulis "(F) Konstruksi" dan "Total PDRB"; daerah lain "F. Konstruksi"
    dan "PRODUK DOMESTIK REGIONAL BRUTO".
    """
    label = re.sub(r"^\(([A-Z](?:,[A-Z])*)\)\s*", r"\1. ", label.strip())
    return "PRODUK DOMESTIK REGIONAL BRUTO" if label == "Total PDRB" else label


def normalize_periode(label: str) -> str:
    """Samakan penamaan periode antar tabel tahunan dan triwulanan."""
    label = (label or "").strip()
    return "Tahunan" if label in ("", "Tahun", "Tahunan") else label


def indicator_label(var_id: str, domain: str) -> str:
    """Label indikator dari konfigurasi extract (bukan judul panjang BPS)."""
    if domain == PROVINCE_DOMAIN:
        return {**COMPARISON_VARS, **COMPARISON_VARS_QUARTERLY}.get(var_id, "")
    return SECTORAL_VARS_BY_DOMAIN.get(domain, {}).get(var_id, "")


def transform_table(table_dir: Path, rows: list[dict], rejects: list[dict]) -> None:
    domain, var_id = table_dir.name.split("_", 1)
    layer = "A" if domain == PROVINCE_DOMAIN else "B"

    for raw_file in sorted(table_dir.glob("th*.json")):
        payload = json.loads(raw_file.read_text(encoding="utf-8"))
        datacontent = payload.get("datacontent")
        if payload.get("status") != "OK" or not isinstance(datacontent, dict):
            continue

        vervar = lookup(payload, "vervar")
        var_l = lookup(payload, "var")
        turvar = lookup(payload, "turvar")
        tahun = lookup(payload, "tahun")
        turtahun = lookup(payload, "turtahun")
        dims = [vervar, var_l, turvar, tahun, turtahun]

        satuan = ""
        if isinstance(payload.get("var"), list) and payload["var"]:
            satuan = str(payload["var"][0].get("unit", ""))

        for key, nilai in datacontent.items():
            parts = decode_key(str(key), dims)
            if parts is None:
                rejects.append({
                    "file": raw_file.as_posix(), "key": key, "nilai": nilai,
                    "alasan": SALINAN if is_salinan(str(key), nilai, datacontent, dims)
                    else "tidak cocok atau ambigu",
                })
                continue
            vervar_id, _v, _tv, tahun_id, turtahun_id = parts

            if layer == "A":
                wilayah_id, wilayah = vervar_id, vervar[vervar_id]
                sektor_id, sektor = "", ""
            else:
                wilayah_id, wilayah = domain, KAB_DOMAINS.get(domain, domain)
                sektor_id, sektor = vervar_id, normalize_sektor(vervar[vervar_id])

            rows.append({
                "layer": layer,
                "domain": domain,
                "wilayah_id": wilayah_id,
                "wilayah": wilayah,
                "sektor_id": sektor_id,
                "sektor": sektor,
                "var_id": var_id,
                "indikator": indicator_label(var_id, domain),
                "satuan": satuan,
                "tahun": tahun[tahun_id],
                # BPS memakai "Tahun" pada tabel tahunan tapi "Tahunan" pada
                # agregat tabel triwulanan. Samakan jadi "Tahunan".
                "periode": normalize_periode(turtahun.get(turtahun_id, "")),
                "nilai": nilai,
                "fokus": "ya" if wilayah_id in FOCUS_IDS else "tidak",
            })


def write_csv(path: Path, rows: list[dict], fields: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    print(f"  {path}  ({len(rows)} baris)")


def main() -> None:
    tables = sorted(p for p in RAW_DIR.iterdir() if p.is_dir())
    if not tables:
        raise SystemExit("data/raw/ kosong -- jalankan extract_ikn.py dulu.")

    rows: list[dict] = []
    rejects: list[dict] = []
    for table_dir in tables:
        transform_table(table_dir, rows, rejects)

    # dedup: batch tahun bisa tumpang tindih kalau daftar th berubah di tengah jalan
    seen: dict[tuple, dict] = {}
    for r in rows:
        seen[(r["domain"], r["var_id"], r["wilayah_id"], r["sektor_id"],
              r["tahun"], r["periode"])] = r
    rows = sorted(seen.values(), key=lambda r: (
        r["layer"], r["domain"], r["var_id"], r["wilayah_id"], r["sektor_id"],
        r["tahun"], r["periode"]))

    print(f"\n=== STAGING ({len(tables)} tabel raw) ===")
    write_csv(STAGING_DIR / "facts_long.csv", rows, FIELDS)
    write_csv(STAGING_DIR / "rejects.csv", rejects, ["file", "key", "nilai", "alasan"])

    print("\n=== CURATED ===")
    # 1. Perbandingan antar-wilayah, tahunan, hanya wilayah fokus + agregat provinsi
    banding = [r for r in rows if r["layer"] == "A" and r["periode"] == "Tahunan"
               and (r["fokus"] == "ya" or r["wilayah_id"] == PROVINCE_AGG_ID)]
    write_csv(CURATED_DIR / "perbandingan_wilayah.csv", banding, FIELDS)

    # 2. Deret triwulanan (sinyal paling cepat menangkap dampak IKN), SEMUA
    #    10 kab/kota. Dulu disaring ke wilayah fokus saja, dan situs keliru
    #    menulis bahwa pembanding triwulanan "tidak tersedia".
    triwulan = [r for r in rows if r["layer"] == "A" and r["periode"].startswith("Triwulan")]
    write_csv(CURATED_DIR / "triwulanan.csv", triwulan, FIELDS)

    # 3. Komposisi sektor per wilayah fokus
    sektor = [r for r in rows if r["layer"] == "B"]
    write_csv(CURATED_DIR / "komposisi_sektor.csv", sektor, FIELDS)

    print("\n=== RINGKASAN ===")
    if rejects:
        salinan = sum(r["alasan"] == SALINAN for r in rejects)
        print(f"{salinan} salinan dobel dari BPS dibuang (aman).")
        if len(rejects) > salinan:
            print(f"!! {len(rejects) - salinan} key gagal di-decode -- periksa data/staging/rejects.csv")
    else:
        print("Semua key ter-decode tanpa ambiguitas.")

    per_ind: dict[str, set] = defaultdict(set)
    for r in rows:
        per_ind[f"{r['domain']}/{r['var_id']} {r['indikator'][:52]}"].add(r["tahun"])
    for name, years in sorted(per_ind.items()):
        ys = sorted(years)
        print(f"  {name:<62} {len(ys):>2} thn  {ys[0]}..{ys[-1]}")


if __name__ == "__main__":
    main()
