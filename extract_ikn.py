#!/usr/bin/env python3
"""
Extractor + validator BPS Web API untuk dashboard dampak IKN.

Arsitektur dua lapis:
  LAYER A (perbandingan antar-wilayah): tarik dari domain PROVINSI 6400,
     tabel "Menurut Kabupaten/Kota" -> satu call = semua wilayah sekaligus.
  LAYER B (kedalaman sektoral per wilayah): tarik dari domain tiap
     kabupaten/kota -> komposisi sektor yang tak tersedia di tabel provinsi.

CATATAN PENTING soal parameter `th` (diverifikasi langsung ke API, 2026-07):
  - `th` WAJIB. Tanpa `th`, API menolak:
        "'th' parameter is required and must be an integer, separated by
         colon (:) for range or semicolon (;) for multiple values."
  - Nilainya adalah th_id (115=2015 ... 125=2025), BUKAN angka tahun.
  - Maksimum 2 tahun per request:
        "The maximum allowed number of years for the 'th' parameter is 2."
  - Daftar th_id yang valid ditanyakan ke endpoint list/model/th, dan
    endpoint itu PAGINATED -- halaman berikutnya wajib ikut diambil.
  Karena itu satu tabel = beberapa request (batch 2 tahun), dan tiap batch
  disimpan APA ADANYA sebagai file raw terpisah. Jangan pernah menyimpan
  hasil merge sebagai "raw" -- merge membuang array `var`, `turtahun`,
  `labelvervar` yang justru dibutuhkan tahap TRANSFORM untuk decode key.

Bentuk respons `data` yang sah (12 key):
    status, data-availability, last_update, subject, var, turvar,
    labelvervar, vervar, tahun, turtahun, datacontent, related
Key `datacontent` = vervar_id + var_id + turvar_id + tahun_id + turtahun_id,
mis. "640111101240" = 6401|111|0|124|0. Decode dengan lookup dari array label
(panjang tiap ID variabel -- jangan slice dengan lebar tetap).

Pakai:
    set BPS_API_KEY=token_anda            # PowerShell: $env:BPS_API_KEY="..."
    python extract_ikn.py                 # Layer A + Layer B (tahunan)
    python extract_ikn.py --quarterly     # tambah tabel triwulanan per kab/kota
    python extract_ikn.py --refresh       # abaikan cache, tarik ulang semuanya

Output:
    - data/raw/{domain}_{var}/th{a}_{b}.json   (respons mentah tiap batch tahun)
    - coverage_report.csv                      (ringkasan cakupan tiap tabel)

Data bersumber dari API Badan Pusat Statistik (BPS).
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from datetime import date
from pathlib import Path

import requests

BASE = "https://webapi.bps.go.id/v1/api"
PROVINCE_DOMAIN = "6400"

# Domain kabupaten/kota (Layer B) + label untuk referensi transform.
# Empat pertama adalah wilayah fokus, sisanya kelompok pembanding.
KAB_DOMAINS: dict[str, str] = {
    "6471": "Balikpapan",
    "6472": "Samarinda",
    "6409": "Penajam Paser Utara",
    "6403": "Kutai Kartanegara",
    "6401": "Paser",
    "6402": "Kutai Barat",
    "6404": "Kutai Timur",
    "6405": "Berau",
    "6411": "Mahakam Ulu",
    "6474": "Bontang",
}

# LAYER A -- domain provinsi 6400, semua "menurut kabupaten/kota" (satu call = semua wilayah)
COMPARISON_VARS: dict[str, str] = {
    "93":  "PDRB ADHK menurut kab/kota (Miliar Rp)",
    "95":  "Laju pertumbuhan PDRB ADHK menurut kab/kota (persen)",
    "158": "Kontribusi PDRB kab/kota terhadap provinsi (persen)",
    "526": "PDRB per kapita ADHK menurut kab/kota (Juta Rp)",
    "59":  "TPT menurut kab/kota (persen)",
    # var 171 (seri SP2010) ada di katalog tapi sudah tidak punya data sama sekali.
    # Penggantinya var 943, seri proyeksi SP2020 -- hanya 2020-2035, jadi tidak ada
    # baseline pra-2020 untuk indikator ini. Catat itu saat transform.
    "943": "Proyeksi penduduk SP2020 menurut kab/kota (Ribu Jiwa; 2020+)",
    "111": "Persentase penduduk miskin P0 menurut kab/kota (persen)",
    "84":  "Jumlah penduduk miskin menurut kab/kota (Ribu Jiwa)",
    "110": "Garis kemiskinan menurut kab/kota (Rp/kapita/bulan)",
}

# LAYER A opsional -- triwulanan per kab/kota (4x titik data). Aktif via --quarterly.
COMPARISON_VARS_QUARTERLY: dict[str, str] = {
    "1018": "PDRB ADHK triwulanan menurut kab/kota (Miliar Rp)",
    "1022": "Laju pertumbuhan y-on-y PDRB triwulanan menurut kab/kota (persen)",
}

# LAYER B -- domain tiap kabupaten/kota, komposisi sektor (lapangan usaha).
#
# var_id di BPS bersifat PER-DOMAIN: angka yang sama berarti tabel berbeda di
# domain berbeda. Memakai var_id Balikpapan (616/45/46) di domain lain memberi
# tabel yang salah tanpa error -- 6472/45 keluar kecamatan, 6409/45 keluar
# pengeluaran, 6403 kosong total. Tiap baris di bawah sudah diverifikasi lewat
# `labelvervar` pada respons nyata; ketiganya "Lapangan Usaha" dengan 18 baris (17 lapangan usaha + total PDRB).
SECTORAL_VARS_BY_DOMAIN: dict[str, dict[str, str]] = {
    "6471": {  # Balikpapan
        "616": "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "45":  "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
        "46":  "Laju pertumbuhan PDRB ADHK menurut lapangan usaha (persen)",
    },
    "6472": {  # Samarinda
        "70":  "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "175": "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
        "68":  "Laju pertumbuhan PDRB ADHK menurut lapangan usaha (persen)",
    },
    "6409": {  # Penajam Paser Utara
        "37":  "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "33":  "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
        "35":  "Laju pertumbuhan PDRB ADHK menurut lapangan usaha (persen)",
    },
    "6403": {  # Kutai Kartanegara
        "42":  "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "49":  "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
        "56":  "Laju pertumbuhan PDRB ADHK menurut lapangan usaha (persen)",
    },
    # Kelompok pembanding: cukup nilai dan distribusi, lajunya tidak dipakai.
    "6401": {  # Paser
        "47":  "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "39":  "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
    },
    "6402": {  # Kutai Barat
        "40":  "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "31":  "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
    },
    "6404": {  # Kutai Timur
        "221": "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "41":  "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
    },
    "6405": {  # Berau
        "106": "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "109": "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
    },
    "6411": {  # Mahakam Ulu
        "36":  "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "32":  "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
    },
    "6474": {  # Bontang
        "114": "PDRB ADHK menurut lapangan usaha (Miliar Rp)",
        "115": "Distribusi PDRB ADHB menurut lapangan usaha (persen)",
    },
}

TIMEOUT = 30
SLEEP_BETWEEN = 2.0   # jeda antar-request. Sistem API baru (Des 2026) membalas
                      # HTTP 429 pada jeda 1,2 dtk; 2 dtk + coba ulang di api_get.
MAKS_COBA_429 = 6     # percobaan ulang saat kena 429, jeda berlipat dua tiap kali
TH_ID_MIN = 115       # 2015 -- batas bawah yang relevan untuk baseline pra-IKN
# Batas atas = tahun berjalan: menolak tahun proyeksi ke depan (var 943 s/d 2035)
# tanpa harus diubah tangan tiap tahun. th_id = tahun - 1900.
TH_ID_MAX = date.today().year - 1900
TH_PER_REQUEST = 2    # batas keras dari API, jangan dinaikkan
RAW_DIR = Path("data/raw")

SESSION = requests.Session()
SESSION.headers.update({
    # WAF BPS memblokir User-Agent curl telanjang. Default requests lolos,
    # tapi UA eksplisit membuat perilaku ini tidak bergantung versi library.
    "User-Agent": "iknproject-etl/1.0 (portfolio research; +https://webapi.bps.go.id)",
    "Accept": "application/json",
})


def die(msg: str) -> None:
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def samarkan(teks: str, key: str) -> str:
    """Ganti key dengan <KEY> di teks apa pun yang akan dicetak."""
    return teks.replace(key, "<KEY>") if key else teks


def api_get(path: str, key: str) -> dict:
    """GET satu endpoint BPS, kembalikan JSON.

    PENTING: key adalah bagian dari URL, dan pesan galat bawaan requests
    menyertakan URL lengkap. Karena itu setiap galat ditangkap di sini dan
    dicetak ulang dengan key disamarkan -- jangan biarkan exception requests
    lolos apa adanya ke traceback.
    """
    url = f"{BASE}/{path}/key/{key}"
    jeda = SLEEP_BETWEEN * 2
    for coba in range(1, MAKS_COBA_429 + 1):
        try:
            resp = SESSION.get(url, timeout=TIMEOUT)
        except requests.RequestException as e:
            die(f"Koneksi gagal ke {BASE}/{path}: {samarkan(str(e), key)}")
        if resp.status_code != 429:
            break
        tunggu = float(resp.headers.get("Retry-After") or jeda)
        print(f"    429 terlalu banyak permintaan -- tunggu {tunggu:.0f} dtk "
              f"(percobaan {coba}/{MAKS_COBA_429})", file=sys.stderr)
        time.sleep(tunggu)
        jeda *= 2
    if resp.status_code == 401:
        die("HTTP 401 - API key tidak valid. Cek token di profil webapi.bps.go.id.")
    if resp.status_code >= 400:
        die(f"HTTP {resp.status_code} untuk {BASE}/{path} "
            f"(setelah {coba} percobaan). Coba lagi dengan --refresh --lanjut 12.")
    try:
        return resp.json()
    except ValueError:
        head = resp.text.lstrip()[:80].replace("\n", " ")
        die(f"Respons bukan JSON (kemungkinan diblokir WAF): {head!r}")
        raise  # unreachable, demi type-checker


def discover_th_ids(domain: str, var: str, key: str) -> list[int]:
    """Tanya BPS th_id apa saja yang tersedia. Endpoint ini paginated."""
    th_ids: list[int] = []
    page = 1
    while True:
        payload = api_get(
            f"list/model/th/lang/ind/domain/{domain}/var/{var}/page/{page}", key
        )
        time.sleep(SLEEP_BETWEEN)
        if payload.get("status") != "OK":
            break
        data = payload.get("data")
        if not (isinstance(data, list) and len(data) >= 2):
            break
        meta, items = data[0], data[1]
        if isinstance(items, list):
            th_ids += [
                int(it["th_id"]) for it in items
                if isinstance(it, dict) and "th_id" in it
            ]
        total_pages = int(meta.get("pages", 1)) if isinstance(meta, dict) else 1
        if page >= total_pages:
            break
        page += 1
    return sorted({t for t in th_ids if TH_ID_MIN <= t <= TH_ID_MAX})


def batches(th_ids: list[int]) -> list[list[int]]:
    """Pecah th_id jadi batch <= TH_PER_REQUEST (batas keras API)."""
    return [th_ids[i:i + TH_PER_REQUEST] for i in range(0, len(th_ids), TH_PER_REQUEST)]


def is_valid_payload(payload: dict) -> bool:
    """Cache hanya sah kalau respons sukses DAN berisi angka."""
    if payload.get("status") == "Error":
        return False
    dc = payload.get("datacontent")
    return isinstance(dc, dict) and len(dc) > 0


def fetch_table(domain: str, var: str, key: str, refresh: bool,
                lanjut_jam: float = 0) -> tuple[list[dict], int]:
    """Ambil seluruh batch tahun untuk satu tabel. Simpan tiap batch apa adanya.

    Return (daftar payload valid, jumlah request yang benar-benar dikirim).
    """
    table_dir = RAW_DIR / f"{domain}_{var}"
    table_dir.mkdir(parents=True, exist_ok=True)

    th_ids = discover_th_ids(domain, var, key)
    n_requests = 1  # discovery
    if not th_ids:
        return [], n_requests

    payloads: list[dict] = []
    for batch in batches(th_ids):
        th_param = ":".join(str(t) for t in batch)
        raw_path = table_dir / f"th{batch[0]}_{batch[-1]}.json"

        payload: dict | None = None
        # --refresh --lanjut N: berkas yang baru ditulis (dalam N jam) dianggap
        # sudah segar, jadi penarikan yang terputus bisa diteruskan.
        baru_ditulis = (
            lanjut_jam > 0 and raw_path.exists()
            and time.time() - raw_path.stat().st_mtime < lanjut_jam * 3600
        )
        if raw_path.exists() and (not refresh or baru_ditulis):
            try:
                cached = json.loads(raw_path.read_text(encoding="utf-8"))
                if is_valid_payload(cached):
                    payload = cached
            except (json.JSONDecodeError, OSError):
                payload = None

        if payload is None:
            payload = api_get(
                f"list/model/data/lang/ind/domain/{domain}/var/{var}/th/{th_param}", key
            )
            n_requests += 1
            time.sleep(SLEEP_BETWEEN)
            # Simpan APA ADANYA -- termasuk respons error, biar jejaknya terlihat.
            raw_path.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )

        if is_valid_payload(payload):
            payloads.append(payload)

    return payloads, n_requests


def labels(payload: dict, field: str) -> list[str]:
    arr = payload.get(field, [])
    if not isinstance(arr, list):
        return []
    return [str(x.get("label", "")) for x in arr if isinstance(x, dict)]


def summarize(payloads: list[dict]) -> dict:
    """Ringkas cakupan satu tabel dari seluruh batch-nya (hanya untuk laporan)."""
    if not payloads:
        return {
            "availability": "not-available", "n_values": 0, "n_years": 0,
            "year_range": "-", "n_vervar": 0, "vervar_sample": "",
            "n_turvar": 0, "n_turtahun": 0, "labelvervar": "", "last_update": "",
        }

    all_values: dict[str, object] = {}
    years: list[str] = []
    for p in payloads:
        dc = p.get("datacontent")
        if isinstance(dc, dict):
            all_values.update(dc)
        for y in labels(p, "tahun"):
            if y not in years:
                years.append(y)
    years.sort()

    last = payloads[-1]
    vervar = labels(last, "vervar")
    vervar_sample = "; ".join(vervar[:6]) + (" ..." if len(vervar) > 6 else "")

    return {
        "availability": last.get("data-availability", "unknown"),
        "n_values": len(all_values),
        "n_years": len(years),
        "year_range": f"{years[0]}..{years[-1]}" if years else "-",
        "n_vervar": len(vervar),
        "vervar_sample": vervar_sample,
        "n_turvar": len(labels(last, "turvar")),
        "n_turtahun": len(labels(last, "turtahun")),
        "labelvervar": str(last.get("labelvervar", "")),
        "last_update": str(last.get("last_update", "")),
    }


def process(domain: str, var: str, label: str, key: str,
            rows: list[dict], refresh: bool, lanjut_jam: float = 0) -> int:
    payloads, n_requests = fetch_table(domain, var, key, refresh, lanjut_jam)
    s = summarize(payloads)

    ok = s["availability"] == "available" and s["n_values"] > 0
    print(
        f"  {'OK ' if ok else '!! '}dom={domain} var={var:>5}  "
        f"{s['n_values']:>5} nilai | {s['n_years']:>2} thn ({s['year_range']}) | "
        f"{s['n_vervar']:>2} {s['labelvervar'] or 'vervar'}  -- {label}"
    )
    rows.append({
        "layer": "A" if domain == PROVINCE_DOMAIN else "B",
        "domain": domain,
        "domain_label": KAB_DOMAINS.get(domain, "Provinsi Kaltim"),
        "var_id": var,
        "deskripsi": label,
        "availability": s["availability"],
        "n_values": s["n_values"],
        "n_years": s["n_years"],
        "year_range": s["year_range"],
        "n_vervar": s["n_vervar"],
        "labelvervar": s["labelvervar"],
        "vervar_sample": s["vervar_sample"],
        "n_turvar": s["n_turvar"],
        "n_turtahun": s["n_turtahun"],
        "n_batch": len(payloads),
        "last_update": s["last_update"],
    })
    return n_requests


def save_report(rows: list[dict], out_path: Path) -> None:
    fields = [
        "layer", "domain", "domain_label", "var_id", "deskripsi",
        "availability", "n_values", "n_years", "year_range",
        "n_vervar", "labelvervar", "vervar_sample",
        "n_turvar", "n_turtahun", "n_batch", "last_update",
    ]
    with out_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    print(f"\n- Laporan coverage disimpan: {out_path}")


def main() -> None:
    ap = argparse.ArgumentParser(description="Extractor + validator BPS Web API (dashboard IKN)")
    ap.add_argument("--quarterly", action="store_true",
                    help="Ikut tarik tabel PDRB triwulanan per kab/kota (Layer A opsional)")
    ap.add_argument("--refresh", action="store_true",
                    help="Abaikan cache raw, tarik ulang semua batch dari API")
    ap.add_argument("--lanjut", type=float, default=0, metavar="JAM",
                    help="Dengan --refresh: pakai ulang berkas raw yang ditulis dalam "
                         "JAM jam terakhir (melanjutkan penarikan yang terputus)")
    args = ap.parse_args()

    key = os.environ.get("BPS_API_KEY")
    if not key:
        die('BPS_API_KEY belum di-set. PowerShell: $env:BPS_API_KEY="token_anda"')

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    rows: list[dict] = []
    total_requests = 0

    print("\n=== LAYER A: perbandingan antar-wilayah (domain provinsi 6400) ===")
    layer_a = dict(COMPARISON_VARS)
    if args.quarterly:
        layer_a.update(COMPARISON_VARS_QUARTERLY)
    for var, label in layer_a.items():
        total_requests += process(PROVINCE_DOMAIN, var, label, key, rows, args.refresh, args.lanjut)

    print("\n=== LAYER B: komposisi sektor per wilayah (domain kabupaten/kota) ===")
    for domain, name in KAB_DOMAINS.items():
        print(f"- {name} ({domain})")
        for var, label in SECTORAL_VARS_BY_DOMAIN[domain].items():
            total_requests += process(domain, var, label, key, rows, args.refresh, args.lanjut)

    save_report(rows, Path("coverage_report.csv"))
    print(f"- Request dikirim ke BPS: {total_requests}")

    empties = [r for r in rows if r["availability"] != "available" or r["n_values"] == 0]
    if empties:
        print("\nPERHATIAN - kombinasi berikut kosong/tidak tersedia.")
        print("Ini BUKAN soal parameter tahun: var_id itu memang tak ada di domain tsb.")
        print("Solusinya cari var_id pengganti lewat katalog domain ybs, jangan utak-atik th.")
        for r in empties:
            print(f"   dom={r['domain']} var={r['var_id']}  ({r['deskripsi']})")
    else:
        print("\nSemua tabel terisi. Lanjut ke tahap transform (decode datacontent).")


if __name__ == "__main__":
    main()
