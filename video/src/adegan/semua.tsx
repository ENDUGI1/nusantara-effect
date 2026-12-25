/**
 * Ketujuh adegan + kartu penutup.
 *
 * Setiap animasi dipicu oleh saatKata(segmen, kata): angka muncul tepat saat
 * narator menyebutnya. Kalau suara dibuat ulang dengan tempo berbeda, animasi
 * ikut bergeser sendiri -- tidak ada detik yang diketik tangan.
 */
import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { geoMercator, geoPath } from "d3-geo";
import data from "../data.json";
import kaltim from "../kaltim.json";
import { Adegan, Label, progres } from "../Adegan";
import { F, FPS, W, angka, saatKata, segmen, t as tr } from "../tema";

const LEBAR = 1920;
const TINGGI = 1080;

// ===================== 1. PEMBUKA =====================

const CITRA: React.CSSProperties = { position: "absolute", width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 42%" };

export const Pembuka: React.FC = () => {
  const f = useCurrentFrame();
  const s = segmen("pembuka");
  const zum = interpolate(f, [0, s.panjang], [1.08, 1]);
  const sapu = interpolate(f, [22, 100], [100, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (x) => x * x * (3 - 2 * x),
  });
  const judul = progres(f, 8, 40);
  const tanya = progres(f, saatKata("pembuka", tr("Apa", "What")), saatKata("pembuka", tr("Apa", "What")) + 20);
  return (
    <Adegan id="pembuka" gelap>
      {/* Lokasi yang sama dari satelit: 2021, lalu tersapu menjadi 2026. */}
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `scale(${zum})` }}>
          <Img src={staticFile("foto/satelit-2026.webp")} style={CITRA} />
          <Img src={staticFile("foto/satelit-2021.webp")} style={{ ...CITRA, clipPath: `inset(0 ${100 - sapu}% 0 0)` }} />
          <div style={{ position: "absolute", top: 0, bottom: 0, left: `${sapu}%`, width: 5, background: "#fff", opacity: sapu > 0.5 ? 1 : 0 }} />
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(to top, rgba(12,42,32,.97) 0%, rgba(12,42,32,.88) 40%, rgba(12,42,32,.25) 72%, rgba(12,42,32,0) 100%)",
          }}
        />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 140, top: 70, fontFamily: F.display, fontWeight: 700, fontSize: 76, letterSpacing: -3, color: "#fff", textShadow: "0 2px 24px rgba(6,24,17,.8)" }}>
        {sapu > 50 ? 2021 : 2026}
      </div>
      <div style={{ position: "absolute", left: 140, right: 140, bottom: 250 }}>
        <div
          style={{
            fontFamily: F.display,
            fontWeight: 700,
            letterSpacing: -7,
            fontSize: 150,
            lineHeight: 1,
            color: "#eef4f0",
            marginTop: 24,
            opacity: judul,
            transform: `translateY(${(1 - judul) * 30}px)`,
          }}
        >
          {tr("Efek Nusantara", "The Nusantara Effect")}
        </div>
        <div
          style={{
            fontFamily: F.teks,
            fontSize: 44,
            color: "#c9d8cf",
            marginTop: 28,
            opacity: tanya,
            transform: `translateY(${(1 - tanya) * 20}px)`,
          }}
        >
          {tr("Dampak pembangunan IKN pada ekonomi Kalimantan Timur", "Indonesia’s new capital and the economy around it")}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          right: 40,
          top: 30,
          fontFamily: F.teks,
          fontSize: 20,
          color: "rgba(238,244,240,.85)",
        }}
      >
        {tr("Memuat data Copernicus Sentinel 2021 dan 2026 yang diolah", "Contains modified Copernicus Sentinel data 2021 and 2026")}
      </div>
    </Adegan>
  );
};

// ===================== 2. PETA =====================

type Fitur = { properties: { id: string; nama: string }; geometry: unknown };
const fitur = (kaltim as { features: Fitur[] }).features;
const PPU = "6409";

