/**
 * Cerita gulir: menandai langkah mana yang sedang dibaca, lalu membiarkan CSS
 * (styles/cerita.css) memutuskan grafik apa yang tampil.
 *
 * Skrip ini sengaja tidak menyentuh grafik sama sekali -- tidak menggambar,
 * tidak menghitung. Ia hanya menulis dua hal:
 *   - atribut data-langkah="n" pada .gulir
 *   - kelas .tampil pada lapis grafik yang dipakai langkah itu
 * Semua grafik sudah dirender sebagai SVG saat build.
 */

function tinggiKepala(): number {
  const kepala = document.querySelector("header");
  return kepala ? Math.ceil(kepala.getBoundingClientRect().height) : 64;
}

function pasang(akar: HTMLElement) {
  const langkah = [...akar.querySelectorAll<HTMLElement>(".langkah")];
  const lapis = [...akar.querySelectorAll<HTMLElement>(".lapis")];
  if (!langkah.length || !lapis.length) return;

  const aktifkan = (el: HTMLElement) => {
    const n = el.dataset.langkah ?? "1";
    if (akar.dataset.langkah === n) return;
    akar.dataset.langkah = n;
    for (const l of langkah) l.classList.toggle("aktif", l === el);
    for (const g of lapis) g.classList.toggle("tampil", g.dataset.lapis === el.dataset.lapis);
  };

  // Yang diamati KARTU teksnya, bukan blok langkah. Blok langkah tingginya
  // hampir satu layar dengan kartu di tengahnya; kalau bloknya yang diamati,
  // grafik sudah berganti saat kalimat penjelasnya masih di bawah layar.
  // Langkah aktif begitu kartunya melintasi pita tipis di tengah layar.
  //
  // Letak pita pemicu berbeda menurut lebar layar:
  //  - layar lebar: grafik dan teks bersebelahan, pita di tengah layar.
  //  - ponsel: grafik menempel di setengah ATAS. Kalau pitanya di tengah,
  //    kartu aktif menutupi persis bagian grafik yang sedang dibicarakan,
  //    jadi pitanya diturunkan ke ~60% supaya kartu terbaca di bawah grafik.
  const lebar = matchMedia("(min-width: 768px)");
  let pengamat: IntersectionObserver | undefined;
  const amati = () => {
    pengamat?.disconnect();
    pengamat = new IntersectionObserver(
      (entri) => {
        for (const e of entri) {
          if (!e.isIntersecting) continue;
          const l = (e.target as HTMLElement).closest<HTMLElement>(".langkah");
          if (l) aktifkan(l);
        }
      },
      { rootMargin: lebar.matches ? "-46% 0px -46% 0px" : "-60% 0px -36% 0px" },
    );
    for (const l of langkah) pengamat.observe(l.querySelector(".kartu") ?? l);
  };
  amati();
  lebar.addEventListener("change", amati);

  const atur = () => akar.style.setProperty("--tinggi-kepala", `${tinggiKepala()}px`);
  atur();
  addEventListener("resize", atur, { passive: true });

  // Baru sekarang CSS langkah-demi-langkah berlaku. Sebelum baris ini,
  // halaman menampilkan status akhir yang lengkap.
  akar.dataset.siap = "";
  aktifkan(langkah[0]);
}

for (const akar of document.querySelectorAll<HTMLElement>(".gulir")) pasang(akar);
