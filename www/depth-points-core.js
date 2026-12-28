(function (root) {
  "use strict";

  const MAX_POINTS = 20000;
  const MAX_DEPTH_M = 12000;

  function validateDepthFeatureCollection(input) {
    if (!input || input.type !== "FeatureCollection" ||
        !Array.isArray(input.features) || input.features.length === 0 ||
        input.features.length > MAX_POINTS) {
      return { valid: false, reason: "invalid-feature-collection" };
    }

    const metadata = input.metadata || input.properties || {};
    const sourceName = typeof metadata.sourceName === "string" ? metadata.sourceName.trim() : "";
    const verticalDatum = typeof metadata.verticalDatum === "string" ? metadata.verticalDatum.trim() : "";
    const datasetName = typeof metadata.datasetName === "string" ? metadata.datasetName.trim() : "";
    let sourceUrl = "";
    try {
      const parsed = new URL(metadata.sourceUrl);
      if (parsed.protocol !== "https:") throw new Error("https-required");
      sourceUrl = parsed.toString();
    } catch {
      return { valid: false, reason: "source-url-required" };
    }

    if (!sourceName || !verticalDatum || !datasetName) {
      return { valid: false, reason: "metadata-required" };
    }

    const points = [];
    let skipped = 0;
    for (const feature of input.features) {
      const coords = feature && feature.geometry && feature.geometry.type === "Point"
        ? feature.geometry.coordinates : null;
      const lon = Array.isArray(coords) ? Number(coords[0]) : NaN;
      const lat = Array.isArray(coords) ? Number(coords[1]) : NaN;
      const rawDepth = feature && feature.properties ? feature.properties.depth_m : null;
      const depth = Number(rawDepth);

      if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
          !Number.isFinite(lon) || lon < -180 || lon > 180 ||
          rawDepth === null || rawDepth === undefined || rawDepth === "" ||
          !Number.isFinite(depth) || depth < 0 || depth > MAX_DEPTH_M) {
        skipped++;
        continue;
      }

      points.push({ lat, lon, depthM: depth });
    }

    if (points.length === 0) return { valid: false, reason: "no-valid-depth-points", skipped };
    return {
      valid: true,
      points,
      skipped,
      metadata: { sourceName, sourceUrl, datasetName, verticalDatum }
    };
  }

  root.ArahAlamDepthPoints = Object.freeze({
    validateDepthFeatureCollection,
    MAX_POINTS,
    MAX_DEPTH_M
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