export const Peta: React.FC = () => {
  const f = useCurrentFrame();
  const proyeksi = geoMercator().fitSize([820, 860], kaltim as never);
  const jalur = geoPath(proyeksi);
  const nyala = progres(f, saatKata("peta", "Penajam"), saatKata("peta", "Penajam") + 18);
  const angkaMuncul = progres(f, saatKata("peta", tr("0,28", "0.28")), saatKata("peta", tr("0,28", "0.28")) + 15);
  const peta = progres(f, 0, 30);

  const campur = (a: string, b: string, t: number) => {
    const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
    const [ra, ga, ba] = h(a);
    const [rb, gb, bb] = h(b);
    return `rgb(${ra + (rb - ra) * t},${ga + (gb - ga) * t},${ba + (bb - ba) * t})`;
  };

  return (
    <Adegan id="peta">
      <svg width={LEBAR} height={TINGGI} style={{ position: "absolute", inset: 0 }}>
        <g transform="translate(200,80)" opacity={peta}>
          {fitur.map((ft) => {
            const ini = ft.properties.id === PPU;
            return (
              <path
                key={ft.properties.id}
                d={jalur(ft as never) ?? ""}
                fill={ini ? campur(W.netral, W.inti, nyala) : W.netral}
                stroke={W.kertas}
                strokeWidth={1.5}
              />
            );
          })}
        </g>
      </svg>
      <div style={{ position: "absolute", left: 1120, top: 300, width: 680 }}>
        <Label style={{ opacity: nyala }}>Penajam Paser Utara</Label>
        <div
          style={{
            fontFamily: F.teks,
            fontSize: 30,
            color: W.redup,
            marginTop: 30,
            opacity: angkaMuncul,
          }}
        >
          {tr("pertumbuhan ekonomi per tahun, 2015–2021", "average economic growth per year, 2015–2021")}
        </div>
        <div
          style={{
            fontFamily: F.display,
            fontWeight: 600,
            fontSize: 200,
            lineHeight: 1,
            color: W.tinta,
            marginTop: 8,
            opacity: angkaMuncul,
            transform: `translateY(${(1 - angkaMuncul) * 24}px)`,
          }}
        >
          {angka(data.lajuPra, 2)}%
        </div>
      </div>
    </Adegan>
  );
};

// ===================== 3. LONJAKAN =====================

