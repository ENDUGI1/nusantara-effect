# Efek Nusantara

*[Read in English](README.md)*

Analitik dampak IKN terhadap Balikpapan, Samarinda, Penajam Paser Utara, dan
Kutai Kartanegara. Non-komersial, portofolio. Sumber: BPS Web API.

> Layanan ini menggunakan API Badan Pusat Statistik (BPS)

**Situs:** https://nusantara-effect.vercel.app · **In English:** https://nusantara-effect.vercel.app/en

## Status pipeline

| tahap | status | keluaran |
|---|---|---|
| EXTRACT | selesai | `data/raw/` — 35 tabel, 201 respons mentah verbatim |
| TRANSFORM | selesai | `data/staging/facts_long.csv` — 6.197 baris, 0 reject |
| CURATED | selesai | `data/curated/*.csv` — 3 irisan siap pakai |
| ANALISIS | selesai | `data/curated/analisis_*.csv` — DiD deskriptif |
| SITUS | selesai | `site/` — Astro statis, 6 halaman × 2 bahasa |

## Temuan utama

Difference-in-differences deskriptif, pra 2015–2021 vs pasca 2022–2025, kontrol =
6 kab/kota Kaltim non-penyangga (bukan agregat provinsi, karena provinsi memuat
wilayah penyangga itu sendiri).

| indikator | PPU (inti) | selisih vs kontrol |
|---|---|---|
| Laju pertumbuhan PDRB | 0,28% → 20,27% | **+17,5 pp** |
| Pangsa sektor Konstruksi | 11,3% → 42,2% (puncak 52,5% di 2024) | **+29,9 pp** |
| TPT | 5,31% → 2,62% | −1,5 pp |
| Penduduk miskin P0 | 7,51% → 6,67% | −0,6 pp |

Dua koreksi penting yang muncul saat verifikasi, dan keduanya membalik bacaan naif:

- **Pangsa turun ≠ sektor menyusut.** Pangsa pertambangan PPU jatuh 28,7% → 15,6%,
  tapi nilai riilnya naik 12%. Dengan harga konstan, tidak ada satu sektor besar pun yang
  menyusut 2021–2025 — konstruksi tumbuh 651% dan mendilusi sisanya. Konstruksi
  menambah 5.758 miliar; seluruh sektor lain digabung 1.140 miliar.
- **Bukan ledakan konstruksi se-provinsi.** Nilai riil konstruksi 2021–2025 naik 651%
  di PPU, 34–78% di enam pembanding (45% digabung). Penyangga tidak lebih baik:
  Samarinda +39%, Kutai Kartanegara +41%, Balikpapan −5%.
- **Lonjakannya sudah berakhir, ekonominya tidak.** Per triwulan, pertumbuhan PPU
  jatuh dari 24,0% (2025 Q1) ke 0,2% (2025 Q4) setelah memuncak 45,8% (2024 Q2).
  Levelnya mendatar sepanjang 2025, bukan runtuh, lalu tumbuh lagi: 3,3–4,1% di
  awal 2026 dan 7,4% pada 2026 Q3, ke nilai triwulanan tertinggi (3.610 miliar).
  Itu jauh di bawah lonjakan 20–45%, tapi di atas laju PPU sebelum IKN (maks. 2,6%
  setahun pada 2017–2019). Baru satu triwulan; belum bisa disebut tren.
  Balikpapan justru mempercepat saat PPU melambat, dan enam pembanding tetap tumbuh
  rata-rata 2,8–4,7%; Paser, Berau, dan Kutai Timur sempat negatif, masing-masing satu
  triwulan. Jadi perlambatan 2025 bukan gejala seluruh provinsi.

Ceritanya: lonjakan PPU nyata dan besar, tapi hampir seluruhnya konstruksi.
Perbaikan kesejahteraan jauh lebih kecil daripada lonjakan output — itu justru
temuan yang layak diangkat, bukan disembunyikan.

**Empat peringatan yang wajib ikut tampil di dashboard:**

1. Kelompok kontrol didominasi batu bara; boom harga 2021–22 mengangkat kontrol,
   jadi DiD di sini cenderung **meremehkan** dampak IKN.
