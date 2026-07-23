/**
 * Akses data SAAT BUILD. Semua fungsi di sini jalan di Node waktu `astro build`,
 * tidak pernah di browser -- jadi tidak ada fetch, tidak ada loading state,
 * dan token BPS tidak pernah menyentuh frontend.
 *
 * Sumbernya file hasil pipeline Python di root repo (satu level di atas site/).
 */

import { readFileSync } from "node:fs";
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
  }));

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
    nWilayah: new Set(facts.filter((f) => f.layer === "A").map((f) => f.wilayah_id)).size,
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
