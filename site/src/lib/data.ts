/**
 * Akses data SAAT BUILD. Semua fungsi di sini jalan di Node waktu `astro build`,
 * tidak pernah di browser -- jadi tidak ada fetch, tidak ada loading state,
 * dan token BPS tidak pernah menyentuh frontend.
 *
 * Sumbernya file hasil pipeline Python di root repo (satu level di atas site/).
 */

import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseCsv } from "./csv";

const REPO_ROOT = resolve(process.cwd(), "..");

function read(relPath: string): Record<string, string>[] {
  return parseCsv(readFileSync(resolve(REPO_ROOT, relPath), "utf-8"));
}

export type Fact = {
  layer: string;
  domain: string;
  wilayah_id: string;
  wilayah: string;
  sektor_id: string;
  sektor: string;
  var_id: string;
  indikator: string;
  satuan: string;
  tahun: number;
  periode: string;
  nilai: number;
  fokus: string;
};

export type DidRow = {
  indikator: string;
  wilayah_id: string;
  wilayah: string;
  grup: string;
  pra: number;
  pasca: number;
  selisih: number;
  did: number | null;
};

const toFact = (r: Record<string, string>): Fact => ({
  ...(r as unknown as Fact),
  tahun: Number(r.tahun),
  nilai: Number(r.nilai),
  sektor: r.sektor.replace(/<[^>]+>/g, "").trim(),
});

const toDid = (r: Record<string, string>): DidRow => ({
  indikator: r.indikator,
  wilayah_id: r.wilayah_id,
  wilayah: r.wilayah,
  grup: r.grup,
  pra: Number(r.pra_2015_2021),
  pasca: Number(r.pasca_2022_2025),
  selisih: Number(r.selisih),
  did: r.did_vs_kontrol === "" ? null : Number(r.did_vs_kontrol),
});

export const perbandinganWilayah = (): Fact[] =>
  read("data/curated/perbandingan_wilayah.csv").map(toFact);

export const komposisiSektor = (): Fact[] =>
  read("data/curated/komposisi_sektor.csv").map(toFact);

export const triwulanan = (): Fact[] =>
  read("data/curated/triwulanan.csv").map(toFact);

export const didPertumbuhan = (): DidRow[] =>
  read("data/curated/analisis_did_pertumbuhan.csv").map(toDid);

export const didKesejahteraan = (): DidRow[] =>
  read("data/curated/analisis_kesejahteraan.csv").map(toDid);

export const sektorKonstruksi = () =>
  read("data/curated/analisis_sektor_konstruksi.csv").map((r) => ({
    wilayah_id: r.wilayah_id,
    wilayah: r.wilayah,
    pra: Number(r.pangsa_konstruksi_pra),
    pasca: Number(r.pangsa_konstruksi_pasca),
    perubahan: Number(r.perubahan_poin_persen),
    puncakTahun: Number(r.puncak_tahun),
    puncakPangsa: Number(r.puncak_pangsa),
    grup: r.grup as "inti" | "ring" | "kontrol",
    tahunAkhir: Number(r.tahun_akhir),
    riilAwal: Number(r.riil_2021_miliar),
    riilAkhir: Number(r.riil_akhir_miliar),
    tumbuhRiil: Number(r.tumbuh_riil_persen),
  }));

/** Konstruksi di enam daerah pembanding: digabung (nilai riil) dan rentangnya. */
export function konstruksiPembanding() {
  const k = sektorKonstruksi().filter((d) => d.grup === "kontrol");
  const jumlah = (f: (d: (typeof k)[number]) => number) => k.reduce((n, d) => n + f(d), 0);
  return {
    tumbuhGabungan: (jumlah((d) => d.riilAkhir) / jumlah((d) => d.riilAwal) - 1) * 100,
    tumbuhMin: Math.min(...k.map((d) => d.tumbuhRiil)),
    tumbuhMaks: Math.max(...k.map((d) => d.tumbuhRiil)),
    perubahanPorsi: jumlah((d) => d.perubahan) / k.length,
  };
}

