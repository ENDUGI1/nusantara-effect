/** Sitemap dibuat dari daftar rute, bukan diketik manual, supaya tidak
 *  ketinggalan saat halaman baru ditambahkan. Tiap halaman menyebut
 *  pasangannya dalam bahasa lain. */
import type { APIRoute } from "astro";
import { RUTE } from "../lib/bahasa";

export const GET: APIRoute = ({ site }) => {
  const urls = Object.values(RUTE)
    .flatMap(([id, en]) =>
      [id, en].map(
        (p) =>
          `  <url><loc>${new URL(p, site)}</loc><changefreq>monthly</changefreq>` +
          `<xhtml:link rel="alternate" hreflang="id" href="${new URL(id, site)}"/>` +
          `<xhtml:link rel="alternate" hreflang="en" href="${new URL(en, site)}"/></url>`,
      ),
    )
    .join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml" } },
  );
};
