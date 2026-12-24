/**
 * Pemformatan angka menurut bahasa halaman.
 *
 * Indonesia: desimal KOMA, ribuan TITIK (20,3 dan 5.758). Inggris sebaliknya
 * (20.3 dan 5,758). `toFixed()` bawaan JavaScript selalu memakai titik, jadi
 * semua angka yang tampil di halaman harus lewat sini.
 */
export function buatFormat(en: boolean) {
  const lokal = en ? "en-US" : "id-ID";

  const angka = (n: number, desimal = 1): string =>
    n.toLocaleString(lokal, { minimumFractionDigits: desimal, maximumFractionDigits: desimal });

  /** Sama seperti `angka`, tapi selalu memberi tanda + untuk nilai positif. */
  const angkaBertanda = (n: number, desimal = 1): string =>
    `${n > 0 ? "+" : ""}${angka(n, desimal)}`;

  /** Bilangan bulat dengan pemisah ribuan: 5758 -> "5.758" atau "5,758". */
  const bulat = (n: number): string => Math.round(n).toLocaleString(lokal);

  /** "2026-07-21" -> "21 Juli 2026" atau "July 21, 2026". */
  const tanggalPanjang = (iso: string): string => {
    const d = new Date(iso.slice(0, 10));
    return Number.isNaN(d.getTime())
      ? iso
      : d.toLocaleDateString(lokal, { day: "numeric", month: "long", year: "numeric" });
  };

  return { angka, angkaBertanda, bulat, tanggalPanjang };
}