/**
 * Batas administratif 10 kabupaten/kota Kalimantan Timur.
 *
 * Sumber: geoBoundaries gbOpen IDN ADM2 (aslinya Badan Pusat Statistik lewat
 * HDX/WFP/OCHA), lisensi CC BY 3.0 IGO. Koordinat sudah disederhanakan ke 3
 * desimal karena peta ini dipakai pada lebar ~600px.
 */
export function geoKaltim(): {
  type: "FeatureCollection";
  features: { properties: { nama: string; id: string }; geometry: unknown }[];
} {
  const p = resolve(process.cwd(), "src/data/kaltim.geojson");
  return JSON.parse(readFileSync(p, "utf-8"));
}

/** Seluruh fakta Lapis A (11 kab/kota) — dipakai untuk small multiples. */
export const faktaLapisA = (varId: string): Fact[] =>
  read("data/staging/facts_long.csv")
    .map(toFact)
    .filter((f) => f.layer === "A" && f.var_id === varId && f.periode === "Tahunan");

export const coverage = () =>
  read("coverage_report.csv").map((r) => ({
    layer: r.layer,
    domain: r.domain,
    domainLabel: r.domain_label,
    varId: r.var_id,
    deskripsi: r.deskripsi,
    availability: r.availability,
    nValues: Number(r.n_values),
    nYears: Number(r.n_years),
    yearRange: r.year_range,
    nVervar: Number(r.n_vervar),
    labelVervar: r.labelvervar,
    lastUpdate: r.last_update,
  }));

/** Statistik pipeline untuk halaman metodologi -- dihitung, bukan diketik tangan. */
export function pipelineStats() {
  const facts = read("data/staging/facts_long.csv");
  const cov = coverage();
  return {
    nTabel: cov.length,
    nFacts: facts.length,
    nSalinan: read("data/staging/rejects.csv").filter((r) => r.alasan.startsWith("salinan")).length,
    nMentah: readdirSync(resolve(REPO_ROOT, "data/raw"), { recursive: true }).filter((f) =>
      String(f).endsWith(".json"),
    ).length,
    // 6499 adalah agregat Provinsi Kaltim, bukan kabupaten/kota -- jangan ikut
    // dihitung. Kaltim punya 10 kabupaten/kota.
    nWilayah: new Set(
      facts
        .filter((f) => f.layer === "A" && f.wilayah_id !== PROVINCE_AGG)
        .map((f) => f.wilayah_id),
    ).size,
    nIndikator: new Set(cov.map((c) => `${c.domain}/${c.varId}`)).size,
    rentang: (() => {
      const th = facts.map((f) => Number(f.tahun));
      return `${Math.min(...th)}–${Math.max(...th)}`;
    })(),
    lastUpdate: cov
      .map((c) => c.lastUpdate)
      .filter(Boolean)
      .sort()
      .at(-1),
  };
}

// ---- hasil uji_ikn.py ----
export const ujiPratren = () =>
  read("data/curated/uji_pratren.csv").map((r) => ({
    tahun: Number(r.tahun),
    ppu: Number(r.laju_ppu),
    pembanding: Number(r.laju_pembanding),
    selisih: Number(r.selisih),
    pra: r.jendela === "pra",
  }));

export const ujiPlaseboWaktu = () =>
  read("data/curated/uji_plasebo_waktu.csv").map((r) => ({
    mulai: Number(r.mulai),
    asli: r.jenis === "asli",
    did: Number(r.did),
  }));

export const ujiSintetis = () =>
  read("data/curated/uji_sintetis.csv").map((r) => ({
    tahun: Number(r.tahun),
    ppu: Number(r.ppu_miliar),
    sintetis: Number(r.sintetis_miliar),
    min: Number(r.sintetis_min_miliar),
    maks: Number(r.sintetis_maks_miliar),
    selisih: Number(r.selisih_miliar),
    persen: Number(r.selisih_persen),
  }));

export const ujiBobot = () =>
  read("data/curated/uji_bobot.csv").map((r) => ({ wilayah: r.wilayah, bobot: Number(r.bobot) }));