2. Penyebut per kapita **sirkular** — proyeksi penduduk PPU 178 → 523 ribu jiwa
   (2020→2026) sudah memuat asumsi migrasi IKN milik BPS. Jendela per kapita
   dipotong di 2024, dan tetap indikatif saja.
3. Bukan bukti kausal. Uji ketahanan ada (`uji_ikn.py`, halaman `/uji`), tapi
   dengan 7 wilayah nilai p terkecil yang mungkin 1/7 = 0,14. Jangan pernah
   menulis "signifikan".
4. Porsi sektor memakai harga berlaku, jadi ikut naik-turun dengan harga batu bara.
   Perbandingan konstruksi antardaerah selalu disertai nilai riilnya.

## Uji ketahanan (`uji_ikn.py`)

| Uji | Hasil |
|---|---|
| Tren sebelum IKN | laju PPU rata-rata 1,3 poin **di bawah** pembanding; tidak ada tren naik |
| Tanggal mulai palsu (2018/2019/2020) | −1,3 / −1,4 / −1,3 poin, dibanding +17,5 pada tanggal asli |
| Kontrol sintetis | meleset maks. 1,6% selama 2015–2021; pada 2025 PPU **73%** di atas kembarannya |
| Buang satu pembanding | selisih 2025 tetap 67–81% |
| Wilayah palsu | selisih terbesar kedua hanya 16%. Rasio RMSPE: PPU peringkat 1 dari 7, tapi **2 dari 10** kalau penyangga ikut (Samarinda di atasnya) |

Hasil terakhir sengaja ditampilkan di situs. Bobot sintetis dihitung eksak
(seluruh 63 himpunan bagian donor), tanpa SciPy.

## Struktur

