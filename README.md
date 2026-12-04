# Dose Atlas · Global COVID-19 vaccination explorer

[![CI](https://github.com/shyamgunturi/cowin-web/actions/workflows/ci.yml/badge.svg)](https://github.com/shyamgunturi/cowin-web/actions/workflows/ci.yml)

**Live:** https://shyamgunturi.github.io/cowin-web/

An interactive look at how COVID-19 vaccination spread across 217 countries and territories between December 2020 and August 2024. It is built on the final release of [Our World in Data's vaccination dataset](https://github.com/owid/covid-19-data/tree/master/public/data/vaccinations) (CC BY 4.0).

This project began as a static vaccine information page. It is now a data product: real data, a reproducible pipeline and tests that check the numbers.

![Dose Atlas](docs/screenshot.png)

## Features
- **Headline figures**: by August 2024, **70.6%** of the world had at least one dose, **64.9%** had completed a primary course, and **13.58 billion** doses had been given.
- **Time scrubber with play**: replay the rollout week by week. Every panel follows the selected date.
- **Compare chart**: up to 6 countries or groups across four measures (at least one dose, fully vaccinated, boosters, daily doses), with hover tooltips and a date marker.
- **The vaccine gap**: high- versus low-income countries on the same date. On 27 December 2023 the figures were 79.9% against 32.7%, so people in high-income countries were 2.4 times as likely to have had a first dose.
- **Ranking**: countries, continents or income groups, searchable, highest or lowest first. Click a row to add it to the chart.

## Accuracy
- `scripts/build_data.py` turns the 196,000-row CSV into a 1.3 MB weekly JSON file. Cumulative measures are carried forward between reports, but **never past a location's last report**, so lines stop rather than invent data.
- Countries stopped reporting at different times. Rankings use each location's latest value up to the selected date and show the report date. Comparisons are always made on a single common date.
- Tests check headline figures against the source CSV (World, UK, low income), that cumulative series never decrease, and that no series runs past its last report.
- Values over 100% (for example Gibraltar and the UAE) are real in the source. They come from doses given to non-residents or out-of-date population estimates, and are explained in the app.

```bash
npm test                                         # Node 22+
python3 scripts/build_data.py path/to/vaccinations.csv   # rebuild data/vaccinations.json
python3 -m http.server                           # then open http://localhost:8000
```

| File | Purpose |
|---|---|
| `scripts/build_data.py` | Reproducible data pipeline (pandas) |
| `src/atlas.js` | Pure helpers: ranking, as-of values, gaps, ticks, formatting |
| `src/app.js` | SVG chart, scrubber, panels |

Data: Edouard Mathieu, Hannah Ritchie, et al., *Coronavirus Pandemic (COVID-19)*, Our World in Data. Built by [Shyam Gunturi](https://github.com/shyamgunturi).
