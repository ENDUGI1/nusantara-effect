/**
 * Pemformatan angka gaya Indonesia: pemisah desimal KOMA, pemisah ribuan TITIK.
 *
 * `toFixed()` bawaan JavaScript selalu memakai titik sebagai desimal ("20.3"),
 * yang salah untuk teks berbahasa Indonesia dan langsung terbaca sebagai
 * terjemahan mentah. Semua angka yang muncul di dalam kalimat harus lewat sini.
 */

export const angka = (n: number, desimal = 1): string =>
  n.toLocaleString("id-ID", {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  });

/** Sama seperti `angka`, tapi selalu memberi tanda + untuk nilai positif. */
export const angkaBertanda = (n: number, desimal = 1): string =>
  `${n > 0 ? "+" : ""}${angka(n, desimal)}`;

/** Bilangan bulat dengan pemisah ribuan: 5758 -> "5.758". */
export const bulat = (n: number): string =>
  Math.round(n).toLocaleString("id-ID");
