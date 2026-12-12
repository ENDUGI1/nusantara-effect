# Dashboard Dampak Ekonomi IKN — Wilayah Penyangga Kalimantan Timur

Analitik dampak IKN terhadap Balikpapan, Samarinda, Penajam Paser Utara, dan
Kutai Kartanegara. Non-komersial, portofolio. Sumber: BPS Web API.

> Layanan ini menggunakan API Badan Pusat Statistik (BPS)

## Status pipeline

| tahap | status | keluaran |
|---|---|---|
| EXTRACT | selesai | `data/raw/` — 23 tabel, 128 respons mentah verbatim |
| TRANSFORM | selesai | `data/staging/facts_long.csv` — 3.770 baris, 0 reject |
| CURATED | selesai | `data/curated/*.csv` — 3 irisan siap pakai |
| ANALISIS | selesai | `data/curated/analisis_*.csv` — DiD deskriptif |
| SITUS | selesai | `site/` — Astro statis, 4 halaman |

## Temuan utama

Difference-in-differences deskriptif, pra 2015–2021 vs pasca 2022–2025, kontrol =
6 kab/kota Kaltim non-penyangga (bukan agregat provinsi, karena provinsi memuat
wilayah penyangga itu sendiri).

| indikator | PPU (inti) | selisih vs kontrol |
|---|---|---|
| Laju pertumbuhan PDRB | 0,28% → 20,27% | **+17,5 pp** |
| Pangsa sektor Konstruksi | 11,3% → 42,2% (puncak 52,5% di 2024) | — |
| TPT | 5,31% → 2,62% | −1,5 pp |
| Penduduk miskin P0 | 7,51% → 6,67% | −0,6 pp |

Dua koreksi penting yang muncul saat verifikasi, dan keduanya membalik bacaan naif:

- **Pangsa turun ≠ sektor menyusut.** Pangsa pertambangan PPU jatuh 28,7% → 15,6%,
  tapi nilai riilnya naik 12%. Dengan harga konstan, tidak ada satu sektor pun yang
  menyusut 2021–2025 — konstruksi tumbuh 651% dan mendilusi sisanya. Konstruksi
  menambah 5.758 miliar; seluruh sektor lain digabung 1.140 miliar.
- **Lonjakannya sudah berakhir, ekonominya tidak.** Per triwulan, pertumbuhan PPU
  jatuh dari 24,0% (2025 Q1) ke 0,2% (2025 Q4) setelah memuncak 45,8% (2024 Q2).
  Levelnya mendatar sepanjang 2025, bukan runtuh, lalu tumbuh lagi: 3,3–4,1% di
  awal 2026 dan 7,4% pada 2026 Q3, ke nilai triwulanan tertinggi (3.610 miliar).
  Itu jauh di bawah lonjakan 20–45%, tapi di atas laju PPU sebelum IKN (maks. 2,6%
  setahun pada 2017–2019). Baru satu triwulan; belum bisa disebut tren.
  Balikpapan justru mempercepat saat PPU melambat, jadi perlambatan 2025 khas PPU.

Ceritanya: lonjakan PPU nyata dan besar, tapi hampir seluruhnya konstruksi.
Perbaikan kesejahteraan jauh lebih kecil daripada lonjakan output — itu justru
temuan yang layak diangkat, bukan disembunyikan.

**Empat peringatan yang wajib ikut tampil di dashboard:**

1. Kelompok kontrol didominasi batu bara; boom harga 2021–22 mengangkat kontrol,
   jadi DiD di sini cenderung **meremehkan** dampak IKN.
2. Penyebut per kapita **sirkular** — proyeksi penduduk PPU 178 → 523 ribu jiwa
   (2020→2026) sudah memuat asumsi migrasi IKN milik BPS. Jendela per kapita
   dipotong di 2024, dan tetap indikatif saja.
3. Tidak ada uji tren paralel maupun inferensi statistik. Ini selisih deskriptif
   terstruktur, bukan klaim kausal.
4. Komposisi sektor hanya tersedia untuk 4 wilayah fokus — tanpa pembanding.

## Struktur

```
extract_ikn.py      raw dari BPS Web API  -> data/raw/{domain}_{var}/th{a}_{b}.json
transform_ikn.py    raw -> staging -> curated (decode datacontent jadi tidy long)
analyze_ikn.py      curated -> DiD deskriptif (perlakuan vs kontrol, pra vs pasca)
discover_vars.py    cari & VERIFIKASI var_id per domain (dipakai saat tabel kosong)
coverage_report.csv laporan cakupan tiap tabel — cek ini dulu kalau ada yang aneh

data/raw/           respons mentah, apa adanya (jangan diedit tangan)
data/staging/       facts_long.csv + rejects.csv
data/curated/       perbandingan_wilayah.csv, triwulanan.csv, komposisi_sektor.csv
data/catalog/       katalog variabel per domain (referensi)
site/               situs Astro (baca CSV saat build)
video/              video naratif 1 menit 57 detik (Remotion + narasi ElevenLabs),
                    dibangun dari data yang sama; lihat video/README.md
```

