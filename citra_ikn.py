"""Komposit satelit kawasan inti IKN, sebelum (2021) dan sesudah (2026) dibangun.

Satu citra satelit di Kalimantan hampir selalu tertutup awan. Skrip ini mengambil
puluhan citra Sentinel-2 L2A dalam satu tahun, membuang piksel awan dan bayangannya
(kelas SCL dari ESA), lalu mengambil nilai tengah tiap piksel. Tidak ada bagian yang
digambar tangan. Titik yang hampir selalu berawan memakai persentil ke-12 dari
seluruh pengamatannya, karena awan selalu lebih terang daripada tanah di bawahnya.

Sumber: Microsoft Planetary Computer (terbuka, tanpa kunci).
Lisensi data: Copernicus Sentinel, bebas dipakai dengan menyebut sumber.

    pip install numpy pillow
    python citra_ikn.py            # -> assets/satelit-2021.webp, assets/satelit-2026.webp
"""

import io
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

API = "https://planetarycomputer.microsoft.com/api"
KOTAK = (116.619, -1.0155, 116.781, -0.9245)  # barat, selatan, timur, utara
# 18 km dibagi 1800: satu piksel gambar = satu piksel satelit (10 m). Lebih besar dari
# ini hanya membesarkan, tidak menambah rincian.
UKURAN = (1800, 1012)
MAKS_CITRA = 24
AWAN = [0, 1, 3, 8, 9, 10]  # tanpa data, rusak, bayangan awan, awan, awan, sirus
KELUARAN = Path(__file__).parent / "assets"


def ambil(url, badan=None):
    kepala = {"User-Agent": "nusantara-effect/1.0"}
    if badan:
        kepala["Content-Type"] = "application/json"
    for coba in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, badan, kepala), timeout=60) as r:
                return r.read()
        except OSError:
            if coba == 3:
                raise
            time.sleep(3 * (coba + 1))


def daftar(tahun):
    """Citra paling cerah tahun itu, satu per tanggal per petak."""
    badan = {
        "collections": ["sentinel-2-l2a"],
        "intersects": {"type": "Point", "coordinates": [116.705, -0.970]},
        "datetime": f"{tahun}-01-01/{tahun}-12-31",
        "query": {"eo:cloud_cover": {"lt": 35}},
        "limit": 100,
    }
    hasil = {}
    for f in json.loads(ambil(f"{API}/stac/v1/search", json.dumps(badan).encode()))["features"]:
        bagian = f["id"].split("_")
        hasil.setdefault((bagian[2][:8], bagian[-2]), (f["properties"]["eo:cloud_cover"], f["id"]))
    return [i for _, i in sorted(hasil.values())[:MAKS_CITRA]]


def potongan(id_citra):
    kotak, (l, t) = ",".join(map(str, KOTAK)), UKURAN
    dasar = f"{API}/data/v1/item/bbox/{kotak}/{l}x{t}.png?collection=sentinel-2-l2a&item={id_citra}"
    warna = ambil(f"{dasar}&assets=visual&asset_bidx=visual%7C1,2,3&resampling=cubic")
    kelas = ambil(f"{dasar}&assets=SCL&asset_bidx=SCL%7C1&rescale=0,255&resampling=nearest")
    warna = np.asarray(Image.open(io.BytesIO(warna)).convert("RGB")).astype("float32")
    kelas = np.asarray(Image.open(io.BytesIO(kelas)).convert("L"))
    awan = Image.fromarray((np.isin(kelas, AWAN) * 255).astype("uint8"))
    awan = np.asarray(awan.filter(ImageFilter.MaxFilter(15))) > 0
    kosong = (kelas == 0) | (warna.max(2) < 14)
    mentah = warna.copy()
    mentah[kosong] = np.nan
    warna[awan | kosong] = np.nan
    return warna, mentah


def komposit(tahun):
    with ThreadPoolExecutor(5) as ex:
        semua = list(ex.map(potongan, daftar(tahun)))
    bersih = np.stack([s[0] for s in semua])
    mentah = np.stack([s[1] for s in semua])
    n = (~np.isnan(bersih[..., 0])).sum(0)
    hasil = np.zeros(bersih.shape[1:], "float32")
    for y in range(0, hasil.shape[0], 100):  # per pita, supaya hemat memori
        hasil[y : y + 100] = np.nanmedian(bersih[:, y : y + 100], axis=0)
    # titik dengan kurang dari 3 pengamatan cerah
    tipis = np.asarray(Image.fromarray(((n < 3) * 255).astype("uint8")).filter(ImageFilter.MaxFilter(21)))
    ty, tx = np.nonzero(tipis)
    cadangan = hasil.copy()
    cadangan[ty, tx] = np.nanpercentile(mentah[:, ty, tx], 12, axis=0)
    bobot = np.where(n < 3, 255, 0).astype("uint8")
    bobot = Image.fromarray(bobot).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))
    bobot = np.asarray(bobot).astype("float32")[..., None] / 255
    hasil = np.where(np.isnan(hasil), cadangan, hasil) * (1 - bobot) + cadangan * bobot
    if np.isnan(hasil).any():
        print(f"  {int(np.isnan(hasil[..., 0]).sum())} piksel tanpa data sama sekali")
    gambar = Image.fromarray(np.nan_to_num(hasil).clip(0, 255).astype("uint8"))
    gambar.save(KELUARAN / f"satelit-{tahun}.webp", quality=92, method=5)
    print(f"{tahun}: {len(semua)} citra, median {int(np.median(n))} pengamatan cerah per piksel")


if __name__ == "__main__":
    np.seterr(all="ignore")
    import warnings

    warnings.simplefilter("ignore", RuntimeWarning)
    for th in sys.argv[1:] or ["2021", "2026"]:
        komposit(th)
