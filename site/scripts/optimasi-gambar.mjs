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
  {
    sumber: "ikn1.webp",
    nama: "ikn-sumbu-kebangsaan",
    lebar: [800, 1400, 2000],
  },
  {
    sumber: "ikn2.jpeg",
    nama: "ikn-istana-garuda",
    lebar: [800, 1400],
  },
  { sumber: "satelit-2021.webp", nama: "satelit-2021", lebar: [900, 1760], mutu: 66 },
  { sumber: "satelit-2026.webp", nama: "satelit-2026", lebar: [900, 1760], mutu: 66 },
  { sumber: "nelayan-mentawir.jpg", nama: "nelayan-mentawir", lebar: [800, 1920] },
  { sumber: "mahakam-ulu.jpg", nama: "mahakam-ulu", lebar: [800, 1920] },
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
    await sharp(asal)
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: b.mutu ?? (b.transparan ? 90 : 76), alphaQuality: 100 })
      .toFile(tujuan);
    dibuat++;
  }
}
console.log(`[gambar] ${dibuat} berkas dibuat di public/gambar/`);
