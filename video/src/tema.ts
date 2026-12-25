/**
 * Tema video = tema situs: warnanya dari citra satelit Sepaku. Hijau rimba, putih
 * kabut, dan laterit khusus untuk Penajam Paser Utara; biru untuk wilayah
 * penyangga, abu untuk pembanding. Hurufnya Plus Jakarta Sans.
 */
import { loadFont } from "@remotion/google-fonts/PlusJakartaSans";
import { getInputProps } from "remotion";
import narasiId from "./narasi.json";
import narasiEn from "./narasi-en.json";

/** Versi Inggris: `--props='{"bahasa":"en"}'`. Narasi, jadwal adegan, tulisan,
 *  dan format angka semuanya ikut berganti; data dan animasinya sama. */
export const EN = getInputProps().bahasa === "en";
export const t = <T,>(id: T, en: T): T => (EN ? en : id);

export const FPS = 30;

export const W = {
  kertas: "#f3f6f4",
  tinta: "#0e211a",
  redup: "#4a5a52",
  garis: "#d2dcd6",
  inti: "#c8420c",
  ring: "#1766a6",
  kontrol: "#868c80",
  netral: "#c6d1ca",
  malam: "#0c2a20",
};

const huruf = loadFont("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"] }).fontFamily;
export const F = { display: huruf, teks: huruf };

/** Gaya angka mengikuti bahasa: 20,3 di versi Indonesia, 20.3 di versi Inggris. */
export const angka = (n: number, d = 1) =>
  n.toLocaleString(EN ? "en-US" : "id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------- penjadwalan adegan dari durasi narasi ----------

/** Jeda sebelum narator mulai bicara di tiap adegan, dan jeda sesudahnya. */
export const JEDA_DEPAN = 0.5;
export const JEDA_BELAKANG = 0.9;
export const KARTU_PENUTUP = 6;

export type Kata = [string, number, number];
export type Segmen = { id: string; durasi: number; kata: Kata[] };

export const SEGMEN = (EN ? narasiEn : narasiId) as Segmen[];

export const jadwal = (() => {
  let mulai = 0;
  return SEGMEN.map((s) => {
    const panjang = Math.round((JEDA_DEPAN + s.durasi + JEDA_BELAKANG) * FPS);
    const j = { ...s, mulai, panjang };
    mulai += panjang;
    return j;
  });
})();

export const TOTAL_FRAME =
  jadwal[jadwal.length - 1].mulai + jadwal[jadwal.length - 1].panjang + KARTU_PENUTUP * FPS;

export const segmen = (id: string) => {
  const s = jadwal.find((x) => x.id === id);
  if (!s) throw new Error(`segmen ${id} tidak ada`);
  return s;
};

/**
 * Frame (relatif terhadap awal adegan) saat sebuah kata mulai diucapkan.
 * Dipakai supaya angka muncul TEPAT ketika narator menyebutnya.
 * `ke` memilih kemunculan ke-n kalau kata yang sama dipakai berulang.
 */
export const saatKata = (id: string, awalan: string, ke = 0) => {
  const s = segmen(id);
  const cocok = s.kata.filter((k) => k[0].toLowerCase().startsWith(awalan.toLowerCase()));
  const k = cocok[ke];
  if (!k) throw new Error(`kata "${awalan}" tidak ada di segmen ${id}`);
  return Math.round((JEDA_DEPAN + k[1]) * FPS);
};
