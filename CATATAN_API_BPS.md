# Catatan Teknis — BPS Web API

Catatan perilaku BPS Web API yang tidak terdokumentasi. Baca ini sebelum menyentuh
`extract_ikn.py` — dua aturan di bawah pernah memakan waktu berhari-hari.

## Tujuan project
Dashboard analitik dampak ekonomi IKN terhadap wilayah penyangga Kalimantan Timur
(Balikpapan, Samarinda, Penajam Paser Utara, Kutai Kartanegara). Non-komersial, portofolio.
Sumber data: BPS Web API. Arsitektur: build-time ETL (raw -> staging -> curated),
static-first (Astro + Cloudflare Pages). Token API TIDAK boleh masuk ke frontend/repo publik.

## Tahap saat ini
EXTRACT **SELESAI** (2026-07-23). 23/23 tabel terisi, `coverage_report.csv` hijau.
Berikutnya: TRANSFORM.

## Aturan `th` — SUDAH DIVERIFIKASI LANGSUNG KE API, JANGAN DIRAGUKAN LAGI
Brief versi lama menduga `th` tidak diperlukan. **Dugaan itu SALAH** dan sempat
memacetkan project. Fakta dari respons API:

1. `th` **WAJIB**. Tanpa `th`:
   `"'th' parameter is required and must be an integer, separated by colon (:)
     for range or semicolon (;) for multiple values."`
2. Isinya **th_id**, bukan angka tahun. 115=2015 … 125=2025 … 135=2035.
   Inilah sebab tebakan `2010:2025` / `2015-2025` dulu gagal: formatnya, bukan `th`-nya.
3. **Maksimum 2 tahun per request** — batas keras:
   `"The maximum allowed number of years for the 'th' parameter is 2."`
   Jadi satu tabel = ~6 request. Durasi beberapa menit itu ongkos normal API ini,
   BUKAN gejala bug. Jangan "optimasi" dengan membuang `th`.
4. Daftar th_id ditanyakan ke `list/model/th/...`, dan endpoint itu **paginated**
   (10 per halaman). Ambil page 1 saja = kehilangan tahun paling lama.
5. `data-availability: list-not-available` BUKAN soal parameter — var_id itu memang
   tak ada di domain tsb. Ganti var_id, jangan utak-atik tahun.
