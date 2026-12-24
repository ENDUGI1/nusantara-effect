/**
 * Penjelajah data: pembaca memilih indikator dan wilayah sendiri.
 *
 * Grafiknya digambar langsung sebagai SVG (tanpa Plot/d3 di browser) supaya
 * yang dikirim ke pengunjung tetap kecil. Warna mengikuti KELOMPOK wilayah,
 * sama seperti seluruh situs, jadi beberapa garis bisa sewarna; pembedanya
 * adalah label di ujung garis, tabel nilai di bawah grafik, dan sorotan saat
 * nama wilayah disentuh. Pilihan disimpan di alamat halaman agar bisa dibagikan.
 */
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { buatFormat } from "../lib/format";

type Wilayah = { id: string; nama: string; grup: "inti" | "ring" | "kontrol" | "provinsi" };
type Indikator = {
  id: string;
  nama: string;
  satuan: string;
  desimal: number;
  level: boolean;
  catatan: string;
  periode: string[];
  nilai: Record<string, (number | null)[]>;
};
type Props = { wilayah: Wilayah[]; indikator: Indikator[]; en: boolean };

const WARNA = {
  inti: "var(--c-inti)",
  ring: "var(--c-ring)",
  kontrol: "var(--c-kontrol)",
  provinsi: "var(--c-provinsi)",
};
const AWAL = ["6409", "6471", "6472", "6403"];

/** Garis bantu di angka bulat: 1, 2, atau 5 kali pangkat sepuluh. */
function garisBantu(min: number, maks: number, n = 5): number[] {
  const kasar = (maks - min) / n || 1;
  const p = 10 ** Math.floor(Math.log10(kasar));
  const langkah = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= kasar)!;
  const out: number[] = [];
  for (let v = Math.ceil(min / langkah) * langkah; v <= maks + langkah * 1e-6; v += langkah)
    out.push(Math.abs(v) < langkah * 1e-6 ? 0 : v);
  return out;
}

