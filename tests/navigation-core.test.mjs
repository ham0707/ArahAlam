import test from "node:test";
import assert from "node:assert/strict";
import "../www/navigation-core.js";

const nav = globalThis.ArahAlamNavigation;

test("koordinat mematuhi batas geografis", () => {
  assert.equal(nav.validCoordinate(-6.8, 110.5), true);
  assert.equal(nav.validCoordinate(91, 0), false);
  assert.equal(nav.validCoordinate(0, 181), false);
});

test("jarak haversine valid dan simetris", () => {
  const forward = nav.distanceMeters(-6.8, 110.5, -6.81, 110.51);
  const reverse = nav.distanceMeters(-6.81, 110.51, -6.8, 110.5);
  assert.ok(Number.isFinite(forward) && forward > 0);
  assert.ok(Math.abs(forward - reverse) < 0.001);
  assert.ok(Number.isNaN(nav.distanceMeters(100, 0, 0, 0)));
});

test("bearing awal dinormalisasi ke 0 sampai kurang dari 360", () => {
  const bearing = nav.initialBearing(0, 0, 1, 0);
  assert.ok(bearing >= 0 && bearing < 360);
  assert.ok(Number.isNaN(nav.initialBearing(0, 0, 0, 0)));
});

test("ETA menolak kecepatan yang tidak memadai", () => {
  assert.equal(nav.etaSeconds(1000, 0), null);
  assert.equal(nav.etaSeconds(1000, 1), 1000);
});

test("snapshot menyatakan bearing bukan rute pelayaran aman", () => {
  const result = nav.snapshot({lat: 0, lon: 0}, {lat: 1, lon: 0}, 2);
  assert.equal(result.routeSafety, "not-a-safe-navigation-route");
  assert.ok(result.distanceMeters > 100000);
});
