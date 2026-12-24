/**
 * Salin file hasil pipeline ke public/unduh/ supaya bisa diunduh pembaca.
 *
 * Dijalankan otomatis oleh npm lewat `predev` / `prebuild`. Yang disalin hanya
 * data olahan -- tidak ada file yang memuat token, dan data/raw/ sengaja tidak
 * ikut karena ukurannya besar dan sudah ada di repo.
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve, basename } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT = resolve(import.meta.dirname, "../public/unduh");

const files = [
  "coverage_report.csv",
  "data/staging/facts_long.csv",
  "data/curated/perbandingan_wilayah.csv",
  "data/curated/triwulanan.csv",
  "data/curated/komposisi_sektor.csv",
  "data/curated/analisis_did_pertumbuhan.csv",
  "data/curated/analisis_kesejahteraan.csv",
  "data/curated/analisis_sektor_konstruksi.csv",
  "data/curated/uji_pratren.csv",
  "data/curated/uji_plasebo_waktu.csv",
  "data/curated/uji_sintetis.csv",
  "data/curated/uji_bobot.csv",
  "data/curated/uji_plasebo_wilayah.csv",
  "data/curated/uji_plasebo_jalur.csv",
];

mkdirSync(OUT, { recursive: true });
for (const f of files) {
  copyFileSync(resolve(ROOT, f), resolve(OUT, basename(f)));
}
console.log(`[copy-data] ${files.length} berkas disalin ke public/unduh/`);
