# The Nusantara Effect

*[Baca dalam bahasa Indonesia](README.id.md)*

Indonesia is building a new capital city, Nusantara, in a small regency on Borneo.
What happened to the economy around it? This project answers that with official
statistics, a set of tests meant to break its own finding, and a website that shows
the results in English and Indonesian.

**[Read the story](https://nusantara-effect.vercel.app/en)** ·
[Try to break it](https://nusantara-effect.vercel.app/en/stress-test) ·
[Explore the data](https://nusantara-effect.vercel.app/en/explore) ·
[Methods and limits](https://nusantara-effect.vercel.app/en/data)

[![Home page of The Nusantara Effect](assets/readme-beranda.webp)](https://nusantara-effect.vercel.app/en)

## What it found

The capital is being built in Penajam Paser Utara, a regency in East Kalimantan.

| | 2015–2021 average | 2022–2025 average | Change relative to comparison regions |
|---|---|---|---|
| Economic growth per year | 0.28% | 20.27% | **+17.5 points** |
| Construction’s share of the economy | 11.3% | 42.2% | **+29.9 points** |
| Unemployment rate | 5.31% | 2.62% | −1.5 points |
| People in poverty | 7.51% | 6.67% | −0.6 points |

- **It was nearly all construction.** Between 2021 and 2025 construction added 5.76
  trillion rupiah in real terms; the 16 other sectors combined added 1.14 trillion.
- **It was not a province-wide building boom.** Construction output rose 651% here from
  2021 to 2025, against 45% in the six comparison regions combined. The three areas next
  to the capital did no better than that: +39%, +41%, and −5%.
- **The surge is over, but the economy did not shrink.** Quarterly growth fell from
  24.0% in early 2025 to 0.2% by the end of the year, then recovered to 7.4% in
  2026 Q3.
- **Poverty barely moved** once the trend in comparison regions is taken out.

## Trying to prove it wrong

![The economy of Penajam Paser Utara against its synthetic twin](assets/readme-kembaran.webp)

A mix of other regions that tracked Penajam Paser Utara closely before 2022 serves as
its “synthetic twin”. By 2025 the real economy was 73% larger than the twin.

| Test | Result |
|---|---|
| Was it already growing faster before the project? | No. It averaged 1.3 points *below* the comparison regions |
| Does a fake start date produce a surge too? | No. −1.3 to −1.4 points for 2018–2020, against +17.5 for the real date |
| Does the result hinge on one comparison region? | No. Dropping any one leaves the 2025 gap at 67–81% |
| Do other regions show a gap this large? | No. The next largest is 16% |

**What this does not show.** It is not proof of cause. With seven regions, the smallest
possible p-value is 1/7, so the result is never called statistically significant. On the
standard fit-ratio measure, Penajam Paser Utara ranks first of seven but second of ten
once neighboring areas are included. The site shows that result too.

## How it works

```
BPS Web API → extract → transform → analyze → stress tests → automated checks → website + video
```

| Part | Notes |
|---|---|
| Data pipeline | Python standard library plus `requests`. 35 tables from BPS-Statistics Indonesia, raw responses kept as received, 6,197 tidy rows, nothing imputed |
| Synthetic control | Solved exactly over all 63 subsets of comparison regions, no statistics package |
| Checks | `periksa_ikn.py` reconciles growth rates with levels, quarters with full years, sectors with totals, and the video narration with the data. [GitHub Actions](.github/workflows/periksa.yml) reruns the pipeline on every push and fails if any output changes, then checks every page for broken links, missing figures, and untranslated text |
| Website | Astro, with charts drawn as SVG at build time. Four of the six pages ship no JavaScript, and every chart has a table equivalent for screen readers |
| Satellite images | `citra_ikn.py` builds two cloud-free composites of the capital’s core, 2021 and 2026, from the median of 22–24 Sentinel-2 scenes each |
| Two languages | English and Indonesian text sit side by side over one set of calculations, so the numbers cannot drift apart |
| Video | Two-minute narrated explainer built with Remotion from the same data files |

The BPS API has traps that return the *wrong table without an error*. They are written up,
in Indonesian, in [CATATAN_API_BPS.md](CATATAN_API_BPS.md).

## Run it

```bash
# The raw data is in the repo, so no API token is needed for this part
pip install requests
python transform_ikn.py
python analyze_ikn.py
python uji_ikn.py
python video/siapkan.py
python periksa_ikn.py        # must end with "SEMUA LOLOS" (all passed)

npm install --prefix site
npm run dev --prefix site    # http://localhost:4321
```

Fetching fresh data needs a free token from [webapi.bps.go.id](https://webapi.bps.go.id),
set as `BPS_API_KEY`. Code comments and file names are in Indonesian.

## Sources

This service uses the API of BPS-Statistics Indonesia (Badan Pusat Statistik). Photos by
the Nusantara Capital City Authority and Wikimedia Commons contributors. Satellite images
contain modified Copernicus Sentinel data 2021 and 2026. Origins and usage terms for every image are in
[assets/SUMBER.md](assets/SUMBER.md). Boundaries from geoBoundaries, CC BY 3.0 IGO.

Independent, non-commercial analysis. Not affiliated with the Nusantara Capital City
Authority or BPS.
