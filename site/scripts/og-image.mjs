/**
 * Bangun kartu pratinjau (Open Graph, 1200×630) tiap halaman, dua bahasa, dari
 * data sungguhan. Angkanya dibaca dari data/ saat build, jadi kartu yang muncul
 * di WhatsApp/LinkedIn selalu ikut data terbaru.
 *
 * Huruf diubah menjadi garis (path) dengan opentype.js, dari berkas font situs ini
 * sendiri. Kalau diserahkan ke pembuat SVG, server build yang tidak punya font
 * tersebut diam-diam memakai pengganti yang lebih lebar.
 *
 * Hasilnya PNG karena sebagian besar platform sosial menolak SVG.
 */
import { readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import opentype from "opentype.js";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "../..");
const SITE = resolve(import.meta.dirname, "..");
const OUT = resolve(SITE, "public/og");
const PPU = "6409";

/* ---------- huruf ---------- */
const muat = (p) => {
  const b = readFileSync(resolve(SITE, "node_modules", p));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
// Berkas statis .woff: opentype.js tidak membaca .woff2.
const HURUF = {
  judul: muat("@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff"),
  angka: muat("@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff"),
  teks: muat("@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-500-normal.woff"),
};
const lebar = (s, h, uk, spasi = 0) => HURUF[h].getAdvanceWidth(s, uk) + spasi * [...s].length;
function tulis(s, x, y, uk, h, warna, { spasi = 0, rata = "kiri" } = {}) {
  const f = HURUF[h];
  if (f.stringToGlyphs(s).some((g) => g.index === 0)) throw new Error(`Font ${h} tidak punya salah satu huruf di "${s}"`);
  let kx = rata === "kanan" ? x - lebar(s, h, uk, spasi) : x;
  if (!spasi) return `<path fill="${warna}" d="${f.getPath(s, kx, y, uk).toPathData(2)}"/>`;
  return [...s].map((c) => {
    const d = f.getPath(c, kx, y, uk).toPathData(2);
    kx += f.getAdvanceWidth(c, uk) + spasi;
    return `<path fill="${warna}" d="${d}"/>`;
  }).join("");
}

/* ---------- data ---------- */
/** CSV dengan dukungan kutip: nama sektor memuat koma. */
function csv(p) {
  const pecah = (l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replace(/""/g, '"') ?? m[2]);
  const [kepala, ...isi] = readFileSync(resolve(ROOT, p), "utf-8").trim().split(/\r?\n/);
  const kolom = pecah(kepala);
  return isi.map((l) => Object.fromEntries(pecah(l).map((v, i) => [kolom[i], v])));
}
const C = "data/curated/";
const did = csv(C + "analisis_did_pertumbuhan.csv").find((r) => r.wilayah_id === PPU && r.indikator.startsWith("Laju"));
const kon = csv(C + "analisis_sektor_konstruksi.csv").find((r) => r.wilayah_id === PPU);
const pangsa = csv(C + "komposisi_sektor.csv")
  .filter((r) => r.wilayah_id === PPU && r.indikator.startsWith("Distribusi") && r.sektor.replace(/<[^>]+>/g, "").trim().startsWith("F. "))
  .map((r) => ({ tahun: +r.tahun, nilai: +r.nilai }))
  .sort((a, b) => a.tahun - b.tahun);
const Q = ["Triwulan I", "Triwulan II", "Triwulan III", "Triwulan IV"];
const yoy = csv(C + "triwulanan.csv")
  .filter((r) => r.wilayah_id === PPU && r.var_id === "1022")
  .map((r) => ({ tahun: +r.tahun, q: Q.indexOf(r.periode) + 1, nilai: +r.nilai }))
  .sort((a, b) => a.tahun - b.tahun || a.q - b.q);
const awal25 = yoy.find((r) => r.tahun === 2025);
const terakhir = yoy.at(-1);
const sint = csv(C + "uji_sintetis.csv");
const lain = Math.max(...csv(C + "uji_plasebo_wilayah.csv").filter((r) => r.wilayah_id !== PPU).map((r) => +r.selisih_akhir_persen));
const fakta = csv("data/staging/facts_long.csv");
const tabel = new Set(fakta.map((r) => `${r.domain}/${r.var_id}`)).size;
// Daftar yang sama dengan halaman Jelajah.
const indikator = readFileSync(resolve(SITE, "src/lib/data.ts"), "utf-8").match(/^  \{ id: "[\w-]+",.*level:/gm).length;
for (const [n, v] of Object.entries({ did, kon, awal25, terakhir })) if (!v) throw new Error(`Data kartu kosong: ${n}`);
if (!pangsa.length || !sint.length) throw new Error("Data kartu kosong: pangsa/sintetis");

/* ---------- gambar kecil di sisi kanan ---------- */
const [ORANYE, KERTAS, REDUP, GARIS] = ["#ff8f5c", "#eef4f0", "#b4c6bc", "#2a4a3d"];
const KOTAK = { x0: 760, x1: 1120, y0: 190, y1: 440 };
const skala = (n, maks) => ({
  x: (i) => KOTAK.x0 + (i / (n - 1)) * (KOTAK.x1 - KOTAK.x0),
  y: (v) => KOTAK.y1 - (v / maks) * (KOTAK.y1 - KOTAK.y0),
});
const dasar = `<line x1="${KOTAK.x0}" y1="${KOTAK.y1}" x2="${KOTAK.x1}" y2="${KOTAK.y1}" stroke="${GARIS}" stroke-width="2"/>`;
const batas = (kiri, kanan) =>
  tulis(kiri, KOTAK.x0, KOTAK.y1 + 28, 18, "teks", REDUP) + tulis(kanan, KOTAK.x1, KOTAK.y1 + 28, 18, "teks", REDUP, { rata: "kanan" });
function garis(nilai, maks, warna, putus = "") {
  const s = skala(nilai.length, maks);
  const titik = nilai.map((v, i) => `${s.x(i).toFixed(1)},${s.y(v).toFixed(1)}`);
  const [cx, cy] = titik.at(-1).split(",");
  return `<polyline points="${titik.join(" ")}" fill="none" stroke="${warna}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" ${putus && `stroke-dasharray="${putus}"`}/><circle cx="${cx}" cy="${cy}" r="8" fill="${warna}"/>`;
}
function batang(data, maks) {
  const l = (KOTAK.x1 - KOTAK.x0) / data.length;
  return data.map((d, i) => {
    const t = (d.nilai / maks) * (KOTAK.y1 - KOTAK.y0);
    return `<rect x="${(KOTAK.x0 + i * l + 3).toFixed(1)}" y="${(KOTAK.y1 - t).toFixed(1)}" width="${(l - 6).toFixed(1)}" height="${t.toFixed(1)}" fill="${d.tahun >= 2022 ? ORANYE : REDUP}"/>`;
  }).join("");
}

/* ---------- isi kartu ---------- */
function kartu(en) {
  const t = (id, inggris) => (en ? inggris : id);
  const f = (v, d = 1) => Number(v).toLocaleString(en ? "en-US" : "id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
  const tw = (r) => (en ? `${r.tahun} Q${r.q}` : `Triwulan ${["I", "II", "III", "IV"][r.q - 1]} ${r.tahun}`);
  const thn = sint.map((r) => r.tahun);
  const maksSint = Math.max(...sint.map((r) => +r.ppu_miliar));
  return {
    beranda: {
      label: `Penajam Paser Utara, ${pangsa[0].tahun}–${pangsa.at(-1).tahun}`,
      foto: true,
      judul: t(["Ekonominya meledak.", "Yang dibangun cuma", "bangunan."], ["The economy boomed.", "All it built was", "buildings."]),
      angka: [
        [`${f(did.pasca_2022_2025)}%`, t("pertumbuhan per tahun, 2022–2025", "growth per year, 2022–2025")],
        [`${f(kon.puncak_pangsa, 0)}%`, t(`porsi konstruksi di puncaknya, ${kon.puncak_tahun}`, `construction’s share at its ${kon.puncak_tahun} peak`)],
      ],
    },
    sektor: {
      label: t("Sektor", "Sectors"),
      judul: t(["Konstruksi", "mengambil alih", "ekonominya."], ["Construction", "took over", "the economy."]),
      angka: [
        [`${f(kon.pangsa_konstruksi_pra, 0)}%`, t("porsinya, 2015–2021", "of the economy, 2015–2021")],
        [`${f(kon.pangsa_konstruksi_pasca, 0)}%`, t("porsinya, 2022–2025", "of the economy, 2022–2025")],
      ],
      gambar: dasar + batang(pangsa, Math.max(...pangsa.map((d) => d.nilai))) + batas(String(pangsa[0].tahun), String(pangsa.at(-1).tahun)),
    },
    momentum: {
      label: "Momentum",
      judul: t(["Lonjakannya", "berhenti pada", "2025."], ["The surge", "stopped", "in 2025."]),
      angka: [
        [`${f(awal25.nilai)}%`, t(`pertumbuhan, ${tw(awal25)}`, `growth in ${tw(awal25)}`)],
        [`${f(terakhir.nilai)}%`, t(`pertumbuhan, ${tw(terakhir)}`, `growth in ${tw(terakhir)}`)],
      ],
      gambar: dasar + garis(yoy.map((r) => r.nilai), Math.max(...yoy.map((r) => r.nilai)), ORANYE) + batas(tw(yoy[0]), tw(terakhir)),
    },
    uji: {
      label: t("Uji ketahanan", "Stress test"),
      judul: t(["Empat cara", "merobohkan", "temuan ini."], ["Four attempts", "to bring this", "finding down."]),
      angka: [
        [`+${f(sint.at(-1).selisih_persen, 0)}%`, t("dibanding kembaran sintetisnya", "against its synthetic twin")],
        [`+${f(lain, 0)}%`, t("selisih terbesar daerah lain", "largest gap in any other region")],
      ],
      gambar: dasar + garis(sint.map((r) => +r.sintetis_miliar), maksSint, REDUP, "4 11") + garis(sint.map((r) => +r.ppu_miliar), maksSint, ORANYE) + batas(thn[0], thn.at(-1)),
    },
    jelajah: {
      label: t("Jelajah data", "Explore the data"),
      judul: t(["Pilih daerahnya,", "pilih indikatornya,", "lihat sendiri."], ["Pick a region,", "pick an indicator,", "see for yourself."]),
      angka: [
        ["10", t("kabupaten dan kota", "regencies and cities")],
        [String(indikator), t("indikator resmi BPS", "official indicators")],
      ],
    },
    data: {
      label: t("Data & Metode", "Data & Methods"),
      judul: t(["Setiap angka", "bisa diperiksa", "ulang."], ["Every figure", "can be", "checked."]),
      angka: [
        [String(tabel), t("tabel BPS", "official BPS tables")],
        [f(fakta.length, 0), t("baris data, tanpa imputasi", "rows of data, nothing imputed")],
      ],
    },
  };
}

function svg(k, en) {
  // Ukuran judul mengikuti baris terpanjang, supaya tidak menabrak tepi/grafik.
  const ruang = k.gambar || k.foto ? 620 : 1040;
  const uk = Math.min(k.gambar || k.foto ? 78 : 88, ...k.judul.map((b) => ruang / lebar(b, "judul", 1)));
  const kolom = k.foto ? [80, 400] : [80, 480];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0c2a20"/>
  ${tulis(k.label, 80, 112, 24, "teks", REDUP)}
  ${k.judul.map((b, i) => tulis(b, 80, 178 + uk * 0.75 + i * uk * 1.08, uk, "judul", KERTAS)).join("")}
  ${k.gambar ?? ""}
  <line x1="80" y1="500" x2="${k.foto ? 700 : 1120}" y2="500" stroke="${GARIS}"/>
  ${k.angka.map(([a, ket], i) => tulis(a, kolom[i], 556, 44, "angka", ORANYE) + tulis(ket, kolom[i], 590, k.foto ? 16.5 : 20, "teks", REDUP)).join("")}
  ${k.foto ? "" : tulis(en ? "The Nusantara Effect" : "Efek Nusantara", 1120, 556, 24, "judul", KERTAS, { rata: "kanan" }) + tulis(en ? "Source: BPS" : "Sumber: BPS", 1120, 590, 20, "teks", REDUP, { rata: "kanan" })}
</svg>`;
}

mkdirSync(OUT, { recursive: true });
// Kartu beranda memakai foto pembuka, dipotong ke kedua istana.
const citra = await sharp(resolve(ROOT, "assets/ikn1.webp"))
  .extract({ left: 420, top: 130, width: 1580, height: 2164 })
  .resize(460, 630)
  .toBuffer();
const tugas = [false, true].flatMap((en) =>
  Object.entries(kartu(en)).map(([nama, k]) =>
    sharp(Buffer.from(svg(k, en)))
      .composite(k.foto ? [{ input: citra, left: 740, top: 0 }] : [])
      .png({ palette: true })
      .toFile(resolve(OUT, `${nama}${en ? "-en" : ""}.png`))));
await Promise.all(tugas);
console.log(`[og-image] ${tugas.length} kartu dibuat`);
