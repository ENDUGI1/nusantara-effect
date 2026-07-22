/**
 * Render Observable Plot ke string SVG SAAT BUILD, lewat jsdom.
 *
 * Kenapa begini, bukan render di browser: chart naratif tidak pernah berubah
 * setelah build, jadi tidak ada alasan mengirim Plot (+d3) ke pengunjung.
 * Hasilnya SVG mentah di dalam HTML -- nol JavaScript, langsung tampil, dan
 * setiap elemennya bisa diwarnai lewat CSS biasa (lihat global.css).
 */

import { JSDOM } from "jsdom";
import * as Plot from "@observablehq/plot";

const { window } = new JSDOM("<!doctype html><html><body></body></html>");
const doc = window.document;

export type PlotOptions = Parameters<typeof Plot.plot>[0];

export function renderPlot(options: PlotOptions): string {
  const node = Plot.plot({ ...options, document: doc }) as unknown as Element;
  return node.outerHTML;
}

/** Palet dipakai lewat CSS variable supaya ikut berubah di mode gelap. */
export const WARNA = {
  inti: "var(--c-inti)",
  ring: "var(--c-ring)",
  kontrol: "var(--c-kontrol)",
  provinsi: "var(--c-provinsi)",
} as const;

/** Sumbu tahun: label miring dihindari, cukup tick tiap 2 tahun. */
export const sumbuTahun = {
  tickFormat: (d: number) => String(d),
  ticks: 6,
  label: null,
} as const;