export const ujiPlaseboWilayah = () =>
  read("data/curated/uji_plasebo_wilayah.csv").map((r) => ({
    wilayah_id: r.wilayah_id,
    wilayah: r.wilayah,
    grup: r.grup,
    pra: Number(r.rmspe_pra),
    pasca: Number(r.rmspe_pasca),
    rasio: Number(r.rasio),
    persen: Number(r.selisih_akhir_persen),
  }));

export const ujiPlaseboJalur = () =>
  read("data/curated/uji_plasebo_jalur.csv").map((r) => ({
    wilayah_id: r.wilayah_id,
    wilayah: r.wilayah,
    grup: r.grup,
    tahun: Number(r.tahun),
    persen: Number(r.selisih_persen),
  }));

// ---- data untuk halaman Jelajah ----
const URUT_TRIWULAN: Record<string, number> = {
  "Triwulan I": 1,
  "Triwulan II": 2,
  "Triwulan III": 3,
  "Triwulan IV": 4,
};

/** `level: true` = besaran yang masuk akal dibaca sebagai indeks (awal = 100).
 *  `nama` dan `satuan`: [Indonesia, Inggris]. */
const DAFTAR_JELAJAH: { id: string; sektor?: string; nama: string[]; satuan: string[]; desimal: number; level: boolean }[] = [
  { id: "95", nama: ["Pertumbuhan ekonomi (tahunan)", "Economic growth (annual)"], satuan: ["persen", "percent"], desimal: 2, level: false },
  { id: "1022", nama: ["Pertumbuhan ekonomi (triwulanan)", "Economic growth (quarterly)"], satuan: ["persen", "percent"], desimal: 2, level: false },
  { id: "93", nama: ["Ukuran ekonomi, PDRB (tahunan)", "Size of the economy, GRDP (annual)"], satuan: ["miliar rupiah", "billion rupiah"], desimal: 0, level: true },
  { id: "1018", nama: ["Ukuran ekonomi, PDRB (triwulanan)", "Size of the economy, GRDP (quarterly)"], satuan: ["miliar rupiah", "billion rupiah"], desimal: 0, level: true },
  // Dua berikut dari tabel sektor tiap daerah (Lapis B), bukan tabel provinsi.
  { id: "konstruksi-riil", sektor: "PDRB ADHK", nama: ["Nilai konstruksi", "Construction output"], satuan: ["miliar rupiah", "billion rupiah"], desimal: 0, level: true },
  { id: "konstruksi", sektor: "Distribusi", nama: ["Porsi konstruksi dalam ekonomi", "Construction’s share of the economy"], satuan: ["persen", "percent"], desimal: 2, level: false },
  { id: "158", nama: ["Porsi terhadap ekonomi provinsi", "Share of the provincial economy"], satuan: ["persen", "percent"], desimal: 2, level: false },
  { id: "526", nama: ["PDRB per kapita", "GRDP per capita"], satuan: ["juta rupiah", "million rupiah"], desimal: 1, level: true },
  { id: "111", nama: ["Penduduk miskin (persentase)", "People in poverty (percentage)"], satuan: ["persen", "percent"], desimal: 2, level: false },
  { id: "84", nama: ["Penduduk miskin (jumlah)", "People in poverty (number)"], satuan: ["ribu jiwa", "thousand people"], desimal: 1, level: true },
  { id: "110", nama: ["Garis kemiskinan", "Poverty line"], satuan: ["rupiah per orang per bulan", "rupiah per person per month"], desimal: 0, level: true },
  { id: "59", nama: ["Pengangguran terbuka", "Unemployment rate"], satuan: ["persen", "percent"], desimal: 2, level: false },
  { id: "943", nama: ["Proyeksi penduduk", "Projected population"], satuan: ["ribu jiwa", "thousand people"], desimal: 1, level: true },
];

