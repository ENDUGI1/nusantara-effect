/**
 * Satu-satunya bagian interaktif di situs ini.
 *
 * Klaim DiD berdiri di atas pilihan kelompok kontrol, jadi pembaca skeptis
 * berhak menukarnya dan melihat apakah temuannya bertahan. Ini interaktivitas
 * sebagai alat verifikasi, bukan alat jelajah -- karena itu cuma ada di sini,
 * bukan di seluruh grafik.
 */
import { useMemo, useState } from "preact/hooks";
import { buatFormat } from "../lib/format";

export type Wilayah = {
  id: string;
  nama: string;
  pra: number;
  pasca: number;
  selisih: number;
};

type Props = {
  kontrol: Wilayah[];
  perlakuan: Wilayah;
  /** rentang DiD dari SELURUH kombinasi kontrol, dihitung saat build */
  min: number;
  max: number;
  en: boolean;
};

export default function UjiKontrol({ kontrol, perlakuan, min, max, en }: Props) {
  const fmt = buatFormat(en).angkaBertanda;
  const t = (id: string, inggris: string) => (en ? inggris : id);
  const [dipilih, setDipilih] = useState<string[]>(kontrol.map((k) => k.id));

  const { did, rata } = useMemo(() => {
    const aktif = kontrol.filter((k) => dipilih.includes(k.id));
    if (!aktif.length) return { did: null, rata: null };
    const rata = aktif.reduce((s, k) => s + k.selisih, 0) / aktif.length;
    return { did: perlakuan.selisih - rata, rata };
  }, [dipilih, kontrol, perlakuan]);

  const toggle = (id: string) =>
    setDipilih((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  return (
    <div
      class="my-12 rounded-sm p-6 md:p-8"
      style="background:var(--paper-raised);border:1px solid var(--rule)"
    >
      <h3 class="m-0 mb-1 text-xl">{t("Uji sendiri pilihan pembandingnya", "Test the choice of comparison yourself")}</h3>
      <p class="mt-0 mb-6 max-w-xl text-sm leading-relaxed" style="color:var(--muted)">
        {en ? (<>The result above compares against six regencies and cities outside the capital’s neighborhood. Take any of them out and the figure is recalculated on the spot.</>) : (<>Hasil di atas memakai enam kabupaten/kota non-penyangga sebagai pembanding.
        Coba keluarkan mana pun — angkanya dihitung ulang seketika.</>)}
      </p>

      <fieldset class="m-0 mb-6 border-0 p-0">
        <legend class="sr-table">{t("Pilih wilayah pembanding", "Choose comparison regions")}</legend>
        <div class="flex flex-wrap gap-2">
          {kontrol.map((k) => {
            const aktif = dipilih.includes(k.id);
            return (
              <label
                key={k.id}
                class="cursor-pointer rounded-full px-3 py-1.5 text-sm transition-colors"
                style={`border:1px solid ${aktif ? "var(--c-kontrol)" : "var(--rule)"};
                        background:${aktif ? "color-mix(in srgb, var(--c-kontrol) 16%, transparent)" : "transparent"};
                        color:${aktif ? "var(--ink)" : "var(--muted)"}`}
              >
                <input
                  type="checkbox"
                  class="sr-table"
                  checked={aktif}
                  onChange={() => toggle(k.id)}
                />
                {k.nama}
                <span class="ml-2 tabular text-xs" style="color:var(--muted)">
                  {fmt(k.selisih)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div class="grid gap-6 sm:grid-cols-3">
        <div>
          <div class="tabular font-[family-name:var(--font-display)] text-2xl">
            {fmt(perlakuan.selisih)}
          </div>
          <div class="mt-1 text-sm" style="color:var(--muted)">
            Penajam Paser Utara
          </div>
        </div>
        <div>
          <div class="tabular font-[family-name:var(--font-display)] text-2xl">
            {rata === null ? "—" : fmt(rata)}
          </div>
          <div class="mt-1 text-sm" style="color:var(--muted)">
            {en ? (<>comparison average ({dipilih.length} {dipilih.length === 1 ? "region" : "regions"})</>) : (<>rata-rata pembanding ({dipilih.length} wilayah)</>)}
          </div>
        </div>
        <div>
          <div
            class="tabular font-[family-name:var(--font-display)] text-2xl"
            style="color:var(--c-inti)"
            aria-live="polite"
          >
            {did === null ? "—" : `${fmt(did)} ${t("pp", "pts")}`}
          </div>
          <div class="mt-1 text-sm" style="color:var(--muted)">
            {t("selisih setelah dikurangi pembanding", "difference after subtracting the comparison")}
          </div>
        </div>
      </div>

      <p class="mt-6 mb-0 text-sm leading-relaxed" style="color:var(--muted)">
        {did === null ? (
          t("Pilih setidaknya satu wilayah pembanding.", "Choose at least one comparison region.")
        ) : en ? (
          <>
            Across all {2 ** kontrol.length - 1} possible combinations of comparison regions,
            the difference ranges from <b style="color:var(--ink)">{fmt(min)}</b> to{" "}
            <b style="color:var(--ink)">{fmt(max)}</b> percentage points. The finding does not
            hinge on any particular choice of comparison.
          </>
        ) : (
          <>
            Dari seluruh {2 ** kontrol.length - 1} kombinasi pembanding yang mungkin,
            selisihnya berkisar antara <b style="color:var(--ink)">{fmt(min)}</b> dan{" "}
            <b style="color:var(--ink)">{fmt(max)}</b> poin persen. Temuannya tidak
            bergantung pada pilihan pembanding tertentu.
          </>
        )}
      </p>
    </div>
  );
}
