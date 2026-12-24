/** Sitemap dibuat dari daftar halaman, bukan diketik manual, supaya tidak
 *  ketinggalan saat halaman baru ditambahkan. */
import type { APIRoute } from "astro";

const HALAMAN = ["/", "/sektor", "/momentum", "/uji", "/jelajah", "/data"];

export const GET: APIRoute = ({ site }) => {
  const urls = HALAMAN.map(
    (p) => `  <url><loc>${new URL(p, site)}</loc><changefreq>monthly</changefreq></url>`,
  ).join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml" } },
  );
};
