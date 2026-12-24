/**
 * Periksa hasil build (dist/) sebelum terbit: tautan putus, angka yang gagal
 * terhitung, teks yang lupa diterjemahkan, dan kartu pratinjau yang hilang.
 * Keluar dengan kode 1 kalau ada yang gagal.
 *
 *   npm run build && npm run periksa
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { JSDOM } from "jsdom";
import sharp from "sharp";

const DIST = resolve(import.meta.dirname, "../dist");
if (!existsSync(DIST)) {
  console.error("dist/ belum ada. Jalankan npm run build dulu.");
  process.exit(1);
}
const berkas = readdirSync(DIST, { recursive: true }).map(String).filter((f) => f.endsWith(".html"));
const halaman = new Map(
  berkas.map((f) => {
    const rute = "/" + f.replaceAll("\\", "/").replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "");
    return [rute, new JSDOM(readFileSync(join(DIST, f), "utf-8")).window.document];
  }),
);
const utama = [...halaman].filter(([r]) => r !== "/404");

let gagal = 0;
function cek(nama, masalah) {
  console.log(`  ${masalah.length ? "GAGAL" : "ok   "} ${nama}`);
  for (const m of masalah.slice(0, 8)) console.log(`          ${m}`);
  if (masalah.length > 8) console.log(`          ... dan ${masalah.length - 8} lagi`);
  if (masalah.length) gagal++;
}
const tiap = (fn, daftar = halaman) => [...daftar].flatMap(([r, d]) => fn(d, r).map((m) => `${r}: ${m}`));

/** Teks yang dibaca orang; kode dan bagian yang sengaja berbahasa lain dibuang. */
function teks(d) {
  const b = d.body.cloneNode(true);
  const bahasa = d.documentElement.lang;
  b.querySelectorAll(`script,style,code,pre,[lang]:not([lang="${bahasa}"])`).forEach((e) => e.remove());
  const isi = [];
  const jalan = b.ownerDocument.createTreeWalker(b, 4);
  while (jalan.nextNode()) isi.push(jalan.currentNode.nodeValue);
  b.querySelectorAll("[alt],[aria-label],[title]").forEach((e) => {
    for (const a of ["alt", "aria-label", "title"]) if (e.hasAttribute(a)) isi.push(e.getAttribute(a));
  });
  const meta = d.querySelector('meta[name="description"]')?.content ?? "";
  return [d.title, meta, ...isi].join("  ").replace(/\s+/g, " ");
}

console.log(`=== SITUS (${halaman.size} halaman) ===`);
cek("jumlah halaman Indonesia dan Inggris sama",
  utama.filter(([r]) => /^\/en(\/|$)/.test(r)).length * 2 === utama.length ? [] : [[...halaman.keys()].join(" ")]);

