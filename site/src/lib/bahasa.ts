/**
 * Dua bahasa dari satu berkas halaman.
 *
 * Tiap halaman di src/halaman/ memuat teks Indonesia dan Inggris berdampingan,
 * dengan SATU set perhitungan dan grafik. Rute di src/pages/ (Indonesia) dan
 * src/pages/en/ (Inggris) hanya memanggilnya; bahasanya dibaca dari alamat.
 * Dengan begitu kedua versi tidak mungkin menampilkan angka yang berbeda.
 *
 * Teks pendek:   t("Tahun", "Year")
 * Teks panjang:  {en ? (<>…</>) : (<>…</>)}
 */
import { buatFormat } from "./format";

/** Pasangan alamat tiap halaman: [Indonesia, Inggris]. */
export const RUTE = {
  beranda: ["/", "/en"],
  sektor: ["/sektor", "/en/sectors"],
  momentum: ["/momentum", "/en/momentum"],
  uji: ["/uji", "/en/stress-test"],
  jelajah: ["/jelajah", "/en/explore"],
  data: ["/data", "/en/data"],
} as const;
export type NamaHalaman = keyof typeof RUTE;

/** Nama sektor resmi dalam terbitan BPS berbahasa Inggris, menurut kode hurufnya. */
const SEKTOR_EN: Record<string, string> = {
  A: "Agriculture, Forestry and Fishing",
  B: "Mining and Quarrying",
  C: "Manufacturing",
  D: "Electricity and Gas",
  E: "Water Supply, Sewerage, Waste Management and Remediation",
  F: "Construction",
  G: "Wholesale and Retail Trade; Repair of Motor Vehicles and Motorcycles",
  H: "Transportation and Storage",
  I: "Accommodation and Food Service Activities",
  J: "Information and Communication",
  K: "Financial and Insurance Activities",
  L: "Real Estate Activities",
  "M,N": "Business Activities",
  O: "Public Administration and Defence; Compulsory Social Security",
  P: "Education",
  Q: "Human Health and Social Work Activities",
  "R,S,T,U": "Other Services Activities",
};

export function pakaiBahasa(url: URL) {
  const path = url.pathname.replace(/\/(index\.html)?$/, "") || "/";
  const en = /^\/en(\/|$)/.test(path);
  const b = en ? 1 : 0;
  const t = <T,>(id: T, inggris: T): T => (en ? inggris : id);

  return {
    en,
    t,
    /** Alamat halaman dalam bahasa yang sedang dibuka. */
    rute: (h: NamaHalaman): string => RUTE[h][b],
    /** Halaman yang sedang dibuka, atau undefined (404). */
    halaman: (Object.keys(RUTE) as NamaHalaman[]).find((h) => RUTE[h][b] === path),
    /** Nama daerah tetap; hanya nama provinsinya yang punya bentuk Inggris. */
    wil: (nama: string): string => (en && nama === "Kalimantan Timur" ? "East Kalimantan" : nama),
    sek: (nama: string): string => {
      if (!en) return nama;
      const kode = nama.split(".")[0];
      if (!SEKTOR_EN[kode]) throw new Error(`sektor tanpa nama Inggris: ${nama}`);
      return `${kode}. ${SEKTOR_EN[kode]}`;
    },
    /** "A, B, dan C" atau "A, B, and C". */
    daftar: (isi: string[]): string =>
      isi.length < 3
        ? isi.join(t(" dan ", " and "))
        : `${isi.slice(0, -1).join(", ")}, ${t("dan", "and")} ${isi.at(-1)}`,
    ...buatFormat(en),
  };
}