export const Lonjakan: React.FC = () => {
  const f = useCurrentFrame();
  const x0 = 220;
  const x1 = 1700;
  const maks = 25;
  const sx = (v: number) => x0 + (Math.max(-2, Math.min(maks, v)) / maks) * (x1 - x0);
  const y = 520;

  const tPPU = progres(f, saatKata("lonjakan", tr("melonjak", "jumped")), saatKata("lonjakan", tr("persen", "percent")) + 6);
  const tLain = progres(f, saatKata("lonjakan", tr("Sembilan", "nine")), saatKata("lonjakan", tr("lainnya", "cities")) + 6);
  const tGaris = progres(f, saatKata("lonjakan", tr("10,2", "10.2")), saatKata("lonjakan", tr("10,2", "10.2")) + 15);
  const muncul = progres(f, 0, 25);

  const ppu = data.wilayahPasca.find((w) => w.id === PPU)!;
  const nilaiPPU = ppu.pra + (ppu.pasca - ppu.pra) * tPPU;

  return (
    <Adegan id="lonjakan">
      <div style={{ position: "absolute", left: x0, top: 150 }}>
        <Label>{tr("Rata-rata pertumbuhan per tahun, sesudah 2022", "Average growth per year since 2022")}</Label>
        <div style={{ fontFamily: F.teks, fontSize: 30, color: W.redup, marginTop: 14 }}>
          {tr("tiap titik satu kabupaten/kota · bergerak dari rata-rata 2015–2021", "each dot is one regency or city · moving from its 2015–2021 average")}
        </div>
      </div>
      <svg width={LEBAR} height={TINGGI} style={{ position: "absolute", inset: 0, opacity: muncul }}>
        <line x1={x0} x2={x1} y1={y} y2={y} stroke={W.garis} strokeWidth={2} />
        {[0, 5, 10, 15, 20, 25].map((v) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={y - 8} y2={y + 8} stroke={W.garis} strokeWidth={2} />
            <text x={sx(v)} y={y + 52} textAnchor="middle" fontFamily={F.teks} fontSize={26} fill={W.redup}>
              {v}%
            </text>
          </g>
        ))}
        {/* garis acuan: laju TAHUNAN tertinggi daerah lain -- ukuran berbeda dari titik
            (rata-rata), jadi labelnya menyebut itu terang-terangan */}
        <g opacity={tGaris}>
          <line
            x1={sx(data.lajuLainMaks)}
            x2={sx(data.lajuLainMaks)}
            y1={y - 170}
            y2={y + 20}
            stroke={W.redup}
            strokeDasharray="6 8"
            strokeWidth={2}
          />
          <text x={sx(data.lajuLainMaks) + 12} y={y - 150} fontFamily={F.teks} fontSize={24} fill={W.redup}>
            {`${tr("tahun terbaik daerah lain", "best single year elsewhere")}: ${angka(data.lajuLainMaks, 1)}%`}
          </text>
        </g>
        {data.wilayahPasca
          .filter((w) => w.id !== PPU)
          .map((w) => {
            const v = w.pra + (w.pasca - w.pra) * tLain;
            return (
              <circle
                key={w.id}
                cx={sx(v)}
                cy={y}
                r={16}
                fill={w.grup.startsWith("perlakuan") ? W.ring : W.kontrol}
                fillOpacity={0.75}
                stroke={W.kertas}
                strokeWidth={2}
              />
            );
          })}
        <circle cx={sx(nilaiPPU)} cy={y} r={26} fill={W.inti} stroke={W.kertas} strokeWidth={3} />
        <text
          x={sx(nilaiPPU)}
          y={y - 56}
          textAnchor="middle"
          fontFamily={F.display}
          fontWeight={600}
          fontSize={72}
          fill={W.inti}
        >
          {angka(nilaiPPU, 1)}%
        </text>
        <text
          x={sx(nilaiPPU)}
          y={y + 100}
          textAnchor="middle"
          fontFamily={F.teks}
          fontWeight={600}
          fontSize={28}
          fill={W.inti}
        >
          Penajam Paser Utara
        </text>
      </svg>
    </Adegan>
  );
};

// ===================== grafik garis bersama =====================

type Titik = { x: number; y: number };
const jalurGaris = (t: Titik[]) => t.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join("");

// ===================== 4. KONSTRUKSI =====================