`docs/` (ToU BPS bertanda tangan) dan `.agents/` sengaja tidak masuk repo —
dokumen pribadi dan tooling lokal.

## Situs

```bash
npm install --prefix site
npm run dev --prefix site        # http://localhost:4321
```

**Astro + Tailwind v4 + Observable Plot**, deploy ke Vercel (`vercel.json` sudah
diatur: root repo, build ke `site/dist`).

Keputusan teknis yang menentukan:

- **Chart dirender jadi SVG saat build** lewat jsdom, bukan di browser. Grafik
  naratif tidak pernah berubah setelah build, jadi tidak ada alasan mengirim
  Plot + d3 ke pengunjung. `/sektor`, `/momentum`, dan `/data` karena itu tidak memuat JS
  sama sekali.
- **CSV dibaca saat build** dari `data/curated/`. Browser tidak pernah
  menghubungi BPS; token tidak pernah menyentuh frontend.
- **Warna sebagai makna**: satu aksen dikunci hanya untuk PPU (wilayah
  perlakuan), abu untuk kelompok kontrol. Chart terbaca tanpa legenda.
- **Tiap chart punya padanan tabel** yang disembunyikan visual tapi terbaca
  screen reader — SVG sendirian tidak aksesibel.
- Font sengaja bukan Inter/Roboto/system-ui.
- **OG image dibuat dari data** (`scripts/og-image.mjs`, SVG → PNG via sharp),
  jadi kartu pratinjau tidak pernah basi terhadap angkanya.
- **Cerita gulir (scrollytelling)** di halaman utama: enam langkah, dari peta
  Kaltim yang polos sampai batang rupiah konstruksi vs sektor lain. Grafiknya
  tetap dirender sekali saat build; yang berubah antar-langkah hanya warna dan
  visibilitas, diatur CSS (`styles/cerita.css`) lewat atribut `data-langkah`.
  Skripnya (`scripts/gulir.ts`) cuma menandai langkah mana yang sedang dibaca.
  Tanpa JavaScript, ketiga grafik tampil lengkap dalam status akhirnya.

Bobot yang dikirim ke pengunjung (gzip):

| halaman | HTML | JS |
|---|---|---|
| `/sektor`, `/momentum`, `/data` | 5–7 KB | **0** |
| `/` | 67 KB | ~1 KB skrip gulir tersisip + 5 KB island uji kontrol, dimuat saat ter-scroll |

Font 95 KB (4 berkas subset latin). JavaScript hanya ada di halaman utama, dan
keduanya melayani pembaca, bukan hiasan: skrip gulir mengungkap temuan langkah
demi langkah, dan penukar kelompok kontrol membiarkan pembaca mengeluarkan
wilayah pembanding mana pun lalu melihat selisihnya dihitung ulang.

## Menjalankan

```bash
# PowerShell: $env:BPS_API_KEY="token_anda"
export BPS_API_KEY="token_anda"
python extract_ikn.py --quarterly     # ~80 request, beberapa menit (normal)
python transform_ikn.py
python analyze_ikn.py
```

`data/raw/` berfungsi sebagai cache — transform bisa dijalankan berulang tanpa
menyentuh API. Pakai `--refresh` kalau memang mau tarik ulang.

## Yang wajib dibaca sebelum menyentuh extractor

`CATATAN_API_BPS.md`. Ringkasnya, dua jebakan yang sudah pernah
memakan waktu berhari-hari:

1. **`th` itu wajib**, isinya th_id (115=2015), maksimum **2 tahun per request**.
   Karena itu satu tabel butuh ~6 request. Itu ongkos normal, bukan bug.
2. **var_id bersifat per-domain.** Angka yang sama = tabel berbeda di domain
   berbeda, dan API mengembalikan tabel yang salah **tanpa error**. Selalu
   verifikasi lewat `labelvervar`, jangan percaya judul katalog.

## Catatan data

- Cakupan tahunan 2015–2025 (PDRB 2026 setahun penuh belum terbit).
- Triwulanan sampai 2026 Q3 (var 1018 sejak 2022, var 1022 sejak 2023); ditarik Desember 2026.
- **Penduduk hanya 2020–2026.** Var 171 seri SP2010 sudah mati; penggantinya
  var 943 (proyeksi SP2020) tidak punya baseline pra-2020. Indikator apa pun
  yang dinormalkan per kapita mewarisi keterbatasan ini.
- Nilai apa adanya dari BPS — tidak ada imputasi. Sel kosong memang kosong
  (mis. TPT beberapa wilayah/tahun).
