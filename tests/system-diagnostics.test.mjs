import test from "node:test";
import assert from "node:assert/strict";
import "../www/system-diagnostics.js";
const diagnostics = globalThis.ArahAlamDiagnostics;

test("diagnostik mendeteksi API perangkat tanpa menganggap izin GPS diberikan", () => {
  const env = {
    navigator: { geolocation: { watchPosition() {} }, onLine: true },
    indexedDB: {},
    localStorage: {
      setItem() {}, removeItem() {}
    },
    DeviceOrientationEvent: function () {},
    isSecureContext: true
  };
  const result = diagnostics.runCapabilities(env);
  assert.equal(result.geolocationApi, true);
  assert.equal(result.indexedDb, true);
  assert.equal(result.localStorage, true);
  assert.equal(result.orientationApi, true);
  assert.equal(result.secureContext, true);
});

test("diagnostik aman saat kemampuan perangkat tidak tersedia", () => {
  const result = diagnostics.runCapabilities({ navigator: { onLine: false } });
  assert.equal(result.geolocationApi, false);
  assert.equal(result.indexedDb, false);
  assert.equal(result.localStorage, false);
  assert.equal(result.online, false);
});

test("ringkasan mengingatkan bahwa izin perlu diuji pada perangkat", () => {
  const summary = diagnostics.summarize({
    geolocationApi: true, indexedDb: true, localStorage: true,
    online: true, orientationApi: true, secureContext: true
  });
  assert.match(summary, /Izin GPS dan sensor tetap perlu diuji/);
});
