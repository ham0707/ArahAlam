(function (root) {
  "use strict";

  function runCapabilities(env = root) {
    const navigatorRef = env && env.navigator ? env.navigator : {};
    let localStorageAvailable = false;
    try {
      localStorageAvailable = Boolean(env && env.localStorage);
      if (localStorageAvailable) {
        const key = "__arahalam_diag__";
        env.localStorage.setItem(key, "1");
        env.localStorage.removeItem(key);
      }
    } catch {
      localStorageAvailable = false;
    }

    return {
      geolocationApi: Boolean(navigatorRef.geolocation &&
        typeof navigatorRef.geolocation.watchPosition === "function"),
      indexedDb: Boolean(env && env.indexedDB),
      localStorage: localStorageAvailable,
      online: navigatorRef.onLine !== false,
      orientationApi: Boolean(env && (
        "ondeviceorientation" in env || "DeviceOrientationEvent" in env
      )),
      secureContext: env && typeof env.isSecureContext === "boolean"
        ? env.isSecureContext
        : null
    };
  }

  function summarize(checks) {
    const parts = [];
    parts.push(checks.geolocationApi ? "GPS API siap" : "GPS API tidak tersedia");
    parts.push(checks.indexedDb ? "cache siap" : "cache tidak tersedia");
    parts.push(checks.localStorage ? "penyimpanan lokal siap" : "penyimpanan lokal bermasalah");
    parts.push(checks.online ? "online" : "offline");
    parts.push(checks.orientationApi ? "API orientasi tersedia" : "sensor kompas belum terdeteksi");
    if (checks.secureContext === false) parts.push("konteks tidak aman");
    return "Perangkat: " + parts.join(" • ") + ". Izin GPS dan sensor tetap perlu diuji di perangkat.";
  }

  root.ArahAlamDiagnostics = Object.freeze({ runCapabilities, summarize });
})(typeof globalThis !== "undefined" ? globalThis : this);