const HARGA_KONSTAN = [
  "Atas dasar harga konstan 2010, jadi kenaikan harga sudah dikeluarkan.",
  "At constant 2010 prices, so inflation has been taken out.",
];
const CATATAN_JELAJAH: Record<string, string[]> = {
  "95": HARGA_KONSTAN,
  "93": HARGA_KONSTAN,
  "1022": [
    "Dibanding triwulan yang sama tahun sebelumnya. " + HARGA_KONSTAN[0],
    "Compared with the same quarter a year earlier. " + HARGA_KONSTAN[1],
  ],
  "1018": [
    HARGA_KONSTAN[0] +
      " Belum disesuaikan terhadap musim, jadi triwulan I biasanya lebih rendah dari triwulan IV sebelumnya.",
    HARGA_KONSTAN[1] +
      " Not seasonally adjusted, so the first quarter is usually lower than the fourth quarter before it.",
  ],
  "526": [
    "Hati-hati membaca Penajam Paser Utara: pembaginya adalah proyeksi penduduk yang sudah memuat asumsi perpindahan ke IKN.",
    "Read Penajam Paser Utara with care: the divisor is a population projection that already assumes people moving to the new capital.",
  ],
  "943": [
    "Ini proyeksi, bukan hasil hitungan lapangan. Lonjakan Penajam Paser Utara berasal dari asumsi perpindahan penduduk ke IKN.",
    "This is a projection, not a count. The jump in Penajam Paser Utara comes from assumed migration to the new capital.",
  ],
  "konstruksi-riil": HARGA_KONSTAN,
  konstruksi: [
    "Memakai harga berlaku. Di daerah batu bara, porsi ini bisa turun hanya karena harga batu bara naik.",
    "At current prices. In coal regions this share can fall simply because the price of coal went up.",
  ],
  "110": [
    "Dalam rupiah tahun berjalan, jadi sebagian besar kenaikannya adalah kenaikan harga.",
    "In current rupiah, so most of the increase is inflation.",
  ],
};

export function dataJelajah(en = false) {
  const b = en ? 1 : 0;
  const semua = read("data/staging/facts_long.csv");
  const fakta = semua.filter((r) => r.layer === "A");
  const konstruksi = semua.filter((r) => r.layer === "B" && r.sektor.startsWith("F. "));
  const nama = new Map(fakta.map((r) => [r.wilayah_id, r.wilayah]));
  const urutan = [CORE_ID, ...RING_IDS, ...CONTROL_IDS, PROVINCE_AGG];
  const indikator = DAFTAR_JELAJAH.map((i) => {
    const triwulan = i.id === "1018" || i.id === "1022";
    const sumber = i.sektor
      ? konstruksi.filter((r) => r.indikator.startsWith(i.sektor!))
      : fakta.filter((r) => r.var_id === i.id);
    const baris = sumber
      .filter((r) => (triwulan ? URUT_TRIWULAN[r.periode] : r.periode === "Tahunan"))
      .map((r) => ({
        w: r.wilayah_id,
        p: triwulan ? `${r.tahun} Q${URUT_TRIWULAN[r.periode]}` : r.tahun,
        v: Number(r.nilai),
      }));
    const periode = [...new Set(baris.map((b) => b.p))].sort();
    const peta = new Map(baris.map((b) => [`${b.w}|${b.p}`, b.v]));
    const nilai = Object.fromEntries(
      urutan
        .filter((w) => baris.some((b) => b.w === w))
        .map((w) => [w, periode.map((p) => peta.get(`${w}|${p}`) ?? null)]),
    );
    return {
      ...i,
      nama: i.nama[b],
      satuan: i.satuan[b],
      catatan: CATATAN_JELAJAH[i.id]?.[b] ?? "",
      periode,
      nilai,
    };
  });
  return {
    wilayah: urutan.map((id) => ({
      id,
      nama: en && id === PROVINCE_AGG ? "East Kalimantan" : nama.get(id)!,
      grup: grupOf(id),
    })),
    indikator,
  };
}

// ---- konstanta analisis, disamakan dengan analyze_ikn.py ----
export const CORE_ID = "6409";
export const RING_IDS = ["6471", "6472", "6403"];
export const CONTROL_IDS = ["6401", "6402", "6404", "6405", "6411", "6474"];
export const PROVINCE_AGG = "6499";

export function grupOf(wilayahId: string): "inti" | "ring" | "kontrol" | "provinsi" {
  if (wilayahId === CORE_ID) return "inti";
  if (RING_IDS.includes(wilayahId)) return "ring";
  if (wilayahId === PROVINCE_AGG) return "provinsi";
  return "kontrol";
}