const RUSAK = /\bNaN\b|\bundefined\b|\bnull\b|Infinity|\[object |\bInvalid Date\b/;
cek("tidak ada angka atau teks yang gagal terhitung", tiap((d) => {
  const m = teks(d).match(new RegExp(`.{0,40}(${RUSAK.source}).{0,20}`));
  const svg = [...d.querySelectorAll("svg *")].filter((e) => [...e.attributes].some((a) => /NaN|undefined/.test(a.value)));
  return [...(m ? [m[0]] : []), ...(svg.length ? [`${svg.length} elemen grafik berisi NaN`] : [])];
}));

/** Alamat dalam situs -> null kalau baik, atau keterangan masalahnya. */
function periksaAlamat(alamat, d, rute) {
  if (/^(data|mailto|tel|https?):/.test(alamat) && !alamat.startsWith("https://nusantara-effect.vercel.app")) return null;
  const u = new URL(alamat, `https://nusantara-effect.vercel.app${rute}`);
  const jalur = decodeURIComponent(u.pathname).replace(/(.)\/$/, "$1");
  const tujuan = halaman.get(jalur);
  if (!tujuan) {
    const p = join(DIST, jalur);
    return existsSync(p) && statSync(p).isFile() ? null : `${alamat} tidak ada`;
  }
  const id = decodeURIComponent(u.hash.slice(1));
  // "#i=..." adalah keadaan penjelajah data, bukan jangkar.
  return id && !id.includes("=") && !tujuan.getElementById(id) ? `jangkar ${alamat} tidak ada` : null;
}
cek("semua tautan dan berkas dalam situs ada", tiap((d, r) => {
  const a = [];
  d.querySelectorAll("[href]").forEach((e) => a.push(e.getAttribute("href")));
  d.querySelectorAll("[src]").forEach((e) => a.push(e.getAttribute("src")));
  d.querySelectorAll("[poster]").forEach((e) => a.push(e.getAttribute("poster")));
  d.querySelectorAll("[srcset]").forEach((e) => e.getAttribute("srcset").split(",").forEach((s) => a.push(s.trim().split(/\s+/)[0])));
  return [...new Set(a)].map((x) => periksaAlamat(x, d, r)).filter(Boolean);
}));

cek("tidak ada id ganda dalam satu halaman", tiap((d) => {
  const id = [...d.querySelectorAll("[id]")].map((e) => e.id);
  return [...new Set(id.filter((x, i) => id.indexOf(x) !== i))];
}));
cek("tiap halaman punya tepat satu judul utama, dan semua gambar punya alt", tiap((d) => [
  ...(d.querySelectorAll("h1").length === 1 ? [] : [`${d.querySelectorAll("h1").length} h1`]),
  ...[...d.querySelectorAll("img:not([alt])")].map((e) => `tanpa alt: ${e.src}`),
]));

// Kata yang sering muncul dan tidak mungkin sah dalam bahasa satunya.
const ASING = {
  en: /\b(yang|dengan|untuk|adalah|tidak|dari|sejak|persen|triwulan|daerah|wilayah|tahun|menurut)\b/gi,
  id: /\b(the|with|which|from|percent|quarter|region|growth|were|because|between)\b/gi,
};
cek("tidak ada teks yang lupa diterjemahkan", tiap((d) => {
  const t = teks(d);
  return [...t.matchAll(ASING[d.documentElement.lang])].map((m) => `"${t.slice(Math.max(0, m.index - 30), m.index + 30)}"`);
}));

const pasangan = (d, h) => d.querySelector(`link[hreflang="${h}"]`)?.href.replace("https://nusantara-effect.vercel.app", "").replace(/(.)\/$/, "$1");
cek("pasangan bahasa saling menunjuk, dan isinya setara", tiap((d, r) => {
  const lain = pasangan(d, d.documentElement.lang === "en" ? "id" : "en");
  const p = halaman.get(lain);
  if (!p) return [`pasangan ${lain} tidak ada`];
  const balik = pasangan(p, d.documentElement.lang);
  const hitung = (x, s) => x.querySelectorAll(s).length;
  return [
    ...(balik === r ? [] : [`${lain} menunjuk balik ke ${balik}`]),
    ...["h2", "figure", "svg", "table", "tbody tr"].filter((s) => hitung(d, s) !== hitung(p, s))
      .map((s) => `jumlah ${s} berbeda dengan ${lain}: ${hitung(d, s)} vs ${hitung(p, s)}`),
  ];
}, utama));

const judul = [...halaman.values()].map((d) => d.title);
cek("judul unik, deskripsi terisi, dan data terstruktur sah", tiap((d) => {
  const m = [];
  if (!d.title || judul.filter((j) => j === d.title).length > 1) m.push(`judul "${d.title}"`);
  if ((d.querySelector('meta[name="description"]')?.content.length ?? 0) < 50) m.push("deskripsi terlalu pendek");
  const ld = d.querySelector('script[type="application/ld+json"]');
  try { JSON.parse(ld.textContent); } catch { m.push("JSON-LD rusak"); }
  return m;
}, utama));

const kartu = await Promise.all(utama.map(async ([r, d]) => {
  const p = join(DIST, new URL(d.querySelector('meta[property="og:image"]').content).pathname);
  if (!existsSync(p)) return `${r}: ${relative(DIST, p)} tidak ada`;
  const { width, height } = await sharp(p).metadata();
  return width === 1200 && height === 630 ? null : `${r}: ${width}x${height}`;
}));
const alamatKartu = utama.map(([, d]) => d.querySelector('meta[property="og:image"]').content);
cek("tiap halaman punya kartu pratinjau 1200x630 sendiri",
  [...kartu.filter(Boolean), ...(new Set(alamatKartu).size === utama.length ? [] : ["ada kartu yang dipakai dua halaman"])]);

console.log(`\n${gagal ? `${gagal} PEMERIKSAAN GAGAL` : "SEMUA LOLOS"}`);
process.exit(gagal ? 1 : 0);
