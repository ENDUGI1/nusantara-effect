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

type Titik = [number, number];

/** Douglas-Peucker: buang titik yang menyimpang kurang dari `tol` px dari garis. */
function sederhanakan(titik: Titik[], tol: number): Titik[] {
  const pakai = new Set([0, titik.length - 1]);
  const antre = [[0, titik.length - 1]];
  while (antre.length) {
    const [a, b] = antre.pop()!;
    const [ax, ay] = titik[a];
    const [dx, dy] = [titik[b][0] - ax, titik[b][1] - ay];
    const panjang = Math.hypot(dx, dy);
    let [terjauh, letak] = [tol, -1];
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [titik[i][0] - ax, titik[i][1] - ay];
      const jarak = panjang ? Math.abs(dx * py - dy * px) / panjang : Math.hypot(px, py);
      if (jarak > terjauh) [terjauh, letak] = [jarak, i];
    }
    if (letak > 0) {
      pakai.add(letak);
      antre.push([a, letak], [letak, b]);
    }
  }
  return titik.filter((_, i) => pakai.has(i));
}

/**
 * Buang ketelitian yang tidak terlihat. Plot menulis koordinat sampai 0,001 px;
 * untuk garis pantai itu berarti ratusan KB titik yang menumpuk di piksel yang
 * sama. Dibulatkan ke 0,1 px, titik kembar berurutan dibuang, begitu juga pulau
 * yang sesudah itu tinggal satu-dua titik. Garis yang titiknya ratusan (hanya
 * peta; garis data paling banyak puluhan) juga disederhanakan sampai 0,3 px.
 */
function ringkasGaris(d: string): string {
  if (!/^[MLZ\d.,\s-]+$/.test(d)) return d; // hanya garis lurus; kurva dibiarkan
  return d
    .split(/(?=M)/)
    .map((bagian) => {
      let asli = [...bagian.matchAll(/(-?[\d.]+)[,\s](-?[\d.]+)/g)].map(
        ([, x, y]): Titik => [+x, +y],
      );
      if (asli.length > 100) asli = sederhanakan(asli, 0.3);
      const titik: string[] = [];
      for (const [x, y] of asli) {
        const p = `${+x.toFixed(1)},${+y.toFixed(1)}`;
        if (p !== titik.at(-1)) titik.push(p);
      }
      const tutup = bagian.includes("Z");
      if (tutup && titik.length > 1 && titik[0] === titik.at(-1)) titik.pop();
      if (titik.length < (tutup ? 3 : 2)) return "";
      return `M${titik.join("L")}${tutup ? "Z" : ""}`;
    })
    .join("");
}

export function renderPlot(options: PlotOptions): string {
  const node = Plot.plot({ ...options, document: doc }) as unknown as Element;
  for (const p of node.querySelectorAll("path[d]")) {
    p.setAttribute("d", ringkasGaris(p.getAttribute("d")!));
  }
  /* Plot menempelkan aria-label="dot"/"geo"/... pada <g>, yang tidak sah tanpa
     role dan hanya jadi bising di pembaca layar. Isinya sudah tersedia sebagai
     ringkasan dan tabel di Figure.astro. Namanya tetap disimpan untuk CSS. */
  for (const g of node.querySelectorAll("g[aria-label]")) {
    g.setAttribute("data-bagian", g.getAttribute("aria-label")!);
    g.removeAttribute("aria-label");
  }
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
