/**
 * Optimasi gambar sumber -> public/gambar/.
 *
 * Berkas aslinya besar (ikn1.webp 1,7 MB) -- sepuluh kali lipat bobot seluruh
 * halaman. Di sini diubah ke beberapa lebar untuk srcset, dikompresi ke WebP,
 * lalu disimpan sebagai berkas turunan yang tidak ikut masuk repo.
 *
 * Dijalankan otomatis lewat `predev` / `prebuild`.
 *
 * Asal & hak setiap berkas dicatat di daftar di bawah, dan teks kreditnya
 * dipakai apa adanya oleh komponen <Gambar>. Jangan menambah berkas ke sini
 * tanpa mengisi kolom kredit.
 */
import { mkdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "../../assets");
const OUT = resolve(import.meta.dirname, "../public/gambar");

const BERKAS = [
  // Foto pembuka, selebar layar: varian 3840 untuk layar 4K dan retina.
  { sumber: "ikn1.webp", nama: "ikn-sumbu-kebangsaan", lebar: [960, 1440, 1920, 2560, 3840], mutu: 82 },
  { sumber: "istana-dibangun.jpg", nama: "istana-dibangun", lebar: [960, 1440, 2240], mutu: 82 },
  // Satu piksel citra = 10 m di tanah; tidak ada varian yang lebih besar dari aslinya.
  { sumber: "satelit-2021.webp", nama: "satelit-2021", lebar: [900, 1800], mutu: 84, tajam: true },
  { sumber: "satelit-2026.webp", nama: "satelit-2026", lebar: [900, 1800], mutu: 84, tajam: true },
  { sumber: "nelayan-mentawir.jpg", nama: "nelayan-mentawir", lebar: [960, 1920, 2880], mutu: 80 },
  { sumber: "mahakam-ulu.jpg", nama: "mahakam-ulu", lebar: [960, 1440, 2240], mutu: 80 },
  {
    sumber: "Logo_Nusantara.png",
    nama: "logo-nusantara",
    lebar: [240],
    transparan: true,
  },
  {
    sumber: "logobps.webp",
    nama: "logo-bps",
    lebar: [160],
    transparan: true,
  },
];

mkdirSync(OUT, { recursive: true });

let dibuat = 0;
for (const b of BERKAS) {
  const asal = resolve(ROOT, b.sumber);
  if (!existsSync(asal)) {
    console.warn(`[gambar] LEWAT: ${b.sumber} tidak ada`);
    continue;
  }
  for (const w of b.lebar) {
    const tujuan = resolve(OUT, `${b.nama}-${w}.webp`);
    const g = sharp(asal).resize({ width: w, withoutEnlargement: true });
    if (b.tajam) g.sharpen({ sigma: 0.7 });
    await g
      .webp({ quality: b.mutu ?? (b.transparan ? 90 : 76), alphaQuality: 100 })
      .toFile(tujuan);
    dibuat++;
  }
}
console.log(`[gambar] ${dibuat} berkas dibuat di public/gambar/`);
