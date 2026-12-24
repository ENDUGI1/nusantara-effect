/**
 * Bangun gambar Open Graph (1200×630) dari data sungguhan, bukan gambar statis
 * yang harus diperbarui manual. Angkanya dibaca dari data/curated/ saat build,
 * jadi kartu yang muncul di WhatsApp/LinkedIn selalu ikut data terbaru.
 *
 * SVG dirender ke PNG dengan sharp -- sharp sudah ikut sebagai dependensi Astro,
 * jadi tidak menambah paket baru. Sebagian besar platform sosial tidak menerima
 * SVG untuk og:image, karena itu wajib PNG.
 */
import { readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT = resolve(import.meta.dirname, "../public");

function csv(p) {
  const [head, ...body] = readFileSync(resolve(ROOT, p), "utf-8").trim().split(/\r?\n/);
  const cols = head.split(",");
  return body.map((line) => {
    // pemisahan sederhana; kolom yang dipakai di sini tidak mengandung koma
    const cells = line.split(",");
    return Object.fromEntries(cols.map((c, i) => [c, cells[i]]));
  });
}

const did = csv("data/curated/analisis_did_pertumbuhan.csv").find(
  (r) => r.wilayah_id === "6409" && r.indikator.startsWith("Laju"),
);
const kon = csv("data/curated/analisis_sektor_konstruksi.csv").find(
  (r) => r.wilayah_id === "6409",
);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const pasca = Number(did.pasca_2022_2025);
const puncak = Number(kon.puncak_pangsa).toFixed(0);

const VERSI = [
  {
    berkas: "og.png",
    lokal: "id-ID",
    baris: ["Ekonominya meledak.", "Yang dibangun cuma", "bangunan."],
    laju: "pertumbuhan PDRB per tahun",
    porsi: "ekonominya adalah konstruksi",
    sumber: "Sumber: BPS",
  },
  {
    berkas: "og-en.png",
    lokal: "en-US",
    baris: ["The economy boomed.", "All it built was", "buildings."],
    laju: "economic growth per year",
    porsi: "of the economy is construction",
    sumber: "Source: BPS",
  },
];

const gambar = (v) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#17140f"/>
  <rect x="0" y="0" width="1200" height="8" fill="#c0431a"/>
  <text x="80" y="118" font-family="IBM Plex Mono, monospace" font-size="21"
        letter-spacing="3" fill="#c0431a">PENAJAM PASER UTARA · 2015–2025</text>
  ${v.baris.map((b, i) => `<text x="80" y="${248 + i * 100}" font-family="Georgia, serif" font-size="86" font-weight="600" fill="#f2ece0">${esc(b)}</text>`).join("\n  ")}
  <line x1="80" y1="506" x2="1120" y2="506" stroke="#3a332a" stroke-width="1"/>
  <text x="80" y="562" font-family="Georgia, serif" font-size="42" fill="#c0431a">${pasca.toLocaleString(v.lokal, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</text>
  <text x="80" y="594" font-family="IBM Plex Sans, sans-serif" font-size="19" fill="#8d8375">${esc(v.laju)}</text>
  <text x="420" y="562" font-family="Georgia, serif" font-size="42" fill="#c0431a">${esc(puncak)}%</text>
  <text x="420" y="594" font-family="IBM Plex Sans, sans-serif" font-size="19" fill="#8d8375">${esc(v.porsi)}</text>
  <text x="1120" y="594" text-anchor="end" font-family="IBM Plex Sans, sans-serif" font-size="19" fill="#8d8375">${esc(v.sumber)}</text>
</svg>`;

mkdirSync(OUT, { recursive: true });
const { default: sharp } = await import("sharp");
for (const v of VERSI) await sharp(Buffer.from(gambar(v))).png().toFile(resolve(OUT, v.berkas));
console.log(`[og-image] ${VERSI.map((v) => v.berkas).join(", ")} dibuat — ${pasca.toFixed(1)}% / ${puncak}%`);