export default function Jelajah({ wilayah, indikator, en }: Props) {
  const fmt = buatFormat(en).angka;
  const t = (id: string, inggris: string) => (en ? inggris : id);
  const [idInd, setIdInd] = useState("95");
  const [dipilih, setDipilih] = useState<string[]>(AWAL);
  const [indeks, setIndeks] = useState(false);
  const [posisi, setPosisi] = useState<number | null>(null);
  const [sorot, setSorot] = useState<string | null>(null);
  const [lebar, setLebar] = useState(900);
  const [tersalin, setTersalin] = useState(false);
  const siap = useRef(false);
  const wadah = useRef<HTMLDivElement>(null);

  const ind = indikator.find((i) => i.id === idInd) ?? indikator[0];
  const pakaiIndeks = indeks && ind.level;
  const ada = (id: string) => id in ind.nilai;
  const n = ind.periode.length;
  const pos = posisi === null ? n - 1 : Math.min(posisi, n - 1);

  // baca pilihan dari alamat halaman, saat dibuka dan saat tautan contoh ditekan
  useEffect(() => {
    const baca = () => {
      const q = new URLSearchParams(location.hash.slice(1));
      const i = q.get("i");
      const w = q.get("w")?.split(",").filter((x) => wilayah.some((y) => y.id === x));
      if (i && indikator.some((x) => x.id === i)) {
        setIdInd(i);
        setIndeks(q.get("m") === "indeks");
        setPosisi(null);
      }
      if (w?.length) setDipilih(w);
    };
    baca();
    siap.current = true;
    const tekan = () => {
      baca();
      document.getElementById("penjelajah")?.scrollIntoView();
    };
    window.addEventListener("hashchange", tekan);
    return () => window.removeEventListener("hashchange", tekan);
  }, []);

  // tulis pilihan ke alamat halaman, setelah pembacaan awal
  useEffect(() => {
    if (!siap.current) return;
    const bawaan = idInd === "95" && !indeks && dipilih.join() === AWAL.join();
    if (bawaan && !location.hash) return;
    const m = indeks ? "&m=indeks" : "";
    history.replaceState(null, "", `#i=${idInd}&w=${dipilih.join(",")}${m}`);
    // tautan ganti bahasa membawa pilihan yang sama
    const ganti = document.querySelector<HTMLAnchorElement>("[data-ganti-bahasa]");
    if (ganti) ganti.hash = location.hash;
    setTersalin(false);
  }, [idInd, dipilih, indeks]);

  useEffect(() => {
    const el = wadah.current!;
    const ukur = () => setLebar(Math.max(280, el.clientWidth));
    ukur();
    const ro = new ResizeObserver(ukur);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const seri = useMemo(
    () =>
      wilayah
        .filter((w) => dipilih.includes(w.id) && ada(w.id))
        .map((w) => {
          const mentah = ind.nilai[w.id];
          const dasar = mentah.find((v) => v !== null) ?? 1;
          return { ...w, v: pakaiIndeks ? mentah.map((v) => (v === null ? null : (v / dasar) * 100)) : mentah };
        }),
    [ind, dipilih, pakaiIndeks],
  );

  const sempit = lebar < 640;
  const T = 340;
  const m = { atas: 16, kanan: sempit ? 14 : 182, bawah: 30, kiri: 58 };
  const semua = seri.flatMap((s) => s.v).filter((v): v is number => v !== null);
  let lo = semua.length ? Math.min(...semua) : 0;
  let hi = semua.length ? Math.max(...semua) : 1;
  if (!pakaiIndeks && lo > 0) lo = 0; // besaran dan persentase dimulai dari nol
  const jarak = (hi - lo || 1) * 0.06;
  hi += jarak;
  if (lo !== 0) lo -= jarak;
  const X = (i: number) => m.kiri + (i / Math.max(1, n - 1)) * (lebar - m.kiri - m.kanan);
  const Y = (v: number) => T - m.bawah - ((v - lo) / (hi - lo)) * (T - m.atas - m.bawah);
  const des = pakaiIndeks ? 1 : ind.desimal;
  const sumbu = garisBantu(lo, hi);
  const desSumbu = sumbu.some((v) => Math.abs(v - Math.round(v)) > 1e-6) ? 1 : 0;

  const jalur = (v: (number | null)[]) => {
    let d = "";
    let putus = true;
    v.forEach((x, i) => {
      if (x === null) return (putus = true);
      d += `${putus ? "M" : "L"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`;
      putus = false;
    });
    return d;
  };

  // label di ujung garis, didorong supaya berjarak minimal 16px
  const label = seri
    .map((s) => {
      const asal = Y(s.v.findLast((x) => x !== null) ?? lo);
      return { s, asal, y: asal };
    })
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < label.length; i++) label[i].y = Math.max(label[i].y, label[i - 1].y + 16);
  const lewat = (label.at(-1)?.y ?? 0) - (T - m.bawah);
  if (lewat > 0) {
    label.at(-1)!.y -= lewat;
    for (let i = label.length - 2; i >= 0; i--) label[i].y = Math.min(label[i].y, label[i + 1].y - 16);
  }

  const kurangi = Math.ceil(n / (sempit ? 4 : 8));
  const tick = ind.periode.map((p, i) => ({ p, i })).filter(({ i }) => (n - 1 - i) % kurangi === 0);

  const geser = (e: PointerEvent) => {
    const kotak = (e.currentTarget as SVGElement).getBoundingClientRect();
    const f = (e.clientX - kotak.left - m.kiri) / (lebar - m.kiri - m.kanan);
    setPosisi(Math.min(n - 1, Math.max(0, Math.round(f * (n - 1)))));
  };

  const toggle = (id: string) =>
    setDipilih((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  const unduh = () => {
    const kop = [t("periode", "period"), ...seri.map((s) => s.nama)];
    const baris = ind.periode.map((p, i) => [p, ...seri.map((s) => ind.nilai[s.id][i] ?? "")]);
    const url = URL.createObjectURL(
      new Blob([[kop, ...baris].map((b) => b.join(",")).join("\n")], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t("efek-nusantara", "nusantara-effect")}-${ind.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setTersalin(true);
    } catch {
      setTersalin(false);
    }
  };

  const tabel = seri
    .map((s) => {
      const kini = s.v[pos];
      const a = s.v.find((x) => x !== null) ?? null;
      return { s, kini, ubah: kini !== null && a !== null ? (ind.level ? (kini / a - 1) * 100 : kini - a) : null };
    })
    .sort((p, q) => (q.kini ?? -Infinity) - (p.kini ?? -Infinity));

  const tombol = "cursor-pointer rounded-full px-3 py-1.5 text-sm";
  const satuan = pakaiIndeks ? `${t("indeks", "index")}, ${ind.periode[0]} = 100` : ind.satuan;

  return (
    <div>
      <div class="mb-5 flex flex-wrap items-end gap-x-6 gap-y-4">
        <label class="block min-w-0 flex-1 basis-72">
          <span class="mb-1 block text-sm" style="color:var(--muted)">{t("Indikator", "Indicator")}</span>
          <select
            class="w-full rounded-sm px-3 py-2.5 text-base"
            style="background:var(--paper-raised);border:1px solid var(--rule);color:var(--ink)"
            value={idInd}
            onChange={(e) => {
              setIdInd(e.currentTarget.value);
              setPosisi(null);
            }}
          >
            {indikator.map((i) => (
              <option key={i.id} value={i.id}>{i.nama}</option>
            ))}
          </select>
        </label>
        {ind.level && (
          <label class="flex cursor-pointer items-center gap-2 py-2.5 text-sm">
            <input type="checkbox" checked={indeks} onChange={(e) => setIndeks(e.currentTarget.checked)} />
            {t("Samakan titik awal (indeks 100)", "Same starting point (index 100)")}
          </label>
        )}
      </div>

      <fieldset class="m-0 mb-6 border-0 p-0">
        <legend class="mb-2 p-0 text-sm" style="color:var(--muted)">{t("Wilayah", "Region")}</legend>
        <div class="flex flex-wrap gap-2">
          {wilayah.map((w) => {
            const aktif = dipilih.includes(w.id) && ada(w.id);
            return (
              <label
                key={w.id}
                class={tombol}
                style={`border:1px solid ${aktif ? WARNA[w.grup] : "var(--rule)"};
                  background:${aktif ? `color-mix(in srgb, ${WARNA[w.grup]} 13%, transparent)` : "transparent"};
                  color:${aktif ? "var(--ink)" : "var(--muted)"};
                  ${ada(w.id) ? "" : "opacity:.5;cursor:not-allowed"}`}
                title={ada(w.id) ? undefined : t("Tidak tersedia untuk indikator ini", "Not available for this indicator")}
              >
                <input
                  type="checkbox"
                  class="sr-table"
                  checked={aktif}
                  disabled={!ada(w.id)}
                  onChange={() => toggle(w.id)}
                />
                <span
                  aria-hidden="true"
                  class="mr-1.5 inline-block h-2.5 w-2.5 rounded-full"
                  style={`background:${WARNA[w.grup]};opacity:${aktif ? 1 : 0.35}`}
                />
                {w.nama}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div ref={wadah} class="jelajah-grafik">
        <p class="mt-0 mb-2 text-sm" style="color:var(--muted)">
          <b style="color:var(--ink)">{ind.nama}</b>, {satuan}
        </p>
        {seri.length === 0 ? (
          <p class="py-24 text-center" style="color:var(--muted)">{t("Pilih setidaknya satu wilayah.", "Choose at least one region.")}</p>
        ) : (
          <svg
            width={lebar}
            height={T}
            viewBox={`0 0 ${lebar} ${T}`}
            style="display:block;max-width:100%;touch-action:pan-y"
            aria-hidden="true"
            onPointerMove={geser}
            onPointerDown={geser}
          >
            {sumbu.map((v) => (
              <g key={v}>
                <line
                  x1={m.kiri} x2={lebar - m.kanan} y1={Y(v)} y2={Y(v)}
                  stroke={v === 0 ? "var(--muted)" : "var(--rule)"}
                />
                <text x={m.kiri - 8} y={Y(v) + 4} text-anchor="end" font-size="12" fill="var(--muted)">
                  {fmt(v, desSumbu)}
                </text>
              </g>
            ))}
            {tick.map(({ p, i }) => (
              <text
                key={p} x={X(i)} y={T - 8} font-size="12" fill="var(--muted)"
                text-anchor={sempit && i === n - 1 ? "end" : "middle"}
              >
                {p}
              </text>
            ))}
            <line x1={X(pos)} x2={X(pos)} y1={m.atas} y2={T - m.bawah} stroke="var(--muted)" stroke-dasharray="3,4" />
            {[...seri].reverse().map((s) => (
              <path
                key={s.id}
                d={jalur(s.v)}
                fill="none"
                stroke={WARNA[s.grup]}
                stroke-width={s.grup === "inti" || sorot === s.id ? 2.8 : 1.8}
                stroke-linejoin="round"
                opacity={sorot && sorot !== s.id ? 0.25 : 1}
              />
            ))}
            {[...seri].reverse().map((s) =>
              s.v[pos] === null ? null : (
                <circle
                  key={s.id} cx={X(pos)} cy={Y(s.v[pos]!)} r="4.5"
                  fill={WARNA[s.grup]} stroke="var(--paper)" stroke-width="2"
                  opacity={sorot && sorot !== s.id ? 0.25 : 1}
                />
              ),
            )}
            {!sempit &&
              label
                .filter(({ y, asal }) => Math.abs(y - asal) > 5)
                .map(({ s, y, asal }) => (
                  <line
                    key={s.id} x1={lebar - m.kanan + 6} y1={asal} x2={lebar - m.kanan + 22} y2={y}
                    stroke={WARNA[s.grup]} opacity={sorot && sorot !== s.id ? 0.15 : 0.55}
                  />
                ))}
            {!sempit &&
              label.map(({ s, y }) => (
                <text
                  key={s.id} x={lebar - m.kanan + 26} y={y + 4} font-size="13"
                  font-weight={s.grup === "inti" || sorot === s.id ? 600 : 400}
                  fill="var(--ink)" opacity={sorot && sorot !== s.id ? 0.35 : 1}
                  onPointerEnter={() => setSorot(s.id)} onPointerLeave={() => setSorot(null)}
                >
                  {s.nama}
                </text>
              ))}
          </svg>
        )}
      </div>

      <label class="mt-3 flex items-center gap-4 text-sm" style="color:var(--muted)">
        <span class="shrink-0">{t("Periode", "Period")}</span>
        <input
          type="range" min="0" max={n - 1} value={pos} class="min-w-0 flex-1"
          style="accent-color:var(--c-inti)"
          aria-valuetext={ind.periode[pos]}
          onInput={(e) => setPosisi(Number(e.currentTarget.value))}
        />
        <output class="tabular w-16 shrink-0 text-right font-semibold" style="color:var(--ink)">
          {ind.periode[pos]}
        </output>
      </label>

      {seri.length > 0 && (
        <table class="mt-6 w-full border-collapse text-sm">
          <caption class="sr-table">{`${ind.nama}, ${ind.periode[pos]}`}</caption>
          <thead>
            <tr style="border-bottom:1px solid var(--rule);color:var(--muted)">
              <th scope="col" class="py-2 pr-3 text-left font-medium">{t("Wilayah", "Region")}</th>
              <th scope="col" class="py-2 pr-3 text-right font-medium">{ind.periode[pos]}</th>
              <th scope="col" class="py-2 text-right font-medium">{t("Sejak", "Since")} {ind.periode[0]}</th>
            </tr>
          </thead>
          <tbody>
            {tabel.map(({ s, kini, ubah }) => (
              <tr
                key={s.id}
                style={`border-bottom:1px solid var(--rule);${sorot === s.id ? "background:var(--paper-raised)" : ""}`}
                onPointerEnter={() => setSorot(s.id)}
                onPointerLeave={() => setSorot(null)}
              >
                <th scope="row" class="py-2 pr-3 text-left" style={`font-weight:${s.grup === "inti" ? 600 : 400}`}>
                  <span
                    aria-hidden="true"
                    class="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                    style={`background:${WARNA[s.grup]}`}
                  />
                  {s.nama}
                </th>
                <td class="py-2 pr-3 text-right">{kini === null ? t("tidak ada data", "no data") : fmt(kini, des)}</td>
                <td class="py-2 text-right" style="color:var(--muted)">
                  {ubah === null
                    ? "–"
                    : `${ubah > 0 ? "+" : ""}${fmt(ubah, 1)}${ind.level ? "%" : t(" poin", " pts")}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {ind.catatan && (
        <p class="mt-4 mb-0 max-w-2xl text-sm leading-relaxed" style="color:var(--muted)">{ind.catatan}</p>
      )}

      <div class="mt-6 flex flex-wrap gap-3">
        <button type="button" class={tombol} style="border:1px solid var(--rule);color:var(--ink)" onClick={salin}>
          {tersalin ? t("Tautan tersalin", "Link copied") : t("Salin tautan tampilan ini", "Copy link to this view")}
        </button>
        <button
          type="button" class={tombol} style="border:1px solid var(--rule);color:var(--ink)"
          onClick={unduh} disabled={seri.length === 0}
        >
          {t("Unduh CSV", "Download CSV")}
        </button>
      </div>
    </div>
  );
}
