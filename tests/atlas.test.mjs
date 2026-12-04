import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compact, firstReached, fmt, gap, indexOnOrBefore, niceTicks, ranking, value, valueAsOf } from "../src/atlas.js";

const fixture = {
  meta: { dates: ["2021-01-01", "2021-01-08", "2021-01-15"] },
  locations: {
    A: { kind: "country", series: { dose1: [10, 30, 60] } },
    B: { kind: "country", series: { dose1: [null, 20, null] } },
    C: { kind: "income", series: { dose1: [5, 6, 7] } },
    D: { kind: "country", series: { dose1: [null, null, null] } },
  },
};

test("index lookup on or before a date", () => {
  assert.equal(indexOnOrBefore(fixture.meta.dates, "2021-01-10"), 1);
  assert.equal(indexOnOrBefore(fixture.meta.dates, "2021-01-01"), 0);
  assert.equal(indexOnOrBefore(fixture.meta.dates, "2020-12-31"), -1);
  assert.equal(indexOnOrBefore(fixture.meta.dates, "2030-01-01"), 2);
});

test("ranking filters kind, skips missing data, and orders", () => {
  assert.deepEqual(ranking(fixture, "dose1", 1).map((r) => r.name), ["A", "B"]);
  assert.equal(ranking(fixture, "dose1", 2).find((r) => r.name === "B").from, 1);
  assert.deepEqual(ranking(fixture, "dose1", 0).map((r) => r.name), ["A"]);
  assert.deepEqual(ranking(fixture, "dose1", 2, { order: "asc" }).map((r) => r.name), ["B", "A"]);
  assert.deepEqual(ranking(fixture, "dose1", 2, { kind: "income" }).map((r) => r.name), ["C"]);
  assert.deepEqual(ranking(fixture, "dose1", 2, { q: "b" }).map((r) => r.rank), [1]);
});

test("gap and threshold dates", () => {
  // B stopped reporting after index 1: its last value is carried for comparisons, with its source index.
  assert.deepEqual(gap(fixture, "dose1", 2, "A", "B"), { a: 60, b: 20, aFrom: 2, bFrom: 1, diff: 40, ratio: 3 });
  assert.deepEqual(valueAsOf(fixture, "B", "dose1", 2), { v: 20, i: 1 });
  assert.equal(valueAsOf(fixture, "B", "dose1", 0), null);
  assert.equal(gap(fixture, "dose1", 0, "A", "B"), null);
  assert.equal(firstReached(fixture, "A", "dose1", 50), "2021-01-15");
  assert.equal(firstReached(fixture, "B", "dose1", 50), null);
});

test("ticks and formatting", () => {
  assert.deepEqual(niceTicks(100), [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(niceTicks(73), [0, 20, 40, 60, 80]);
  assert.equal(fmt(70.614, "dose1"), "70.6%");
  assert.equal(fmt(4321.4, "daily"), "4,321");
  assert.equal(fmt(null, "dose1"), "—");
  assert.equal(compact(13578770000), "13.58 bn");
});

// Sanity checks against the real built dataset (values cross-checked with the OWID CSV).
const data = JSON.parse(readFileSync(new URL("../data/vaccinations.json", import.meta.url)));
test("real data: latest headline figures", () => {
  assert.equal(data.meta.end, "2024-08-14");
  assert.deepEqual(data.locations.World.latest.dose1, [70.61, "2024-08-14"]);
  assert.deepEqual(data.locations["United Kingdom"].latest.dose1, [79.71, "2022-09-11"]);
  assert.deepEqual(data.locations["Low income"].latest.dose1, [32.76, "2023-12-31"]);
});

test("real data: cumulative series never decrease and never extend past last report", () => {
  for (const [name, loc] of Object.entries(data.locations)) {
    const s = loc.series.dose1;
    if (!s) continue;
    let prev = -Infinity;
    for (const v of s) if (v !== null) { assert.ok(v >= prev - 0.5, `${name} decreases`); prev = v; }
    const lastIdx = indexOnOrBefore(data.meta.dates, loc.latest.dose1[1]);
    assert.ok(s.slice(lastIdx + 1).every((v) => v === null), `${name} extends past last report`);
  }
  assert.equal(value(data, "World", "dose1", 0), data.locations.World.series.dose1[0]);
});
