/**
 * Pembungkus tiap adegan: latar, transisi masuk/keluar, suara narasi, dan teks
 * terjemahan kata demi kata.
 *
 * Teks terjemahan bukan hiasan: sebagian besar video di media sosial diputar
 * tanpa suara, dan tanpa teks videonya tidak bisa dipahami sama sekali.
 */
import React from "react";
import { AbsoluteFill, Audio, Sequence, getInputProps, interpolate, staticFile, useCurrentFrame } from "remotion";
import { EN, F, FPS, JEDA_DEPAN, W, segmen } from "./tema";

const TRANSISI = 12; // frame

/**
 * Kelompokkan kata jadi baris teks terjemahan. Putus di akhir kalimat; kalimat
 * panjang dipotong di koma terdekat setelah 7 kata, dan baru dipaksa putus di
 * 13 kata. (Memotong rata tiap 8 kata menyisakan potongan janggal seperti
 * "dalam setahun." sendirian di layar.)
 */
function baris(kata: [string, number, number][]) {
  const out: [string, number, number][][] = [];
  let kini: [string, number, number][] = [];
  for (const k of kata) {
    if (k[0] === "—") continue;
    kini.push(k);
    const akhir = /[.?!:]$/.test(k[0]);
    const koma = /,$/.test(k[0]) && kini.length >= 7;
    if (akhir || koma || kini.length >= 13) {
      out.push(kini);
      kini = [];
    }
  }
  if (kini.length) out.push(kini);
  return out;
}

const Terjemahan: React.FC<{ id: string; gelap: boolean }> = ({ id, gelap }) => {
  const frame = useCurrentFrame();
  const detik = frame / FPS - JEDA_DEPAN;
  const s = segmen(id);
  const semua = baris(s.kata);
  // baris aktif: baris terakhir yang kata pertamanya sudah mulai diucapkan
  let i = semua.findIndex((b, n) => detik < (semua[n + 1]?.[0][1] ?? Infinity));
  if (i < 0) i = semua.length - 1;
  const b = semua[i];
  if (!b || detik < b[0][1] - 0.15) return null;
  const akhirBaris = b[b.length - 1][2];
  const pudar = interpolate(detik, [akhirBaris + 0.6, akhirBaris + 0.9], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const terang = gelap ? "#fffaf1" : W.tinta;
  const samar = gelap ? "rgba(255,250,241,0.38)" : "rgba(23,20,15,0.3)";

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 70,
        display: "flex",
        justifyContent: "center",
        opacity: i === semua.length - 1 ? pudar : 1,
      }}
    >
      <div
        style={{
          maxWidth: 1500,
          padding: "14px 28px",
          borderRadius: 6,
          background: gelap ? "rgba(17,13,9,0.55)" : "rgba(247,243,236,0.86)",
          fontFamily: F.teks,
          fontSize: 40,
          fontWeight: 500,
          lineHeight: 1.35,
          textAlign: "center",
        }}
      >
        {b.map((k, n) => (
          <span key={n} style={{ color: detik >= k[1] ? terang : samar }}>
            {k[0].replace(/…$/, "")}{" "}
          </span>
        ))}
      </div>
    </div>
  );
};

export const Adegan: React.FC<{
  id: string;
  gelap?: boolean;
  children: React.ReactNode;
}> = ({ id, gelap = false, children }) => {
  const frame = useCurrentFrame();
  const s = segmen(id);
  const opasitas = interpolate(
    frame,
    [0, TRANSISI, s.panjang - TRANSISI, s.panjang],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  return (
    <AbsoluteFill style={{ background: gelap ? W.malam : W.kertas }}>
      <AbsoluteFill style={{ opacity: opasitas }}>{children}</AbsoluteFill>
      <Sequence from={Math.round(JEDA_DEPAN * FPS)} layout="none">
        <Audio src={staticFile(`narasi/${EN ? "en/" : ""}${id}.mp3`)} />
      </Sequence>
      {/* `--props='{"tanpaTeks":true}'` untuk sampul: gambar sampul tidak boleh
          memuat sepotong kalimat terjemahan */}
      {!getInputProps().tanpaTeks && <Terjemahan id={id} gelap={gelap} />}
    </AbsoluteFill>
  );
};

/** Animasi 0->1 antara dua frame, dengan perlambatan di ujung. */
export const progres = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });

export const Label: React.FC<{ children: React.ReactNode; warna?: string; style?: React.CSSProperties }> = ({
  children,
  warna = W.inti,
  style,
}) => (
  <div
    style={{
      fontFamily: F.mono,
      fontSize: 24,
      letterSpacing: 4,
      textTransform: "uppercase",
      color: warna,
      ...style,
    }}
  >
    {children}
  </div>
);