export const Konstruksi: React.FC = () => {
  const f = useCurrentFrame();
  const x0 = 260;
  const x1 = 1560;
  const yb = 860;
  const yt = 230;
  const tahun = data.konstruksi.map((d) => d.tahun);
  const tMin = Math.min(...tahun);
  const tMaks = Math.max(...tahun);
  const sx = (t: number) => x0 + ((t - tMin) / (tMaks - tMin)) * (x1 - x0);
  const sy = (v: number) => yb - (v / 60) * (yb - yt);

  const pra = data.konstruksi.filter((d) => d.tahun <= 2021).map((d) => ({ x: sx(d.tahun), y: sy(d.nilai) }));
  const pasca = data.konstruksi.filter((d) => d.tahun >= 2021).map((d) => ({ x: sx(d.tahun), y: sy(d.nilai) }));

  const gPra = progres(f, saatKata("konstruksi", tr("Porsi", "Construction's")), saatKata("konstruksi", tr("dari", "from"), 1));
  const gPasca = progres(f, saatKata("konstruksi", tr("menjadi", "to")), saatKata("konstruksi", tr("pada", "in")) + 8);
  const sumbu = progres(f, 0, 25);
  const puncak = data.puncak;
  const nilaiPuncak = 15 + (puncak.nilai - 15) * gPasca;

  return (
    <Adegan id="konstruksi">
      <div style={{ position: "absolute", left: x0, top: 110 }}>
        <Label>{tr("Porsi konstruksi dalam ekonomi Penajam Paser Utara", "Construction’s share of the Penajam Paser Utara economy")}</Label>
      </div>
      <svg width={LEBAR} height={TINGGI} style={{ position: "absolute", inset: 0 }}>
        <g opacity={sumbu}>
          {[0, 10, 20, 30, 40, 50, 60].map((v) => (
            <g key={v}>
              <line x1={x0} x2={x1} y1={sy(v)} y2={sy(v)} stroke={W.garis} strokeWidth={1.5} />
              <text x={x0 - 18} y={sy(v) + 9} textAnchor="end" fontFamily={F.teks} fontSize={26} fill={W.redup}>
                {v}%
              </text>
            </g>
          ))}
          {tahun
            .filter((t) => t % 2 === 1 || t === tMaks)
            .map((t) => (
              <text key={t} x={sx(t)} y={yb + 46} textAnchor="middle" fontFamily={F.teks} fontSize={26} fill={W.redup}>
                {t}
              </text>
            ))}
          <line x1={sx(2022)} x2={sx(2022)} y1={yt - 10} y2={yb} stroke={W.redup} strokeDasharray="6 8" strokeWidth={2} />
          {/* label di KIRI garis: sisi kanan atas dipakai angka puncak 52,5% */}
          <text x={sx(2022) - 14} y={yt + 14} textAnchor="end" fontFamily={F.teks} fontSize={24} fill={W.redup}>
            {tr("UU IKN disahkan", "Capital city law passed")}
          </text>
        </g>
        <path d={jalurGaris(pra)} fill="none" stroke={W.inti} strokeWidth={6} pathLength={1}
          strokeDasharray={1} strokeDashoffset={1 - gPra} strokeLinecap="round" />
        <path d={jalurGaris(pasca)} fill="none" stroke={W.inti} strokeWidth={6} pathLength={1}
          strokeDasharray={1} strokeDashoffset={1 - gPasca} strokeLinecap="round" />
        <g opacity={gPasca}>
          <circle cx={sx(puncak.tahun)} cy={sy(puncak.nilai)} r={11} fill={W.inti} />
          <text x={sx(puncak.tahun)} y={sy(puncak.nilai) - 32} textAnchor="middle" fontFamily={F.display}
            fontWeight={600} fontSize={64} fill={W.inti}>
            {angka(nilaiPuncak, 1)}%
          </text>
        </g>
      </svg>
    </Adegan>
  );
};

// ===================== 5. RUPIAH =====================

