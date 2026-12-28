import test from "node:test";
import assert from "node:assert/strict";
import "../www/marine-data-core.js";
const marine = globalThis.ArahAlamMarineData;
const now = Date.now();

test("data laut harus memiliki tipe, nilai, waktu, dan sumber HTTPS", () => {
  const result = marine.validateObservation({
    type: "tide", value: 1.2, observedAt: now,
    sourceName: "Sumber resmi", sourceUrl: "https://example.gov/data"
  }, now);
  assert.equal(result.valid, true);
  assert.equal(result.status, "verified-source-record");
  assert.equal(result.requiresChartValidation, true);
});

test("menolak sumber tanpa HTTPS dan nilai di luar batas", () => {
  assert.equal(marine.validateObservation({
    type: "current", value: 1, observedAt: now,
    sourceName: "Feed", sourceUrl: "http://example.com"
  }, now).valid, false);
  assert.equal(marine.validateObservation({
    type: "bathymetry", value: 13000, observedAt: now,
    sourceName: "Feed", sourceUrl: "https://example.com"
  }, now).valid, false);
});

test("data arus lama diberi status stale", () => {
  const result = marine.validateObservation({
    type: "current", value: 0.5, observedAt: now - 4 * 60 * 60 * 1000,
    sourceName: "Sumber resmi", sourceUrl: "https://example.gov/data"
  }, now);
  assert.equal(result.status, "stale");
});

test("tidak mengarang status ketersediaan data laut", () => {
  assert.deepEqual(
    marine.getUnavailableStatus().map((item) => item.status),
    ["not-connected", "not-connected", "not-connected"]
  );
});
