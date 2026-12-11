import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { Konstruksi, Kredit, Lonjakan, Momentum, Pembuka, Penutup, Peta, Rupiah } from "./adegan/semua";
import { FPS, KARTU_PENUTUP, W, jadwal } from "./tema";

const ADEGAN: Record<string, React.FC> = {
  pembuka: Pembuka,
  peta: Peta,
  lonjakan: Lonjakan,
  konstruksi: Konstruksi,
  rupiah: Rupiah,
  momentum: Momentum,
  penutup: Penutup,
};

/** Urutan dan panjang adegan diambil dari durasi narasi (lihat tema.ts). */
export const Video: React.FC = () => {
  const akhir = jadwal[jadwal.length - 1];
  return (
    <AbsoluteFill style={{ background: W.kertas }}>
      {jadwal.map((s) => {
        const Komponen = ADEGAN[s.id];
        return (
          <Sequence key={s.id} from={s.mulai} durationInFrames={s.panjang} name={s.id}>
            <Komponen />
          </Sequence>
        );
      })}
      <Sequence from={akhir.mulai + akhir.panjang} durationInFrames={KARTU_PENUTUP * FPS} name="kredit">
        <Kredit />
      </Sequence>
    </AbsoluteFill>
  );
};