export const Rupiah: React.FC = () => {
  const f = useCurrentFrame();
  const maks = Math.max(data.tambahKonstruksi, data.tambahLain);
  const lebar = 1300;
  const tK = progres(f, saatKata("rupiah", tr("konstruksi", "construction")), saatKata("rupiah", tr("triliun", "trillion")) + 10);
  const tL = progres(f, saatKata("rupiah", tr("Enam", "sixteen")), saatKata("rupiah", tr("triliun", "trillion"), 1) + 10);
  const baris = [
    { label: tr("Konstruksi", "Construction"), nilai: data.tambahKonstruksi, warna: W.inti, t: tK },
    { label: `${data.jumlahSektorLain} ${tr("lapangan usaha lain, digabung", "other sectors, combined")}`, nilai: data.tambahLain, warna: W.ring, t: tL },
  ];
  return (
    <Adegan id="rupiah">
      <div style={{ position: "absolute", left: 260, top: 200, width: lebar }}>
        <Label>{`${tr("Tambahan nilai ekonomi Penajam Paser Utara", "Output added in Penajam Paser Utara")}, 2021–${data.tahunAkhirRiil}`}</Label>
        <div style={{ fontFamily: F.teks, fontSize: 28, color: W.redup, marginTop: 12 }}>
          {tr("harga konstan, sehingga kenaikan harga tidak ikut terhitung", "constant prices, so inflation is not counted")}
        </div>
        {baris.map((b) => (
          <div key={b.label} style={{ marginTop: 80, opacity: Math.min(1, b.t * 3) }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontFamily: F.teks, fontSize: 34, color: W.tinta }}>{b.label}</span>
              <span style={{ fontFamily: F.display, fontWeight: 600, fontSize: 64, color: b.warna }}>
                +Rp{angka((b.nilai / 1000) * b.t, 2)} {tr("triliun", "trillion")}
              </span>
            </div>
            <div style={{ height: 70, background: "rgba(221,212,198,.55)", marginTop: 14 }}>
              <div style={{ height: "100%", width: `${(b.nilai / maks) * 100 * b.t}%`, background: b.warna }} />
            </div>
          </div>
        ))}
      </div>
    </Adegan>
  );
};

// ===================== 6. MOMENTUM =====================

export const Momentum: React.FC = () => {
  const f = useCurrentFrame();
  const x0 = 260;
  const x1 = 1560;
  const yb = 840;
  const yt = 230;
  /* Adegan ini menceritakan 2025 ("di akhir tahun yang sama, tinggal 0,2
     persen"), jadi garisnya berhenti di akhir 2025. Kalau tidak, garis akan
     naik lagi ke 2026 tepat saat narator menyebut angka terendah. Pemulihan
     2026 diceritakan di adegan penutup. */
  const yoy = data.yoy.filter((d) => d.t <= data.akhir2025.t);
  const tMin = yoy[0].t;
  const tMaks = yoy[yoy.length - 1].t;
  const sx = (t: number) => x0 + ((t - tMin) / (tMaks - tMin)) * (x1 - x0);
  const sy = (v: number) => yb - (v / 50) * (yb - yt);
  const titik = yoy.map((d) => ({ x: sx(d.t), y: sy(d.nilai) }));

  const gambar = progres(f, 10, saatKata("momentum", tr("berhenti", "stopped")) + 20);
  const tAwal = progres(f, saatKata("momentum", tr("awal", "early")), saatKata("momentum", tr("awal", "early")) + 15);
  const tAkhir = progres(f, saatKata("momentum", tr("0,2", "0.2")), saatKata("momentum", tr("0,2", "0.2")) + 15);
  const a = data.awal2025;
  const z = data.akhir2025;
  const tahun = [...new Set(yoy.map((d) => d.tahun))];

  return (
    <Adegan id="momentum">
      <div style={{ position: "absolute", left: x0, top: 110 }}>
        <Label>{tr("Pertumbuhan ekonomi PPU per triwulan", "Quarterly growth, Penajam Paser Utara")}</Label>
        <div style={{ fontFamily: F.teks, fontSize: 28, color: W.redup, marginTop: 12 }}>
          {tr("dibanding triwulan yang sama tahun sebelumnya", "compared with the same quarter a year earlier")}
        </div>
      </div>
      <svg width={LEBAR} height={TINGGI} style={{ position: "absolute", inset: 0 }}>
        {[0, 10, 20, 30, 40, 50].map((v) => (
          <g key={v}>
            <line x1={x0} x2={x1} y1={sy(v)} y2={sy(v)} stroke={W.garis} strokeWidth={1.5} />
            <text x={x0 - 18} y={sy(v) + 9} textAnchor="end" fontFamily={F.teks} fontSize={26} fill={W.redup}>
              {v}%
            </text>
          </g>
        ))}
        {tahun.map((t) => (
          <text key={t} x={sx(t)} y={yb + 46} textAnchor="middle" fontFamily={F.teks} fontSize={26} fill={W.redup}>
            {t}
          </text>
        ))}
        <path d={jalurGaris(titik)} fill="none" stroke={W.inti} strokeWidth={6} pathLength={1}
          strokeDasharray={1} strokeDashoffset={1 - gambar} strokeLinejoin="round" strokeLinecap="round" />
        <g opacity={tAwal}>
          <circle cx={sx(a.t)} cy={sy(a.nilai)} r={12} fill={W.inti} />
          <text x={sx(a.t)} y={sy(a.nilai) - 30} textAnchor="middle" fontFamily={F.display} fontWeight={600}
            fontSize={56} fill={W.inti}>{angka(a.nilai, 1)}%</text>
          <text x={sx(a.t)} y={sy(a.nilai) - 92} textAnchor="middle" fontFamily={F.teks} fontSize={24}
            fill={W.redup}>{a.label}</text>
        </g>
        {/* label di KIRI titik: di kanannya garis naik lagi ke triwulan berikutnya */}
        <g opacity={tAkhir}>
          <circle cx={sx(z.t)} cy={sy(z.nilai)} r={12} fill={W.inti} />
          <text x={sx(z.t) - 26} y={sy(z.nilai) - 46 - 30} textAnchor="end" fontFamily={F.display} fontWeight={600}
            fontSize={56} fill={W.inti}>{angka(z.nilai, 1)}%</text>
          <text x={sx(z.t) - 26} y={sy(z.nilai) - 46 - 92} textAnchor="end" fontFamily={F.teks} fontSize={24}
            fill={W.redup}>{z.label}</text>
        </g>
      </svg>
    </Adegan>
  );
};

