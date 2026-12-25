# Video naratif — Efek Nusantara

Video ±1 menit 57 detik yang merangkum temuan situs, dibangun dengan
[Remotion](https://www.remotion.dev) dari **data yang sama** dengan situs.
Ada dua versi, Indonesia dan Inggris (±1 menit 56 detik), dari komposisi yang
sama. Narasinya dibuat dengan suara sintetis ElevenLabs.

## Prinsip

- **Naskah tidak diketik tangan.** `siapkan.py` menghitung setiap angka yang
  diucapkan narator langsung dari `data/curated/`, dengan logika yang sama
  dengan situs. Angka di video tidak bisa berbeda dengan angka di situs.
- **Animasi dipicu kata, bukan detik.** ElevenLabs mengembalikan stempel waktu
  per kata (`src/narasi.json`). Fungsi `saatKata()` di `src/tema.ts` membuat
  angka muncul tepat saat narator menyebutnya. Kalau suara dibuat ulang dengan
  tempo berbeda, animasi ikut bergeser sendiri.
- **Dua bahasa, satu animasi.** `--props=./en.json` memilih narasi, jadwal
  adegan, tulisan (`tr("…", "…")` di `src/adegan/semua.tsx`), dan format angka
  Inggris. Naskah Inggris juga dihitung `siapkan.py`; `periksa_ikn.py` gagal
  kalau rekaman salah satu bahasa tidak lagi cocok dengan data.
- **Teks terjemahan kata demi kata** di setiap adegan, karena video di media
  sosial kebanyakan diputar tanpa suara. Situs memakai versi WebVTT-nya
  (`buat_vtt.py`) untuk pemutar video.

## Struktur

```
siapkan.py        data + naskah narasi -> src/data.json
buat_vtt.py       teks terjemahan WebVTT untuk pemutar video di situs
src/tema.ts       warna, huruf, jadwal adegan dari durasi narasi, saatKata()
src/Adegan.tsx    pembungkus adegan: transisi, suara, teks terjemahan
src/adegan/       tujuh adegan + kartu penutup
src/narasi.json   durasi + stempel waktu kata per segmen (dari ElevenLabs)
src/narasi-en.json  sama, untuk versi Inggris
src/kaltim.json   batas wilayah (salinan site/src/data/kaltim.geojson)
public/narasi/    tujuh berkas MP3 narasi; versi Inggris di public/narasi/en/
public/foto/      citra satelit pembuka, 2021 dan 2026 (salinan dari assets/)
```

## Membuat ulang

```bash
npm install
npm run studio                      # pratinjau di browser
npm run render                      # -> out/efek-nusantara.mp4
npm run render:en                   # -> out/efek-nusantara-en.mp4
python buat_vtt.py out/efek-nusantara.vtt
```

## Setelah data BPS baru masuk

1. Jalankan pipeline situs (`extract_ikn.py`, `transform_ikn.py`, `analyze_ikn.py`).
2. `python siapkan.py` — periksa naskah yang dicetak. Kalau angkanya berubah,
   kalimatnya mungkin perlu disesuaikan (mis. "lonjakan itu sudah berhenti"
   belum tentu tetap benar).
3. Buat ulang suara untuk segmen yang angkanya berubah saja (biaya ElevenLabs
   ±1 kredit per karakter; seluruh naskah ±1.100 kredit), unduh MP3-nya ke
   `public/narasi/<id>.mp3`, dan perbarui stempel waktu kata segmen itu di
   `src/narasi.json`. Lakukan untuk kedua bahasa.
4. Render ulang.

Suara: "Vivan" (Indonesia) dan "Emily" (Inggris), ElevenLabs, model eleven_v4. Narasi diumumkan sebagai suara
sintetis di kartu penutup.

Lisensi Remotion: gratis untuk perorangan dan perusahaan kecil; lihat
[remotion.dev/license](https://www.remotion.dev/license).
