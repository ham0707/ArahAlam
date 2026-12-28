(function (root) {
  "use strict";
  const LIMITS = Object.freeze({
    bathymetry: { min: 0, max: 12000, maxAgeMs: 10 * 365 * 24 * 60 * 60 * 1000, unit: "m" },
    tide: { min: -15, max: 15, maxAgeMs: 6 * 60 * 60 * 1000, unit: "m" },
    current: { min: 0, max: 15, maxAgeMs: 3 * 60 * 60 * 1000, unit: "m/s" }
  });

  function validateObservation(input, now = Date.now()) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return { valid: false, reason: "invalid-record" };
    }
    const rule = LIMITS[input.type];
    if (!rule) return { valid: false, reason: "unsupported-type" };
    const value = Number(input.value);
    const observedAt = Number(input.observedAt);
    const sourceName = typeof input.sourceName === "string" ? input.sourceName.trim() : "";
    let sourceUrl = "";
    try {
      const parsed = new URL(input.sourceUrl);
      if (parsed.protocol !== "https:") throw new Error("https-required");
      sourceUrl = parsed.toString();
    } catch {
      return { valid: false, reason: "source-url-required" };
    }
    if (!sourceName || !Number.isFinite(value) || value < rule.min || value > rule.max) {
      return { valid: false, reason: "value-or-source-invalid" };
    }
    if (!Number.isFinite(observedAt) || observedAt <= 0 || observedAt > now + 5 * 60 * 1000) {
      return { valid: false, reason: "timestamp-invalid" };
    }
    const ageMs = Math.max(0, now - observedAt);
    return {
      valid: true,
      status: ageMs > rule.maxAgeMs ? "stale" : "verified-source-record",
      type: input.type,
      value,
      unit: rule.unit,
      observedAt,
      ageMs,
      sourceName,
      sourceUrl,
      requiresChartValidation: true
    };
  }

  function getUnavailableStatus() {
    return Object.keys(LIMITS).map((type) => ({
      type,
      status: "not-connected",
      label: type === "bathymetry" ? "Batimetri" : type === "tide" ? "Pasang surut" : "Arus"
    }));
  }

  root.ArahAlamMarineData = Object.freeze({ validateObservation, getUnavailableStatus });
})(typeof globalThis !== "undefined" ? globalThis : this);