6. WAF BPS memblokir User-Agent `curl` telanjang (balasannya HTML "Perimeter WAF
   Block", bukan JSON). `python-requests` lolos. Kalau pakai curl, set `-A`.

## var_id BPS bersifat PER-DOMAIN — jebakan paling berbahaya
Angka var yang sama berarti tabel berbeda di domain berbeda, dan API mengembalikan
tabel yang salah **tanpa error**. Contoh nyata: var 45 = lapangan usaha di 6471,
tapi kecamatan di 6472 dan pengeluaran di 6409. Jangan pernah memilih var_id dari
judul katalog saja — verifikasi lewat `labelvervar` pada respons nyata:

    python discover_vars.py 6403 --cari "lapangan usaha"
    python discover_vars.py 6403 --probe 42 49 56

## Bentuk respons `data` yang sah (12 key)
    status, data-availability, last_update, subject, var, turvar,
    labelvervar, vervar, tahun, turtahun, datacontent, related
Simpan APA ADANYA. Jangan menyimpan hasil merge sebagai "raw" — merge membuang
`var`, `turtahun`, `labelvervar`, dan tanpa `turtahun` data triwulanan mustahil
di-decode. (Kesalahan ini pernah terjadi dan menyamarkan akar masalahnya.)

## Struktur datacontent (untuk tahap TRANSFORM berikutnya)
`datacontent` adalah objek dengan KEY GABUNGAN hasil concat:
`vervar_id + var_id + turvar_id + tahun_id + turtahun_id`, value = angka.
Contoh: `{"7315310990": 308669}`. Decode dengan MEMBANGUN LOOKUP dari array label
(`vervar`, `var`, `turvar`, `tahun`, `turtahun`), JANGAN slice string dgn lebar tetap
(ID panjangnya variabel). Output akhir: tabel tidy long — satu baris per
(wilayah, indikator, periode, nilai).

## var_id yang sudah dikunci & TERVERIFIKASI (semua mengembalikan data)
LAYER A (domain provinsi 6400, tabel "Menurut Kabupaten/Kota", satu call = semua wilayah):
- 93  PDRB ADHK menurut kab/kota (Miliar Rp)          — 2015..2024
- 95  Laju pertumbuhan PDRB ADHK menurut kab/kota (%)  — 2015..2025
- 158 Kontribusi PDRB kab/kota terhadap provinsi (%)   — 2015..2025
- 526 PDRB per kapita ADHK menurut kab/kota (Juta Rp)  — 2015..2025
- 59  TPT menurut kab/kota (%)                         — 2015..2025
- 943 Proyeksi penduduk SP2020 kab/kota (Ribu Jiwa)    — **2020..2026 saja**
      (var 171 di brief lama sudah MATI — ada di katalog, nol data. 943 penggantinya,
       tapi tidak punya baseline pra-2020: perlakukan khusus saat analisis.)
- 111 Persentase penduduk miskin P0 menurut kab/kota (%) — 2015..2025
- 84  Jumlah penduduk miskin menurut kab/kota (Ribu Jiwa) — 2015..2025
- 110 Garis kemiskinan menurut kab/kota (Rp/kapita/bulan) — 2015..2025
LAYER A opsional (triwulanan per kab/kota): 1018 (2022..2026), 1022 (2023..2026)

LAYER B (komposisi sektor, 17 lapangan usaha + 1 baris total PDRB, 2015..2025).
var_id BERBEDA TIAP DOMAIN — jangan disamakan:

| wilayah              | domain | PDRB ADHK | Distribusi ADHB | Laju ADHK |
|----------------------|--------|-----------|-----------------|-----------|
| Balikpapan           | 6471   | 616       | 45              | 46        |
| Samarinda            | 6472   | 70        | 175             | 68        |
| Penajam Paser Utara  | 6409   | 37        | 33              | 35        |
| Kutai Kartanegara    | 6403   | 42        | 49              | 56        |
| Paser                | 6401   | 47        | 39              | —         |
| Kutai Barat          | 6402   | 40        | 31              | —         |
| Kutai Timur          | 6404   | 221       | 41              | —         |
| Berau                | 6405   | 106       | 109             | —         |
| Mahakam Ulu          | 6411   | 36        | 32              | —         |
| Bontang              | 6474   | 114       | 115             | —         |

Enam yang terakhir adalah kelompok pembanding (ditambahkan Desember 2026). Berau
berbeda sendiri: sektornya ditulis "(F) Konstruksi", totalnya "Total PDRB", dan untuk
2019-2024 nilainya dikirim dua kali, yang kedua dalam juta rupiah dengan turvar yang
tidak terdaftar. `transform_ikn.py` menyeragamkan namanya dan membuang salinannya.

Kode domain: Provinsi Kaltim 6400 | Balikpapan 6471 | Samarinda 6472 |
Penajam Paser Utara 6409 | Kutai Kartanegara 6403.

## Aturan kerja
- Token dibaca dari env `BPS_API_KEY`. Jangan pernah hardcode / commit token.
- Simpan respons mentah apa adanya ke `data/raw/` (reproducible). Transform baca dari raw.
- Jeda 2 detik antar request (lihat "Perubahan sistem" di bawah). `th` wajib, maks. 2 tahun per request.
- Wajib tampilkan atribusi "Layanan ini menggunakan API Badan Pusat Statistik (BPS)" di dashboard (ToU BPS).
- Kalau ada tabel kosong: cek `data-availability`. Jika `list-not-available`, ganti var_id — jangan utak-atik tahun.

## Definition of done tahap ini
`coverage_report.csv` terisi: tiap tabel menunjukkan jumlah nilai > 0, rentang tahun mencapai
2023-2025, dan jumlah vervar (wilayah/sektor) masuk akal. Setelah itu lanjut ke tahap TRANSFORM.

## Perubahan sistem (Desember 2026)

- **Pendaftaran pindah ke SSO PST** (`sso-pst.bps.go.id`), dibuka dari tombol
  "Login / Signup" di webapi.bps.go.id. Akun WebAPI lama tidak otomatis ikut:
  "Lupa password" untuk email lama tidak mengirim apa-apa. Yang berhasil: masuk
  dengan Google, lalu membuat aplikasi baru (maks. 3 aplikasi per akun).
  Status layanan: `sso-pst.bps.go.id/status`; bantuan: pst@bps.go.id.
- **Key baru 64 karakter heksa** (dulu 32). Audit kebocoran harus memakai
  `[0-9a-f]{32,}`, bukan `\b[0-9a-f]{32}\b`.
- **Batas laju lebih ketat.** Jeda 1,2 detik memicu HTTP 429 setelah beberapa
  permintaan. Sekarang jeda 2 detik, dan `api_get` mencoba ulang 429 dengan
  menunggu `Retry-After` (BPS mengirim 60 detik).
- **Key ada di URL**, jadi pesan galat bawaan `requests` mencetaknya. `api_get`
  menangkap semua galat dan menyamarkan key sebelum mencetak. Jangan biarkan
  exception `requests` lolos mentah ke traceback.
- Penarikan yang terputus bisa dilanjutkan: `--refresh --lanjut 12` memakai
  ulang berkas raw yang ditulis dalam 12 jam terakhir.