/**
 * Perubahan nilai riil (PDRB ADHK) tiap lapangan usaha di satu wilayah antara
 * dua tahun. Dipakai halaman utama DAN halaman sektor -- satu sumber supaya
 * keduanya tidak bisa menampilkan angka yang berbeda.
 *
 * `tahunAkhir` default ke tahun terbaru yang tersedia, jadi begitu pipeline
 * menarik data tahun baru, kedua halaman ikut maju tanpa diubah.
 * Sektor bernilai dasar <= 40 miliar dibuang: persentase dari basis sekecil
 * itu menyesatkan.
 */
export function pertumbuhanSektorRiil(wilayahId: string, tahunAwal = 2021) {
  const BARIS_TOTAL = /^produk domestik|^pdrb/i;
  const adhk = komposisiSektor().filter(
    (f) =>
      f.wilayah_id === wilayahId &&
      f.indikator.startsWith("PDRB ADHK") &&
      !BARIS_TOTAL.test(f.sektor),
  );
  const tahunAkhir = Math.max(...adhk.map((f) => f.tahun));
  const semuaSektor = [...new Set(adhk.map((f) => f.sektor))]
    .map((nama) => {
      const d = new Map(adhk.filter((f) => f.sektor === nama).map((f) => [f.tahun, f.nilai]));
      const a = d.get(tahunAwal);
      const b = d.get(tahunAkhir);
      return a && b
        ? { sektor: nama, awal: a, akhir: b, tumbuh: (b / a - 1) * 100, tambah: b - a }
        : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // Saringan basis > 40 miliar HANYA untuk daftar persentase pertumbuhan --
  // persentase dari basis sekecil itu menyesatkan. Jumlah rupiah di bawah
  // memakai SEMUA sektor; dulu saringan ini ikut terpakai saat menjumlah dan
  // lima sektor kecil hilang dari total (1.108 alih-alih 1.140 miliar).
  const sektor = semuaSektor
    .filter((x) => x.awal > 40)
    .sort((p, q) => p.tumbuh - q.tumbuh);

  const konstruksi = semuaSektor.find((s) => s.sektor.startsWith("F. Konstruksi"));
  const lain = semuaSektor.filter((s) => !s.sektor.startsWith("F. Konstruksi"));
  const tambahLain = lain.reduce((n, s) => n + s.tambah, 0);

  return {
    tahunAwal,
    tahunAkhir,
    sektor,
    jumlahSektorLain: lain.length,
    tambahKonstruksi: konstruksi?.tambah ?? 0,
    tambahLain,
  };
}

/** Proyeksi penduduk Penajam Paser Utara (ribu jiwa) untuk satu tahun. */
export const pendudukPPU = (tahun: number): number =>
  faktaLapisA("943").find((f) => f.wilayah_id === CORE_ID && f.tahun === tahun)!.nilai;

/**
 * Transkrip dan durasi video, disusun dari kata-kata yang BENAR-BENAR diucapkan
 * narator (stempel waktu ElevenLabs di video/src/narasi.json dan narasi-en.json)
 * -- bukan dari naskah. Kalau naskah diubah tapi suaranya belum dibuat ulang,
 * transkrip ini tetap cocok dengan apa yang terdengar.
 */
export function transkripVideo(en = false): { paragraf: string[]; menit: number; detik: number } {
  const p = resolve(REPO_ROOT, `video/src/narasi${en ? "-en" : ""}.json`);
  const segmen = JSON.parse(readFileSync(p, "utf-8")) as {
    durasi: number;
    kata: [string, number, number][];
  }[];
  // Jadwal yang sama dengan video/src/tema.ts: jeda 0,5 dan 0,9 detik di tiap
  // adegan, ditambah kartu penutup 6 detik.
  const total = Math.round(segmen.reduce((n, s) => n + s.durasi + 1.4, 6));
  return {
    paragraf: segmen.map((s) => s.kata.map((k) => k[0]).join(" ")),
    menit: Math.floor(total / 60),
    detik: total % 60,
  };
}
