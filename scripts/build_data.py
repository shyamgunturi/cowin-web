"""Build data/vaccinations.json from Our World in Data's COVID-19 vaccination dataset.

Usage: python scripts/build_data.py path/to/vaccinations.csv

Output (compact, ~weekly):
  meta:      source, date range, weekly date grid
  locations: { name: { iso, kind, series: {metric: [values on the grid, null = not yet reported]},
                       latest: {metric: [value, "YYYY-MM-DD"]} } }

Cumulative metrics are carried forward from the last report, but never beyond that
location's final report, so the chart never invents data after reporting stopped.
"""
import json
import sys
from pathlib import Path

import pandas as pd

CUMULATIVE = {
    "dose1": "people_vaccinated_per_hundred",
    "full": "people_fully_vaccinated_per_hundred",
    "boost": "total_boosters_per_hundred",
    "doses": "total_vaccinations_per_hundred",
}
RATE = {"daily": "daily_vaccinations_per_million"}  # 7-day smoothed by OWID
AGG_KIND = {
    "World": "world", "Africa": "continent", "Asia": "continent", "Europe": "continent", "North America": "continent",
    "South America": "continent", "Oceania": "continent", "European Union": "group",
    "High income": "income", "Upper middle income": "income", "Lower middle income": "income", "Low income": "income",
}
SKIP = {"England", "Scotland", "Wales", "Northern Ireland", "Northern Cyprus"}  # sub-national duplicates


def build(csv_path):
    df = pd.read_csv(csv_path, parse_dates=["date"])
    df = df[~df["location"].isin(SKIP)]
    start, end = df["date"].min(), df["date"].max()
    grid = pd.date_range(start, end, freq="7D")
    if grid[-1] != end:
        grid = grid.append(pd.DatetimeIndex([end]))

    out = {}
    for name, g in df.groupby("location"):
        g = g.set_index("date").sort_index()
        iso = g["iso_code"].iloc[0]
        kind = AGG_KIND.get(name, "group" if str(iso).startswith("OWID") else "country")
        series, latest = {}, {}
        for key, col in {**CUMULATIVE, **RATE}.items():
            s = g[col].dropna()
            if s.empty:
                continue
            last_date = s.index.max()
            if key in CUMULATIVE:
                filled = s.reindex(s.index.union(grid)).ffill().reindex(grid)
            else:  # rates: only use values within 10 days of a grid point
                filled = s.reindex(grid, method="nearest", tolerance=pd.Timedelta(days=10))
            filled[grid > last_date] = None
            filled[grid < s.index.min()] = None
            series[key] = [None if pd.isna(v) else round(float(v), 2 if key != "daily" else 0) for v in filled]
            latest[key] = [round(float(s.iloc[-1]), 2), last_date.strftime("%Y-%m-%d")]
        tv = g["total_vaccinations"].dropna()
        if not tv.empty:
            latest["total"] = [int(tv.iloc[-1]), tv.index.max().strftime("%Y-%m-%d")]
        if series:
            out[name] = {"iso": iso, "kind": kind, "series": series, "latest": latest}

    return {
        "meta": {
            "source": "Our World in Data, COVID-19 vaccinations dataset (final release)",
            "url": "https://github.com/owid/covid-19-data/tree/master/public/data/vaccinations",
            "start": start.strftime("%Y-%m-%d"), "end": end.strftime("%Y-%m-%d"),
            "dates": [d.strftime("%Y-%m-%d") for d in grid],
        },
        "locations": out,
    }


if __name__ == "__main__":
    data = build(sys.argv[1])
    target = Path(__file__).resolve().parents[1] / "data" / "vaccinations.json"
    target.write_text(json.dumps(data, separators=(",", ":")))
    print(f"{len(data['locations'])} locations, {len(data['meta']['dates'])} weeks, {target.stat().st_size / 1e6:.2f} MB")