// ===================== 7. PENUTUP =====================

export const Penutup: React.FC = () => {
  const f = useCurrentFrame();
  const x0 = 260;
  const x1 = 1560;
  const yb = 760;
  const yt = 300;
  const lv = data.level;
  const tMin = lv[0].t;
  const tMaks = lv[lv.length - 1].t;
  const vMaks = Math.max(...lv.map((d) => d.nilai)) * 1.1;
  const sx = (t: number) => x0 + ((t - tMin) / (tMaks - tMin)) * (x1 - x0);
  const sy = (v: number) => yb - (v / vMaks) * (yb - yt);
  const titik = lv.map((d) => ({ x: sx(d.t), y: sy(d.nilai) }));
  const area = `${jalurGaris(titik)}L${x1},${yb}L${x0},${yb}Z`;

  /* Narasi baru (data 2026 Q3): "mendatar ... tumbuh lagi ... tertinggi".
     Narasi lama, kalau data belum pulih: "... berhenti bertambah". */
  const akhirGambar = data.naikLagi ? saatKata("penutup", tr("persen", "percent")) : saatKata("penutup", tr("bertambah", "leveled"));
  const gambar = progres(f, 10, akhirGambar + 10);
  const rekor = data.naikLagi && data.levelRekor
    ? progres(f, saatKata("penutup", tr("Nilainya", "output")), saatKata("penutup", tr("Nilainya", "output")) + 15)
    : 0;
  const ujung = lv[lv.length - 1];
  const redup = interpolate(
    f,
    [saatKata("penutup", tr("Pertanyaannya", "question")) - 10, saatKata("penutup", tr("Pertanyaannya", "question")) + 10],
    [1, 0.18],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const tanya = progres(f, saatKata("penutup", tr("Pertanyaannya", "question")), saatKata("penutup", tr("Pertanyaannya", "question")) + 20);

  return (
    <Adegan id="penutup">
      <div style={{ opacity: redup }}>
        <div style={{ position: "absolute", left: x0, top: 170 }}>
          <Label>{tr("Nilai ekonomi PPU per triwulan (harga konstan)", "Quarterly output, Penajam Paser Utara (constant prices)")}</Label>
        </div>
        <svg width={LEBAR} height={TINGGI} style={{ position: "absolute", inset: 0 }}>
          <path d={area} fill={W.inti} fillOpacity={0.12 * gambar} />
          <path d={jalurGaris(titik)} fill="none" stroke={W.inti} strokeWidth={6} pathLength={1}
            strokeDasharray={1} strokeDashoffset={1 - gambar} strokeLinejoin="round" />
          <line x1={x0} x2={x1} y1={yb} y2={yb} stroke={W.garis} strokeWidth={2} />
          {/* label di KIRI titik: titiknya ada di tepi kanan grafik */}
          <g opacity={rekor}>
            <circle cx={sx(ujung.t)} cy={sy(ujung.nilai)} r={12} fill={W.inti} />
            <text x={sx(ujung.t) - 26} y={sy(ujung.nilai) - 30} textAnchor="end" fontFamily={F.display}
              fontWeight={600} fontSize={52} fill={W.inti}>{tr("tertinggi", "record high")}</text>
            <text x={sx(ujung.t) - 26} y={sy(ujung.nilai) - 90} textAnchor="end" fontFamily={F.teks}
              fontSize={24} fill={W.redup}>{ujung.label}</text>
          </g>
          {[...new Set(lv.map((d) => d.tahun))].map((t) => (
            <text key={t} x={sx(t)} y={yb + 46} textAnchor="middle" fontFamily={F.teks} fontSize={26} fill={W.redup}>
              {t}
            </text>
          ))}
        </svg>
      </div>
      <div
        style={{
          position: "absolute",
          left: 160,
          right: 160,
          top: 380,
          textAlign: "center",
          fontFamily: F.display,
          fontWeight: 600,
          fontSize: 92,
          lineHeight: 1.12,
          color: W.tinta,
          opacity: tanya,
          transform: `translateY(${(1 - tanya) * 24}px)`,
        }}
      >
        {tr("Apakah ukuran barunya bertahan setelah proyeknya selesai?", "Will its new size last once the building is done?")}
      </div>
    </Adegan>
  );
};

// ===================== KARTU PENUTUP (tanpa narasi) =====================

export const Kredit: React.FC = () => {
  const f = useCurrentFrame();
  const muncul = progres(f, 0, 20);
  const baris = (teks: string, ukuran = 30, warna = W.redup) => (
    <div style={{ fontFamily: F.teks, fontSize: ukuran, color: warna, marginTop: 18 }}>{teks}</div>
  );
  return (
    <AbsoluteFill style={{ background: W.kertas, justifyContent: "center", alignItems: "center", opacity: muncul }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontFamily: F.display, fontWeight: 700, letterSpacing: -5, fontSize: 110, color: W.tinta }}>{tr("Efek Nusantara", "The Nusantara Effect")}</div>
        {baris(tr("Analisis deskriptif, bukan bukti sebab-akibat. Metode dan keterbatasannya ada di situs.", "Descriptive analysis, not proof of cause. Methods and limits are on the website."), 32, W.tinta)}
        <div style={{ height: 40 }} />
        {baris(tr("Sumber data: Badan Pusat Statistik", "Data: BPS-Statistics Indonesia"))}
        {baris(tr("Citra satelit: data Copernicus Sentinel 2021 dan 2026 yang diolah. Batas wilayah: geoBoundaries (CC BY 3.0 IGO)", "Satellite images: modified Copernicus Sentinel data 2021 and 2026. Boundaries: geoBoundaries (CC BY 3.0 IGO)"))}
        {baris(tr("Narasi: suara sintetis", "Narration: synthetic voice"))}
        <div style={{ fontFamily: F.teks, fontSize: 28, color: W.inti, marginTop: 46 }}>
          github.com/ENDUGI1/nusantara-effect
        </div>
      </div>
    </AbsoluteFill>
  );
};

// dipakai Video.tsx untuk durasi kartu penutup
export const DETIK_KREDIT = FPS;
