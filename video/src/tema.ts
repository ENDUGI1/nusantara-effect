/**
 * Tema video = tema situs: kertas hangat, satu aksen jingga untuk Penajam Paser
 * Utara, teal untuk wilayah penyangga, abu untuk pembanding. Huruf sama:
 * Fraunces (judul/angka) + IBM Plex Sans (teks).
 */
import { loadFont as muatFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as muatPlex } from "@remotion/google-fonts/IBMPlexSans";
import { loadFont as muatPlexMono } from "@remotion/google-fonts/IBMPlexMono";
import { getInputProps } from "remotion";
import narasiId from "./narasi.json";
import narasiEn from "./narasi-en.json";

/** Versi Inggris: `--props='{"bahasa":"en"}'`. Narasi, jadwal adegan, tulisan,
 *  dan format angka semuanya ikut berganti; data dan animasinya sama. */
export const EN = getInputProps().bahasa === "en";
export const t = <T,>(id: T, en: T): T => (EN ? en : id);

export const FPS = 30;

export const W = {
  kertas: "#f7f3ec",
  tinta: "#17140f",
  redup: "#6f665a",
  garis: "#ddd4c6",
  inti: "#c0431a",
  ring: "#2f6b6b",
  kontrol: "#877e70",
  netral: "#cfc7b8",
  malam: "#17120c",
};

export const F = {
  display: muatFraunces("normal", { weights: ["600"], subsets: ["latin"] }).fontFamily,
  teks: muatPlex("normal", { weights: ["400", "500", "600"], subsets: ["latin"] }).fontFamily,
  mono: muatPlexMono("normal", { weights: ["400", "500"], subsets: ["latin"] }).fontFamily,
};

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