```
extract_ikn.py      raw dari BPS Web API  -> data/raw/{domain}_{var}/th{a}_{b}.json
transform_ikn.py    raw -> staging -> curated (decode datacontent jadi tidy long)
analyze_ikn.py      curated -> DiD deskriptif (perlakuan vs kontrol, pra vs pasca)
uji_ikn.py          uji ketahanan: kontrol sintetis, tanggal palsu, wilayah palsu
periksa_ikn.py      pemeriksaan otomatis data, analisis, dan narasi video (juga di CI)
discover_vars.py    cari & VERIFIKASI var_id per domain (dipakai saat tabel kosong)
coverage_report.csv laporan cakupan tiap tabel — cek ini dulu kalau ada yang aneh

data/raw/           respons mentah, apa adanya (jangan diedit tangan)
data/staging/       facts_long.csv + rejects.csv
data/curated/       perbandingan_wilayah.csv, triwulanan.csv, komposisi_sektor.csv
data/catalog/       katalog variabel per domain (referensi)
site/               situs Astro (baca CSV saat build)
video/              video naratif ±2 menit, versi Indonesia dan Inggris (Remotion + narasi ElevenLabs),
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
  Plot + d3 ke pengunjung. `/sektor`, `/momentum`, `/uji`, dan `/data` karena itu
  tidak memuat JS sama sekali.
- **`/jelajah` satu-satunya halaman yang sepenuhnya interaktif**: grafiknya SVG yang
  digambar komponen Preact kecil, tanpa Plot/d3. Pilihan pembaca disimpan di alamat
  halaman supaya bisa dibagikan.
- **CSV dibaca saat build** dari `data/curated/`. Browser tidak pernah
  menghubungi BPS; token tidak pernah menyentuh frontend.
- **Warna sebagai makna**: satu aksen dikunci hanya untuk PPU (wilayah
  perlakuan), abu untuk kelompok kontrol. Chart terbaca tanpa legenda.
- **Tiap chart punya padanan tabel** yang disembunyikan visual tapi terbaca
  screen reader — SVG sendirian tidak aksesibel.
- Font sengaja bukan Inter/Roboto/system-ui.
- **OG image dibuat dari data** (`scripts/og-image.mjs`, SVG → PNG via sharp),
  jadi kartu pratinjau tidak pernah basi terhadap angkanya.
- **Garis peta disederhanakan saat build** (`src/lib/plot.ts`, toleransi 0,3 px).
  Tanpa itu garis pantai saja memakan dua pertiga berat halaman utama.
- **Dua bahasa dari satu sumber.** Isi halaman ada di `src/halaman/*.astro` dengan
  teks Indonesia dan Inggris berdampingan; `src/pages/` dan `src/pages/en/` hanya
  rute tipis. Bahasa dibaca dari alamat (`src/lib/bahasa.ts`), dan semua hitungan
  dipakai bersama, jadi angka kedua versi tidak bisa berbeda. Mengubah satu kalimat
  berarti mengubah pasangannya juga.
- **Citra satelit yang bisa digeser** di beranda (`components/Satelit.astro`): kawasan
  inti IKN pada 2021 dan 2026. Tiap gambar adalah nilai tengah 22–24 citra Sentinel-2,
  dibuat `citra_ikn.py`. Penggesernya `<input type="range">`, jadi bisa dipakai lewat
  keyboard. Warna situs diambil dari citra ini juga.
- **Cerita gulir (scrollytelling)** di halaman utama: enam langkah, dari peta
  Kaltim yang polos sampai batang rupiah konstruksi vs sektor lain. Grafiknya
  tetap dirender sekali saat build; yang berubah antar-langkah hanya warna dan
  visibilitas, diatur CSS (`styles/cerita.css`) lewat atribut `data-langkah`.
  Skripnya (`scripts/gulir.ts`) cuma menandai langkah mana yang sedang dibaca.
  Tanpa JavaScript, ketiga grafik tampil lengkap dalam status akhirnya.

Bobot yang dikirim ke pengunjung (gzip):

| halaman | HTML | JS |
|---|---|---|
| `/sektor`, `/momentum`, `/uji`, `/data` | 7–11 KB | **0** |
| `/jelajah` | 13 KB (termasuk seluruh datanya) | 14 KB |
| `/` | 40 KB | ~1 KB skrip gulir tersisip + 5 KB island uji kontrol, dimuat saat ter-scroll |

Font 26 KB (satu berkas variabel, Plus Jakarta Sans subset latin). Foto
pembuka 450 KB di layar 1920 piksel; citra satelit 720 KB, baru dimuat saat didekati.
Tiap gambar dikirim sesuai piksel layarnya dan tidak pernah dibesarkan. JavaScript hanya ada di halaman utama dan
`/jelajah`, dan semuanya melayani pembaca, bukan hiasan: skrip gulir mengungkap temuan langkah
demi langkah, dan penukar kelompok kontrol membiarkan pembaca mengeluarkan
wilayah pembanding mana pun lalu melihat selisihnya dihitung ulang, dan
penjelajah membiarkan pembaca memilih wilayah dan indikatornya sendiri.

## Menjalankan

```bash
# PowerShell: $env:BPS_API_KEY="token_anda"
export BPS_API_KEY="token_anda"
python extract_ikn.py --quarterly     # ~80 request, beberapa menit (normal)
python transform_ikn.py
python analyze_ikn.py
python uji_ikn.py
python video/siapkan.py
python periksa_ikn.py                 # harus "SEMUA LOLOS" sebelum terbit
```

`data/raw/` berfungsi sebagai cache — transform bisa dijalankan berulang tanpa
menyentuh API. Pakai `--refresh` kalau memang mau tarik ulang.

## Kalau BPS merilis data baru

`python cek_pembaruan.py` membandingkan 35 tabel di BPS dengan yang tersimpan,
tanpa mengubah apa pun. Kalau ada yang baru:

1. `python extract_ikn.py --quarterly --refresh`, lalu jalankan ulang urutan di atas.
2. `periksa_ikn.py` akan menunjuk hal yang tidak bisa diputuskan mesin: narasi video
   yang angkanya sudah usang, dan jendela "sesudah 2022" yang perlu diperpanjang saat
   PDRB setahun yang baru terbit (`POST` di `analyze_ikn.py` dan sebutan tahunnya di situs).
3. Baca ulang teks halaman. Angkanya ikut data, tapi kalimatnya ditulis untuk keadaan
   per akhir 2026.
4. `npm run build --prefix site`, lalu `npm run periksa --prefix site`.

GitHub Actions bisa mengeceknya tiap Senin (`.github/workflows/data-baru.yml`). Fitur
ini mati sampai secret `BPS_API_KEY` diisi di pengaturan repo. Kalau ada data baru,
pekerjaannya sengaja dibuat gagal supaya GitHub mengirim pemberitahuan.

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
