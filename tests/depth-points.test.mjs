import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../www/depth-points-core.js", import.meta.url), "utf8");
const context = { URL };
vm.runInNewContext(source, context);
const validate = context.ArahAlamDepthPoints.validateDepthFeatureCollection;

const valid = {
  type: "FeatureCollection",
  metadata: {
    sourceName: "BIG BATNAS",
    sourceUrl: "https://sibatnas.big.go.id/",
    datasetName: "BATNAS regional grid",
    verticalDatum: "MSL"
  },
  features: [{
    type: "Feature",
    geometry: { type: "Point", coordinates: [110.5, -6.7] },
    properties: { depth_m: 12.4 }
  }]
};

test("accepts point depths with HTTPS source and datum metadata", () => {
  const result = validate(valid);
  assert.equal(result.valid, true);
  assert.equal(result.points[0].depthM, 12.4);
  assert.equal(result.metadata.verticalDatum, "MSL");
});

test("rejects missing provenance metadata", () => {
  const input = structuredClone(valid);
  input.metadata.sourceUrl = "http://example.test/data";
  assert.equal(validate(input).reason, "source-url-required");
});

test("skips invalid coordinates and invalid depths", () => {
  const input = structuredClone(valid);
  input.features.push({
    type: "Feature",
    geometry: { type: "Point", coordinates: [999, -6] },
    properties: { depth_m: 20 }
  });
  input.features.push({
    type: "Feature",
    geometry: { type: "Point", coordinates: [110, -6] },
    properties: { depth_m: -5 }
  });
  const result = validate(input);
  assert.equal(result.valid, true);
  assert.equal(result.points.length, 1);
  assert.equal(result.skipped, 2);
});

test("rejects a collection without valid depth points", () => {
  const input = structuredClone(valid);
  input.features[0].properties.depth_m = "unknown";
  assert.equal(validate(input).reason, "no-valid-depth-points");
});
