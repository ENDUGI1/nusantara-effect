// @ts-check
import { defineConfig } from "astro/config";
import preact from "@astrojs/preact";
import tailwindcss from "@tailwindcss/vite";

// Situs statis penuh: seluruh data dibaca saat build dari ../data/curated,
// jadi tidak ada request ke API BPS dari browser dan token tidak pernah
// menyentuh frontend.
export default defineConfig({
  site: "https://nusantara-effect.vercel.app",
  integrations: [preact()],
  vite: {
    plugins: [tailwindcss()],
    // izinkan baca CSV pipeline yang berada di luar folder site/
    server: { fs: { allow: [".."] } },
  },
});
