import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTrackPoints, groupTrackSegments, createGPX, createKML, createTXT
} from "../www/track-export-core.mjs";

const now = Date.now();
const sample = [
  { lat: -6.8, lon: 110.58, ts: now - 5000, segment: 0, altitude: 2 },
  { lat: -6.81, lon: 110.59, ts: now - 4000, segment: 0, altitude: 3 },
  { lat: -6.82, lon: 110.60, ts: now - 1000, segment: 1, altitude: null },
  { lat: 999, lon: 110, ts: now, segment: 1 }
];

test("normalisasi menolak koordinat tidak valid dan mempertahankan segmen", () => {
  const points = normalizeTrackPoints(sample);
  assert.equal(points.length, 3);
  assert.deepEqual([...new Set(points.map((p) => p.segment))], [0, 1]);
});

test("pengelompokan segmen tidak menggabungkan jeda GPS", () => {
  const groups = groupTrackSegments(sample);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].points.length, 2);
  assert.equal(groups[1].points.length, 1);
});

test("GPX menghasilkan trkseg terpisah", () => {
  const output = createGPX(sample);
  assert.equal((output.match(/<trkseg>/g) || []).length, 2);
  assert.equal((output.match(/<trkpt /g) || []).length, 3);
});

test("KML menghasilkan Placemark terpisah per segmen", () => {
  const output = createKML(sample);
  assert.equal((output.match(/<Placemark>/g) || []).length, 2);
});

test("TXT menyertakan identitas segmen", () => {
  const rows = createTXT(sample).split("\n");
  assert.match(rows[0], /^segment,/);
  assert.match(rows[1], /^0,/);
  assert.match(rows[3], /^1,/);
});

test("ekspor menolak koordinat null dan tidak mengurutkan ulang titik berdasarkan waktu", () => {
  const points = normalizeTrackPoints([
    { lat: null, lon: 10, ts: now, segment: 0 },
    { lat: 1, lon: 2, ts: now - 1000, segment: 2 },
    { lat: 3, lon: 4, ts: now - 2000, segment: 2 }
  ]);
  assert.equal(points.length, 2);
  const groups = groupTrackSegments(points);
  assert.equal(groups[0].points[0].lat, 1);
  assert.equal(groups[0].points[1].lat, 3);
});
