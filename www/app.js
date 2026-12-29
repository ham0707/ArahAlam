let currentPos = null;
let rawFilteredPos = null;
let lastGpsFixTime = 0;
let gpsSignalState = 'searching';
const GPS_STALE_TIMEOUT_MS = 15000;
let gpsWatchId = null;
let gpsAccuracySamples = [];
let gpsAltitudeSamples = [];
let gpsSpeedSamples = [];
let movementState = 'unknown';
let movingEvidenceCount = 0;
let stationaryEvidenceCount = 0;
const GPS_FILTER_WINDOW = 5;
const MOVING_SPEED_THRESHOLD = 0.65; // m/s
const STATIONARY_SPEED_THRESHOLD = 0.35; // m/s
const MOVING_CONFIRM_SAMPLES = 3;
const STATIONARY_CONFIRM_SAMPLES = 4;
let deviceHeading = 0;
let smoothedHeading = null;
let activeTarget = null;
let isMarineMode = true;
let useDMSFormat = false;
let waypoints = loadWaypointsFromStorage();
let pendingSaveCoords = null;
let editingWaypointId = null;

// State Rekam Jejak
let isRecordingTrack = false;
let trackPoints = loadTrackPointsFromStorage();
let trackPolyline = null;
let trackSegmentId = trackPoints.reduce((max, point) => Math.max(max, Number.isInteger(point.segment) ? point.segment : 0), 0);
// Pisahkan rekaman baru dari riwayat yang dimuat saat aplikasi dibuka ulang.
if (trackPoints.length > 0) trackSegmentId += 1;
let hasStartedTrackRecording = false;

// State Peta
let map = null;
let tileLayer = null;
let isSatelliteLayer = false;
// Peta mengikuti GPS sampai pengguna menggeser peta secara manual.
let mapFollowEnabled = true;
let userMarker = null;
let userAccuracyCircle = null;
let targetLine = null;
let waypointMarkers = [];
let depthPointLayer = null;
let depthPointsVisible = true;
let depthPointDataset = null;
const depthInfoBadge = document.getElementById('depth-info-badge');

const gpsStatusEl = document.getElementById('gps-status');
const netStatusEl = document.getElementById('net-status');
const unitToggleBtn = document.getElementById('unit-toggle');
const activeTargetNameEl = document.getElementById('active-target-name');
const activeTargetCoordsEl = document.getElementById('active-target-coords');
const valEtaEl = document.getElementById('val-eta');
const btnClearTarget = document.getElementById('btn-clear-target');

const tabCompass = document.getElementById('tab-compass');
const tabMap = document.getElementById('tab-map');
const viewCompass = document.getElementById('view-compass');
const viewMap = document.getElementById('view-map');

const compassDialEl = document.getElementById('compass-dial');
const targetArrowWrapperEl = document.getElementById('target-arrow-wrapper');
const headingDegEl = document.getElementById('heading-deg');

const valDistanceEl = document.getElementById('val-distance');
const valSpeedEl = document.getElementById('val-speed');
const valBearingEl = document.getElementById('val-bearing');
const valAltitudeEl = document.getElementById('val-altitude');

const currentCoordsEl = document.getElementById('current-coords');
const coordFormatLabelEl = document.getElementById('coord-format-label');
const offlineTileCountEl = document.getElementById('offline-tile-count');
const gpsAccuracyEl = document.getElementById('gps-accuracy');
const wpCountEl = document.getElementById('wp-count');

const btnToggleTrack = document.getElementById('btn-toggle-track');
const btnClearTrack = document.getElementById('btn-clear-track');
const trackInfoBadge = document.getElementById('track-info-badge');

updateNetworkStatus();
const marineDataStatusEl = document.getElementById('marine-data-status');
if (marineDataStatusEl && window.ArahAlamMarineData) {
  const unavailable = window.ArahAlamMarineData.getUnavailableStatus()
    .map((item) => item.label + ': belum terhubung');
  marineDataStatusEl.textContent = 'Data laut: ' + unavailable.join(' • ') +
    '. Verifikasi melalui sumber resmi.';
}
const systemHealthStatusEl = document.getElementById('system-health-status');
if (systemHealthStatusEl && window.ArahAlamDiagnostics) {
  const checks = window.ArahAlamDiagnostics.runCapabilities(window);
  systemHealthStatusEl.textContent = window.ArahAlamDiagnostics.summarize(checks);
}
updateWaypointCount();
updateTrackUI();
updateTrackRecordingUI();
refreshOfflineTileCount();
startGPS();
startCompass();

// Pantau Status Koneksi Online / Offline
function updateNetworkStatus() {
  if (!netStatusEl) return;
  if (navigator.onLine) {
    netStatusEl.textContent = '🌐 Online';
    netStatusEl.className = 'status-badge online';
  } else {
    netStatusEl.textContent = '📴 Offline';
    netStatusEl.className = 'status-badge offline';
  }
}

window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);

// Pantau kesegaran GPS. Posisi terakhir dipertahankan sebagai referensi,
// tetapi tidak boleh diperlakukan sebagai posisi terkini setelah sinyal kedaluwarsa.
function markGpsSignalState(state, ageSec = null) {
  gpsSignalState = state;
  if (state !== 'locked' && gpsStatusEl) {
    if (state === 'stale') {
      gpsStatusEl.textContent = `⚠️ Sinyal Lama (${ageSec ?? 0}d)`;
    } else if (state === 'denied') {
      gpsStatusEl.textContent = 'Izin lokasi ditolak';
    } else if (state === 'unavailable') {
      gpsStatusEl.textContent = 'Sinyal GPS tidak tersedia';
    } else {
      gpsStatusEl.textContent = 'Mencari sinyal GPS';
    }
    gpsStatusEl.className = 'status-badge searching';
  }

  if (state !== 'locked') {
    if (valSpeedEl) valSpeedEl.textContent = '--';
    if (valEtaEl) valEtaEl.textContent = 'ETA: --';
    if (targetArrowWrapperEl) targetArrowWrapperEl.classList.add('hidden');

    // Marker tetap menunjukkan fix terakhir, tetapi tampil sebagai posisi lama.
    if (userMarker) userMarker.setOpacity(0.55);
    if (userAccuracyCircle) {
      userAccuracyCircle.setStyle({ opacity: 0.45, fillOpacity: 0.05, dashArray: '4, 6' });
    }
  } else {
    if (userMarker) userMarker.setOpacity(1);
    if (userAccuracyCircle) {
      userAccuracyCircle.setStyle({ opacity: 1, fillOpacity: 0.12, dashArray: null });
    }
  }
}

setInterval(() => {
  if (!lastGpsFixTime) return;
  const ageMs = Date.now() - lastGpsFixTime;
  if (ageMs >= GPS_STALE_TIMEOUT_MS && gpsSignalState === 'locked') {
    markGpsSignalState('stale', Math.floor(ageMs / 1000));
  } else if (gpsSignalState === 'stale') {
    markGpsSignalState('stale', Math.floor(ageMs / 1000));
  }
}, 3000);

function toDMS(deg, isLat) {
  const dir = isLat ? (deg >= 0 ? 'LU' : 'LS') : (deg >= 0 ? 'BT' : 'BB');
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const minFloat = (abs - d) * 60;
  const m = Math.floor(minFloat);
  const s = ((minFloat - m) * 60).toFixed(1);
  return `${d}°${m}'${s}" ${dir}`;
}

function formatCoordsPair(lat, lon) {
  if (!useDMSFormat) {
    return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
  }
  return `${toDMS(lat, true)} • ${toDMS(lon, false)}`;
}

const posFormatTrigger = document.getElementById('pos-format-trigger');
if (posFormatTrigger) {
  posFormatTrigger.addEventListener('click', () => {
    useDMSFormat = !useDMSFormat;
    if (coordFormatLabelEl) coordFormatLabelEl.textContent = useDMSFormat ? 'DMS' : 'DD';
    if (currentPos) {
      currentCoordsEl.textContent = formatCoordsPair(currentPos.lat, currentPos.lon);
    }
    if (activeTarget) {
      activeTargetCoordsEl.textContent = formatCoordsPair(activeTarget.lat, activeTarget.lon);
    }
  });
}

// Cache Tile Peta Offline via IndexedDB
const TILE_DB_NAME = 'ArahAlamOfflineTiles';
const TILE_STORE_NAME = 'tiles';

let tileDbPromise = null;
let isOfflineDownloadRunning = false;

function openTileDB() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB tidak tersedia pada perangkat ini.'));
  }

  if (tileDbPromise) return tileDbPromise;

  tileDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(TILE_DB_NAME, 1);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TILE_STORE_NAME)) {
        db.createObjectStore(TILE_STORE_NAME);
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        tileDbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      tileDbPromise = null;
      reject(req.error || new Error('Gagal membuka database tile.'));
    };

    req.onblocked = () => {
      console.warn('Pembukaan database tile tertahan oleh koneksi database lain.');
    };
  });

  return tileDbPromise;
}

async function refreshOfflineTileCount() {
  if (!offlineTileCountEl) return;

  try {
    const db = await openTileDB();
    const count = await new Promise((resolve, reject) => {
      const tx = db.transaction(TILE_STORE_NAME, 'readonly');
      const req = tx.objectStore(TILE_STORE_NAME).count();
      let result = 0;

      req.onsuccess = () => {
        result = req.result;
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Pembacaan cache dibatalkan.'));
    });

    offlineTileCountEl.textContent = `${count} cache`;
    return count;
  } catch (error) {
    console.warn('Jumlah cache offline tidak dapat diperbarui:', error);
    return null;
  }
}

function formatStorageBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '--';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

async function getOfflineStorageEstimate() {
  if (!navigator.storage || typeof navigator.storage.estimate !== 'function') {
    return null;
  }

  try {
    const estimate = await navigator.storage.estimate();
    const usage = Number(estimate.usage);
    const quota = Number(estimate.quota);

    if (!Number.isFinite(usage) || !Number.isFinite(quota) || quota <= 0) {
      return null;
    }

    return {
      usage,
      quota,
      available: Math.max(0, quota - usage),
      usageRatio: Math.min(1, usage / quota)
    };
  } catch (error) {
    console.warn('Estimasi penyimpanan tidak tersedia:', error);
    return null;
  }
}

async function getCachedTile(key) {
  try {
    const db = await openTileDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(TILE_STORE_NAME, 'readonly');
      const req = tx.objectStore(TILE_STORE_NAME).get(key);
      let result = null;
      req.onsuccess = () => { result = req.result || null; };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Pembacaan tile dibatalkan.'));
    });
  } catch (error) {
    console.warn('Tile cache gagal dibaca:', error);
    return null;
  }
}

async function deleteCachedTile(key) {
  try {
    const db = await openTileDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(TILE_STORE_NAME, 'readwrite');
      tx.objectStore(TILE_STORE_NAME).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch {
    return false;
  }
}

async function clearTileCache(prefix = null) {
  try {
    const db = await openTileDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(TILE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(TILE_STORE_NAME);
      let deleted = 0;
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const key = String(cursor.key);
        if (prefix === null || key.startsWith(prefix + '_')) {
          cursor.delete();
          deleted++;
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve(deleted);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Penghapusan cache dibatalkan.'));
    });
  } catch (error) {
    console.warn('Cache tile gagal dihapus:', error);
    return null;
  }
}

// Terima format raster umum dari OSM dan Esri; tolak HTML/error body atau Blob kosong.
async function isValidTileBlob(blob) {
  if (!(blob instanceof Blob) || blob.size < 12 || blob.size > 5 * 1024 * 1024) return false;
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const isPng = header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e &&
    header[3] === 0x47 && header[4] === 0x0d && header[5] === 0x0a &&
    header[6] === 0x1a && header[7] === 0x0a;
  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isWebp = header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 &&
    header[3] === 0x46 && header[8] === 0x57 && header[9] === 0x45 &&
    header[10] === 0x42 && header[11] === 0x50;
  const isGif = header[0] === 0x47 && header[1] === 0x49 &&
    header[2] === 0x46 && header[3] === 0x38;

  if (!(isPng || isJpeg || isWebp || isGif)) return false;

  // Tile raster Leaflet pada konfigurasi ArahAlam menggunakan ukuran standar 256×256.
  // Signature file saja tidak cukup: gambar harus dapat didekode dan dimensinya tepat.
  if (typeof createImageBitmap === 'function') {
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob);
      return bitmap.width === 256 && bitmap.height === 256;
    } catch {
      return false;
    } finally {
      if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    }
  }

  // Fallback untuk WebView tanpa createImageBitmap: signature format tetap wajib valid.
  return true;
}

async function saveCachedTile(key, blob) {
  // Tegakkan integritas di lapisan penyimpanan agar semua pemanggil
  // (unduhan area maupun pemuatan tile peta) mengikuti aturan yang sama.
  if (typeof key !== 'string' || !/^(osm|sat)_\d+_\d+_\d+$/.test(key)) {
    console.warn('Tile cache ditolak: kunci tidak valid.');
    return false;
  }
  if (!await isValidTileBlob(blob)) {
    console.warn('Tile cache ditolak: data gambar tidak valid.', key);
    return false;
  }

  try {
    const db = await openTileDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(TILE_STORE_NAME, 'readwrite');
      tx.objectStore(TILE_STORE_NAME).put(blob, key);
      tx.oncomplete = () => {
        refreshOfflineTileCount();
        resolve(true);
      };
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch {
    return false;
  }
}

const OfflineCacheTileLayer = L.TileLayer.extend({
  createTile: function (coords, done) {
    const tile = document.createElement('img');
    tile.crossOrigin = 'anonymous';
    const url = this.getTileUrl(coords);
    const cachePrefix = this.options.cachePrefix || 'osm';
    const cacheKey = `${cachePrefix}_${coords.z}_${coords.x}_${coords.y}`;
    let completed = false;

    const finish = () => {
      if (completed) return;
      completed = true;
      done(null, tile);
    };

    const showBlob = (blob) => {
      const objectUrl = URL.createObjectURL(blob);
      const releaseUrl = () => URL.revokeObjectURL(objectUrl);
      tile.addEventListener('load', releaseUrl, { once: true });
      tile.addEventListener('error', releaseUrl, { once: true });
      tile.src = objectUrl;
      finish();
    };

    const showUnavailableTile = () => {
      tile.src =
        'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="%23101820"/><path d="M256 0H0v256" fill="none" stroke="%231f2e3d" stroke-width="1"/><text x="50%" y="50%" fill="%23465c73" font-size="11" font-family="sans-serif" text-anchor="middle">Offline Area</text></svg>';
      finish();
    };

    (async () => {
      try {
        const cachedBlob = await getCachedTile(cacheKey);
        if (cachedBlob && await isValidTileBlob(cachedBlob)) {
          showBlob(cachedBlob);
          return;
        }

        if (cachedBlob) {
          console.warn('Tile cache rusak, menghapus:', cacheKey);
          await deleteCachedTile(cacheKey);
        }

        if (!navigator.onLine) {
          showUnavailableTile();
          return;
        }

        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP tile ${response.status}`);
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (contentType && !contentType.startsWith('image/')) {
          throw new Error('Respons server bukan konten gambar.');
        }

        const blob = await response.blob();
        if (!await isValidTileBlob(blob)) {
          throw new Error('Integritas data tile tidak valid.');
        }

        await saveCachedTile(cacheKey, blob);
        showBlob(blob);
      } catch (error) {
        console.warn('Tile tidak dapat dimuat:', cacheKey, error);
        showUnavailableTile();
      }
    })();

    return tile;
  }
});

const DEPTH_DB_NAME = 'ArahAlamDepthPoints';
const DEPTH_STORE_NAME = 'datasets';

function openDepthPointsDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB tidak tersedia.'));
      return;
    }
    const request = indexedDB.open(DEPTH_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DEPTH_STORE_NAME)) {
        request.result.createObjectStore(DEPTH_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error('Database depth points gagal dibuka.'));
  });
}

async function saveDepthDataset(dataset) {
  const db = await openDepthPointsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DEPTH_STORE_NAME, 'readwrite');
    tx.objectStore(DEPTH_STORE_NAME).put(dataset, 'active');
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('Penyimpanan depth points gagal.'));
    tx.onabort = () => reject(tx.error || new Error('Penyimpanan depth points dibatalkan.'));
  });
}

async function loadDepthDataset() {
  const db = await openDepthPointsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DEPTH_STORE_NAME, 'readonly');
    const request = tx.objectStore(DEPTH_STORE_NAME).get('active');
    let result = null;
    request.onsuccess = () => { result = request.result || null; };
    request.onerror = () => reject(request.error || new Error('Pembacaan depth points gagal.'));
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('Pembacaan depth points gagal.'));
    tx.onabort = () => reject(tx.error || new Error('Pembacaan depth points dibatalkan.'));
  });
}

function updateDepthPointStatus() {
  if (!depthInfoBadge) return;
  if (!depthPointDataset || !Array.isArray(depthPointDataset.points)) {
    depthInfoBadge.textContent = 'Kedalaman: belum ada data resmi';
    return;
  }
  depthInfoBadge.textContent = `Depth: ${depthPointDataset.points.length} titik • ${depthPointDataset.metadata.datasetName}`;
}

function renderDepthPoints() {
  if (!map) return;
  if (depthPointLayer) {
    map.removeLayer(depthPointLayer);
    depthPointLayer = null;
  }
  if (!depthPointsVisible || !depthPointDataset || !Array.isArray(depthPointDataset.points)) return;

  const markers = depthPointDataset.points.map((point) => {
    const marker = L.circleMarker([point.lat, point.lon], {
      radius: 5,
      color: '#7dd3fc',
      weight: 2,
      fillColor: '#082f49',
      fillOpacity: 0.95
    });
    const popup = document.createElement('div');
    popup.className = 'depth-popup';
    const title = document.createElement('strong');
    title.textContent = `Kedalaman ${point.depthM.toFixed(1)} m`;
    const source = document.createElement('small');
    source.textContent = `Sumber: ${depthPointDataset.metadata.sourceName}`;
    const datum = document.createElement('small');
    datum.textContent = `Datum vertikal: ${depthPointDataset.metadata.verticalDatum}`;
    const warning = document.createElement('small');
    warning.textContent = 'Data referensi; bukan pengganti peta laut resmi atau sounding terkini.';
    popup.append(title, source, datum, warning);
    marker.bindPopup(popup);
    return marker;
  });
  depthPointLayer = L.layerGroup(markers).addTo(map);
}

async function initializeDepthPoints() {
  try {
    depthPointDataset = await loadDepthDataset();
    updateDepthPointStatus();
    renderDepthPoints();
  } catch (error) {
    console.warn('Depth points belum dapat dimuat:', error);
    if (depthInfoBadge) depthInfoBadge.textContent = 'Kedalaman: penyimpanan belum tersedia';
  }
}

const depthToggleButton = document.getElementById('btn-depth-toggle');
if (depthToggleButton) {
  depthToggleButton.addEventListener('click', () => {
    depthPointsVisible = !depthPointsVisible;
    depthToggleButton.classList.toggle('active', depthPointsVisible);
    depthToggleButton.setAttribute('aria-pressed', String(depthPointsVisible));
    depthToggleButton.textContent = depthPointsVisible ? '🌊 Depth' : '🌊 Depth OFF';
    renderDepthPoints();
  });
}

const depthFetchButton = document.getElementById('btn-depth-fetch');
const BATNAS_IMAGE_SERVICE = 'https://geoservices.big.go.id/raster/rest/services/BATNAS/Grid_Batimetri_Indonesia/ImageServer';

async function fetchBatnasDepthPoints() {
  if (!map) throw new Error('Peta belum siap.');
  if (navigator.onLine === false) throw new Error('Koneksi internet diperlukan untuk mengambil data BATNAS.');
  const bounds = map.getBounds();
  const geometry = {
    xmin: bounds.getWest(),
    ymin: bounds.getSouth(),
    xmax: bounds.getEast(),
    ymax: bounds.getNorth(),
    spatialReference: { wkid: 4326 }
  };
  const params = new URLSearchParams({
    geometry: JSON.stringify(geometry),
    geometryType: 'esriGeometryEnvelope',
    sampleCount: '160',
    returnFirstValueOnly: 'true',
    interpolation: 'RSP_NearestNeighbor',
    f: 'json'
  });
  const response = await fetch(BATNAS_IMAGE_SERVICE + '/getSamples?' + params.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error('Server BATNAS BIG merespons HTTP ' + response.status + '.');
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error.message || 'Layanan BATNAS menolak permintaan.');
  if (!Array.isArray(payload.samples)) throw new Error('Format respons BATNAS tidak dikenali.');

  const sampled = [];
  for (const sample of payload.samples) {
    const location = sample && sample.location;
    const rawValue = sample && sample.value;
    const elevation = Number(rawValue);
    const lon = location ? Number(location.x) : NaN;
    const lat = location ? Number(location.y) : NaN;
    // BATNAS memakai nilai elevasi relatif MSL: nilai negatif adalah dasar laut.
    // Nilai nol/positif (daratan atau garis pantai) bukan titik kedalaman laut.
    if (!Number.isFinite(lat) || !Number.isFinite(lon) ||
        !Number.isFinite(elevation) || elevation >= 0 ||
        lat < -90 || lat > 90 || lon < -180 || lon > 180) continue;
    sampled.push({ lat, lon, depthM: Math.abs(elevation) });
  }
  if (sampled.length === 0) {
    throw new Error('Tidak ditemukan nilai dasar laut pada area peta ini. Geser peta ke perairan dan coba lagi.');
  }

  const previous = depthPointDataset && Array.isArray(depthPointDataset.points)
    ? depthPointDataset.points : [];
  const combined = new Map();
  for (const point of previous.concat(sampled)) {
    combined.set(point.lat.toFixed(5) + ',' + point.lon.toFixed(5), point);
  }
  const points = Array.from(combined.values()).slice(-20000);
  const dataset = {
    points,
    metadata: {
      sourceName: 'Badan Informasi Geospasial (BIG) - BATNAS',
      sourceUrl: BATNAS_IMAGE_SERVICE,
      datasetName: 'BATNAS Grid Batimetri Indonesia (layanan raster BIG)',
      verticalDatum: 'MSL'
    },
    importedAt: Date.now(),
    sampleCount: sampled.length,
    sourceArea: {
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth()
    }
  };
  await saveDepthDataset(dataset);
  depthPointDataset = dataset;
  depthPointsVisible = true;
  if (depthToggleButton) {
    depthToggleButton.classList.add('active');
    depthToggleButton.setAttribute('aria-pressed', 'true');
    depthToggleButton.textContent = '🌊 Depth';
  }
  updateDepthPointStatus();
  renderDepthPoints();
  return sampled.length;
}

if (depthFetchButton) {
  depthFetchButton.addEventListener('click', async () => {
    if (depthFetchButton.disabled) return;
    const originalText = depthFetchButton.textContent;
    depthFetchButton.disabled = true;
    depthFetchButton.textContent = '⏳ Ambil...';
    if (depthInfoBadge) depthInfoBadge.textContent = 'Mengambil sampel BATNAS BIG...';
    try {
      const count = await fetchBatnasDepthPoints();
      alert(count + ' titik kedalaman BATNAS berhasil diambil untuk area peta ini dan disimpan offline.');
    } catch (error) {
      console.error('Pengambilan BATNAS gagal:', error);
      if (depthInfoBadge) depthInfoBadge.textContent = 'BATNAS: pengambilan gagal';
      alert(error.message || 'Data BATNAS tidak dapat diambil. Coba lagi saat online.');
    } finally {
      depthFetchButton.disabled = false;
      depthFetchButton.textContent = originalText;
      updateDepthPointStatus();
    }
  });
}

const depthImportButton = document.getElementById('btn-depth-import');
const depthFileInput = document.getElementById('depth-file-input');
if (depthImportButton && depthFileInput) {
  depthImportButton.addEventListener('click', () => depthFileInput.click());
  depthFileInput.addEventListener('change', async () => {
    const file = depthFileInput.files && depthFileInput.files[0];
    depthFileInput.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('File maksimal 10 MB. Gunakan GeoJSON wilayah yang lebih kecil.');
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      if (!window.ArahAlamDepthPoints) throw new Error('Modul validasi depth points tidak tersedia.');
      const result = window.ArahAlamDepthPoints.validateDepthFeatureCollection(parsed);
      if (!result.valid) {
        throw new Error(`GeoJSON ditolak: ${result.reason}`);
      }
      const dataset = {
        points: result.points,
        metadata: result.metadata,
        importedAt: Date.now(),
        originalFileName: file.name
      };
      await saveDepthDataset(dataset);
      depthPointDataset = dataset;
      depthPointsVisible = true;
      if (depthToggleButton) {
        depthToggleButton.classList.add('active');
        depthToggleButton.setAttribute('aria-pressed', 'true');
        depthToggleButton.textContent = '🌊 Depth';
      }
      updateDepthPointStatus();
      renderDepthPoints();
      alert(`Impor selesai: ${result.points.length} titik kedalaman valid.` +
        (result.skipped ? ` ${result.skipped} titik tidak valid dilewati.` : ''));
    } catch (error) {
      console.error('Impor depth points gagal:', error);
      alert(error.message || 'File depth points tidak dapat diimpor. Data sebelumnya tetap dipertahankan.');
    }
  });
}

function initMap() {
  if (map) {
    setTimeout(() => {
      map.invalidateSize();
      updateTrackUI();
    }, 150);
    return;
  }

  const startLat = currentPos ? currentPos.lat : -6.800000;
  const startLon = currentPos ? currentPos.lon : 110.580000;

  map = L.map('map', {
    zoomControl: true,
    attributionControl: true,
    minZoom: 3,
    maxZoom: 18,
    zoomSnap: 0.5,
    zoomDelta: 0.5,
    wheelPxPerZoomLevel: 80,
    zoomAnimation: true,
    markerZoomAnimation: true
  }).setView([startLat, startLon], 15);

  map.zoomControl.setPosition('bottomright');
  mapFollowEnabled = true;
  map.on('dragstart', () => {
    // Geseran manual berarti pengguna sedang memeriksa area lain.
    mapFollowEnabled = false;
  });

  // Attribution penyedia peta harus tetap terlihat pada peta online.
  map.attributionControl.setPrefix('Leaflet');

  setMapBaseLayer(false);

  map.on('click', (e) => {
    pendingSaveCoords = { lat: e.latlng.lat, lon: e.latlng.lng };
    document.getElementById('modal-save-title').textContent = 'Tandai Titik dari Peta';
    document.getElementById('save-preview-coords').textContent =
      `Koordinat Peta: ${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)}`;
    document.getElementById('input-current-name').value = `Titik Peta #${waypoints.length + 1}`;
    document.getElementById('modal-save-current').classList.remove('hidden');
  });

  renderMapWaypoints();
  initializeDepthPoints();
  updateMapPosition(true);
  updateTrackUI();

  setTimeout(() => {
    if (map) map.invalidateSize();
  }, 150);
}

function setMapBaseLayer(satellite) {
  if (!map) return;

  isSatelliteLayer = Boolean(satellite);
  if (tileLayer) {
    map.removeLayer(tileLayer);
    tileLayer = null;
  }

  const url = isSatelliteLayer
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  const attribution = isSatelliteLayer
    ? 'Tiles &copy; Esri'
    : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  tileLayer = new OfflineCacheTileLayer(url, {
    maxZoom: 18,
    attribution,
    cachePrefix: isSatelliteLayer ? 'sat' : 'osm'
  }).addTo(map);

  const layerButton = document.getElementById('btn-layer-toggle');
  if (layerButton) {
    layerButton.textContent = isSatelliteLayer ? '🗺️' : '🛰️';
    layerButton.title = isSatelliteLayer ? 'Beralih ke peta standar' : 'Beralih ke citra satelit';
    layerButton.setAttribute('aria-label', layerButton.title);
  }
}

function updateMapPosition(centerMap = false) {
  // Jangan memindahkan marker berdasarkan posisi lama atau fix yang belum tervalidasi.
  if (!map || !currentPos || gpsSignalState !== 'locked') return;
  const lat = Number(currentPos.lat);
  const lon = Number(currentPos.lon);
  const accuracy = Number(currentPos.displayAccuracy ?? currentPos.accuracy);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lon) || lon < -180 || lon > 180) return;
  const latlng = [lat, lon];
  const accuracyRadius = Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 0;

  if (!userMarker) {
    const userIcon = L.divIcon({
      className: 'custom-user-pin',
      html: '<div style="width:16px;height:16px;background:#00e676;border:3px solid #fff;border-radius:50%;box-shadow:0 0 10px #00e676;"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });
    userMarker = L.marker(latlng, { icon: userIcon }).addTo(map);
    userAccuracyCircle = L.circle(latlng, {
      radius: accuracyRadius,
      color: '#00e676',
      fillColor: '#00e676',
      fillOpacity: 0.12,
      weight: 1
    }).addTo(map);
  } else {
    userMarker.setLatLng(latlng);
    userAccuracyCircle.setLatLng(latlng);
    userAccuracyCircle.setRadius(accuracyRadius);
    userMarker.setOpacity(1);
    userAccuracyCircle.setStyle({ opacity: 1, fillOpacity: 0.12, dashArray: null });
  }

  if (centerMap && mapFollowEnabled) {
    map.setView(latlng, map.getZoom(), { animate: false });
  }

  updateTargetLineOnMap();
}

function renderMapWaypoints() {
  if (!map) return;
  waypointMarkers.forEach((marker) => map.removeLayer(marker));
  waypointMarkers = [];

  waypoints.forEach((wp) => {
    const marker = L.marker([wp.lat, wp.lon], {
      riseOnHover: true,
      keyboard: true,
      alt: `Waypoint: ${wp.name}`
    }).addTo(map);
    marker.options.waypointId = wp.id;

    const popup = document.createElement('div');
    const title = document.createElement('strong');
    const coordinates = document.createElement('small');
    title.textContent = wp.name;
    coordinates.textContent = `${wp.lat.toFixed(5)}, ${wp.lon.toFixed(5)}`;
    popup.append(title, document.createElement('br'), coordinates);
    marker.bindPopup(popup);
    marker.on('click', () => setActiveTarget(wp));
    waypointMarkers.push(marker);
  });

  syncWaypointMarkerState();
}

function syncWaypointMarkerState() {
  waypointMarkers.forEach((marker) => {
    const isActive = Boolean(activeTarget) &&
      marker.options.waypointId === activeTarget.id;
    marker.setOpacity(isActive ? 1 : 0.78);
    marker.setZIndexOffset(isActive ? 1000 : 0);
  });
}

function focusWaypointOnMap(wp) {
  if (!wp || !Number.isFinite(wp.lat) || !Number.isFinite(wp.lon)) return;

  tabMap.classList.add('active');
  tabCompass.classList.remove('active');
  viewMap.classList.remove('hidden');
  viewCompass.classList.add('hidden');
  initMap();

  // Beri Leaflet waktu menghitung ulang ukuran setelah panel peta ditampilkan.
  setTimeout(() => {
    if (!map) return;
    map.invalidateSize();
    mapFollowEnabled = false;
    map.setView([wp.lat, wp.lon], Math.max(map.getZoom(), 16), { animate: true });
    const marker = waypointMarkers.find((item) =>
      item.options.waypointId === wp.id
    );
    if (marker) marker.openPopup();
  }, 180);
}

function updateTargetLineOnMap() {
  if (!map) return;
  if (targetLine) {
    map.removeLayer(targetLine);
    targetLine = null;
  }
  if (currentPos && activeTarget) {
    targetLine = L.polyline(
      [
        [currentPos.lat, currentPos.lon],
        [activeTarget.lat, activeTarget.lon]
      ],
      {
        color: '#00e676',
        weight: 3,
        dashArray: '8, 8'
      }
    ).addTo(map);
  }
}

function showCacheManagementResult(message) {
  const toast = document.getElementById('offline-progress');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 4000);
}

const clearLayerCacheBtn = document.getElementById('btn-clear-layer-cache');
if (clearLayerCacheBtn) {
  clearLayerCacheBtn.addEventListener('click', async () => {
    if (isOfflineDownloadRunning) {
      showCacheManagementResult('Tunggu hingga unduhan offline selesai sebelum menghapus cache.');
      return;
    }
    const layerName = isSatelliteLayer ? 'Esri World Imagery' : 'OpenStreetMap';
    if (!window.confirm(`Hapus seluruh tile cache untuk layer ${layerName}? Data layer lain tidak akan dihapus.`)) return;
    clearLayerCacheBtn.disabled = true;
    const deleted = await clearTileCache(isSatelliteLayer ? 'sat' : 'osm');
    clearLayerCacheBtn.disabled = false;
    if (deleted === null) {
      showCacheManagementResult('Gagal menghapus cache layer.');
      return;
    }
    await refreshOfflineTileCount();
    showCacheManagementResult(`${deleted} tile cache ${layerName} dihapus.`);
  });
}

const clearAllCacheBtn = document.getElementById('btn-clear-all-cache');
if (clearAllCacheBtn) {
  clearAllCacheBtn.addEventListener('click', async () => {
    if (isOfflineDownloadRunning) {
      showCacheManagementResult('Tunggu hingga unduhan offline selesai sebelum menghapus cache.');
      return;
    }
    if (!window.confirm('Hapus SELURUH cache peta OSM dan Esri? Waypoint dan rekaman jejak tidak ikut terhapus.')) return;
    clearAllCacheBtn.disabled = true;
    const deleted = await clearTileCache();
    clearAllCacheBtn.disabled = false;
    if (deleted === null) {
      showCacheManagementResult('Gagal menghapus seluruh cache peta.');
      return;
    }
    await refreshOfflineTileCount();
    showCacheManagementResult(`${deleted} tile cache peta dihapus.`);
  });
}

const offlineDownloadBtn = document.getElementById('btn-download-offline');
const offlineCacheButtons = [
  document.getElementById('btn-clear-layer-cache'),
  document.getElementById('btn-clear-all-cache')
].filter(Boolean);

offlineDownloadBtn.addEventListener('click', async () => {
  if (!map || isOfflineDownloadRunning) return;
  const toast = document.getElementById('offline-progress');
  isOfflineDownloadRunning = true;
  offlineDownloadBtn.disabled = true;
  offlineCacheButtons.forEach((button) => { button.disabled = true; });
  toast.classList.remove('hidden');

  let downloaded = 0;
  let alreadyCached = 0;
  let failed = 0;
  let stoppedForQuota = false;

  try {
    if (!navigator.onLine) {
      toast.textContent = 'Sedang offline. Aktifkan data untuk unduh peta baru.';
      return;
    }

    toast.textContent = 'Memeriksa kapasitas penyimpanan...';
    const storageEstimate = await getOfflineStorageEstimate();
    if (storageEstimate) {
      const usageText = formatStorageBytes(storageEstimate.usage);
      const quotaText = formatStorageBytes(storageEstimate.quota);
      const availableText = formatStorageBytes(storageEstimate.available);

      if (storageEstimate.usageRatio >= 0.95) {
        toast.textContent =
          `Penyimpanan hampir penuh (${usageText}/${quotaText}). Unduhan dibatalkan untuk mencegah kegagalan cache.`;
        return;
      }

      toast.textContent = storageEstimate.usageRatio >= 0.90
        ? `Peringatan: ruang tersisa ${availableText} dari kuota ${quotaText}. Unduhan akan dipantau.`
        : `Ruang tersedia: ${availableText} (terpakai ${usageText} dari ${quotaText}).`;
    } else {
      toast.textContent =
        'Estimasi kapasitas tidak didukung perangkat. Melanjutkan dengan pemantauan kegagalan penyimpanan.';
    }

    // Kunci jenis layer untuk seluruh sesi unduhan agar namespace cache konsisten.
    const downloadSatellite = isSatelliteLayer;
    const downloadCachePrefix = downloadSatellite ? 'sat' : 'osm';
    const center = map.getCenter();
    const zoomLevels = [13, 14, 15, 16];
    const urlsToCache = [];

    zoomLevels.forEach((z) => {
      const n = Math.pow(2, z);
      const centerX = Math.floor(((center.lng + 180) / 360) * n);
      const latRad = (center.lat * Math.PI) / 180;
      const centerY = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
      const radius = z <= 14 ? 2 : 3;

      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          const x = centerX + dx;
          const y = centerY + dy;
          const url = downloadSatellite
            ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
            : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
          urlsToCache.push({
            url,
            key: `${downloadCachePrefix}_${z}_${x}_${y}`
          });
        }
      }
    });

    for (let i = 0; i < urlsToCache.length; i++) {
      if (i > 0 && i % 16 === 0) {
        const latestEstimate = await getOfflineStorageEstimate();
        if (latestEstimate && latestEstimate.usageRatio >= 0.95) {
          failed += urlsToCache.length - i;
          stoppedForQuota = true;
          break;
        }
      }

      const item = urlsToCache[i];
      try {
        const existing = await getCachedTile(item.key);
        if (existing && await isValidTileBlob(existing)) {
          alreadyCached++;
        } else {
          if (existing) await deleteCachedTile(item.key);
          if (!navigator.onLine) {
            failed++;
          } else {
            const res = await fetch(item.url);
            if (!res.ok) throw new Error(`Tile fetch failed: HTTP ${res.status}`);
            const contentType = (res.headers.get('content-type') || '').toLowerCase();
            if (contentType && !contentType.startsWith('image/')) {
              throw new Error('Respons server bukan konten gambar.');
            }
            const blob = await res.blob();
            if (!await isValidTileBlob(blob)) {
              throw new Error('Integritas data tile tidak valid.');
            }
            if (await saveCachedTile(item.key, blob)) downloaded++;
            else failed++;
          }
        }
      } catch (error) {
        console.warn('Unduhan tile gagal:', item.key, error);
        failed++;
      }

      toast.textContent =
        `Unduhan offline: ${i + 1}/${urlsToCache.length} • baru ${downloaded} • tersedia ${alreadyCached} • gagal ${failed}`;
    }

    await refreshOfflineTileCount();
    toast.textContent = stoppedForQuota
      ? `Unduhan dihentikan: kuota penyimpanan mencapai batas aman. ${downloaded} baru, ${alreadyCached} sudah tersedia, ${failed} belum tersimpan.`
      : `Selesai: ${downloaded} tile baru, ${alreadyCached} sudah tersedia, ${failed} gagal.`;
  } catch (error) {
    console.error('Proses unduhan offline gagal:', error);
    toast.textContent = 'Unduhan gagal karena terjadi kesalahan. Cache yang sudah tersimpan tetap dipertahankan.';
  } finally {
    isOfflineDownloadRunning = false;
    offlineDownloadBtn.disabled = false;
    offlineCacheButtons.forEach((button) => { button.disabled = false; });
    setTimeout(() => toast.classList.add('hidden'), 6000);
    await refreshOfflineTileCount();
  }
});

tabCompass.addEventListener('click', () => {
  tabCompass.classList.add('active');
  tabMap.classList.remove('active');
  viewCompass.classList.remove('hidden');
  viewMap.classList.add('hidden');
});

tabMap.addEventListener('click', () => {
  tabMap.classList.add('active');
  tabCompass.classList.remove('active');
  viewMap.classList.remove('hidden');
  viewCompass.classList.add('hidden');
  initMap();
});

document.getElementById('btn-center-me').addEventListener('click', () => {
  if (currentPos && map && gpsSignalState === 'locked') {
    mapFollowEnabled = true;
    map.setView([currentPos.lat, currentPos.lon], 16, { animate: true });
  } else if (map) {
    console.warn('Pusat peta tidak diperbarui: menunggu fix GPS yang valid.');
  }
});

document.getElementById('btn-layer-toggle').addEventListener('click', () => {
  setMapBaseLayer(!isSatelliteLayer);
});

// Rekam Jejak Jalur (Track Recording)
let trackStorageWarningShown = false;

function saveTrackToStorage(nextTrackPoints = trackPoints) {
  if (!Array.isArray(nextTrackPoints)) return false;

  try {
    const serialized = JSON.stringify(nextTrackPoints);
    localStorage.setItem('arahalam_track_points', serialized);

    // Ubah state aktif hanya setelah penulisan LocalStorage berhasil.
    trackPoints = nextTrackPoints;
    trackStorageWarningShown = false;
    updateTrackUI();
    return true;
  } catch (error) {
    console.error('Gagal menyimpan rekaman track:', error);
    if (!trackStorageWarningShown) {
      alert('Penyimpanan track gagal. Data sebelumnya tetap dipertahankan; periksa ruang penyimpanan perangkat.');
      trackStorageWarningShown = true;
    }
    return false;
  }
}

function getTrackDistanceMeters() {
  if (trackPoints.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < trackPoints.length; i++) {
    const previous = trackPoints[i - 1];
    const current = trackPoints[i];
    const previousSegment = Number.isInteger(previous.segment) ? previous.segment : 0;
    const currentSegment = Number.isInteger(current.segment) ? current.segment : 0;
    if (previousSegment !== currentSegment) continue;
    const distance = calculateDistance(previous.lat, previous.lon, current.lat, current.lon);
    if (Number.isFinite(distance)) total += distance;
  }
  return total;
}

function updateTrackUI() {
  const distM = getTrackDistanceMeters();
  const distText = `${(distM / 1000).toFixed(2)} km`;

  if (trackInfoBadge) {
    trackInfoBadge.textContent = `Jejak: ${distText} (${trackPoints.length} ttk)`;
  }

  if (!map) return;
  if (trackPolyline) {
    map.removeLayer(trackPolyline);
    trackPolyline = null;
  }
  const segments = new Map();
  trackPoints.forEach((point) => {
    const segment = Number.isInteger(point.segment) ? point.segment : 0;
    if (!segments.has(segment)) segments.set(segment, []);
    segments.get(segment).push([point.lat, point.lon]);
  });
  const polylines = Array.from(segments.values())
    .filter((points) => points.length >= 2)
    .map((points) => L.polyline(points, {
      color: '#00e5ff',
      weight: 3.5,
      opacity: 0.9
    }));
  if (polylines.length) {
    trackPolyline = L.layerGroup(polylines).addTo(map);
  }
}

function recordTrackPoint(pos) {
  if (!isRecordingTrack || !pos || gpsSignalState !== 'locked') return;

  const lat = Number(pos.lat);
  const lon = Number(pos.lon);
  const accuracy = Number(pos.accuracy);
  const now = Date.now();
  const candidateTimestamp = Number(pos._lastTs);

  // Hanya simpan titik dengan koordinat dan akurasi GPS yang valid.
  if (
    !Number.isFinite(lat) || lat < -90 || lat > 90 ||
    !Number.isFinite(lon) || lon < -180 || lon > 180 ||
    !Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 40
  ) {
    return;
  }

  // Timestamp harus valid dan berurutan maju dalam segmen yang sama.
  // Jangan mengganti timestamp rusak dengan waktu perangkat karena dapat
  // menyamarkan data GPS yang tidak konsisten.
  if (
    !Number.isFinite(candidateTimestamp) ||
    candidateTimestamp <= 0 ||
    candidateTimestamp > now + 60000
  ) {
    console.warn('Track point ditolak: timestamp tidak valid.');
    return;
  }

  const timestamp = candidateTimestamp;
  const speed = Number.isFinite(pos.speed) && pos.speed >= 0
    ? pos.speed
    : 0;
  const altitude = Number.isFinite(pos.altitude)
    ? pos.altitude
    : null;

  const point = {
    lat,
    lon,
    segment: trackSegmentId,
    ts: timestamp,
    accuracy,
    speed,
    altitude
  };

  // Cari titik terakhir pada segmen aktif saja. Titik dari segmen GPS
  // sebelumnya tidak boleh menentukan apakah titik awal segmen baru disimpan.
  let lastInSegment = null;
  for (let i = trackPoints.length - 1; i >= 0; i--) {
    const saved = trackPoints[i];
    const savedSegment = Number.isInteger(saved.segment) ? saved.segment : 0;
    if (savedSegment === trackSegmentId) {
      lastInSegment = saved;
      break;
    }
  }

  // Awal segmen baru selalu disimpan, meskipun dekat dengan segmen lama.
  if (!lastInSegment) {
    saveTrackToStorage([...trackPoints, point]);
    return;
  }

  // Tolak timestamp duplikat atau mundur pada segmen aktif.
  if (!Number.isFinite(lastInSegment.ts) || timestamp <= lastInSegment.ts) {
    console.warn('Track point ditolak: urutan timestamp tidak valid.');
    return;
  }

  const movedMeters = calculateDistance(
    lastInSegment.lat,
    lastInSegment.lon,
    point.lat,
    point.lon
  );

  // Abaikan pergeseran kecil hanya di dalam segmen yang sama.
  if (Number.isFinite(movedMeters) && movedMeters >= 4) {
    saveTrackToStorage([...trackPoints, point]);
  }
}

function updateTrackRecordingUI() {
  if (!btnToggleTrack) return;

  btnToggleTrack.textContent = isRecordingTrack ? '⏹️ Stop' : '⏺️ Rekam';
  btnToggleTrack.classList.toggle('recording', isRecordingTrack);
  btnToggleTrack.setAttribute('aria-pressed', String(isRecordingTrack));
}

if (btnToggleTrack) {
  btnToggleTrack.addEventListener('click', () => {
    // Stop selalu diizinkan, termasuk ketika sinyal GPS sedang hilang.
    if (isRecordingTrack) {
      isRecordingTrack = false;
      updateTrackRecordingUI();
      return;
    }

    // Jangan tampilkan status "merekam" sebelum posisi GPS valid tersedia.
    if (gpsSignalState !== 'locked' || !currentPos) {
      alert('Tunggu sampai GPS terkunci sebelum memulai rekaman track.');
      return;
    }

    // Setiap sesi baru setelah Stop dipisahkan dari sesi sebelumnya.
    if (hasStartedTrackRecording && trackPoints.length > 0) {
      trackSegmentId += 1;
    }

    isRecordingTrack = true;
    hasStartedTrackRecording = true;
    updateTrackRecordingUI();
    recordTrackPoint(currentPos);
  });
}

if (btnClearTrack) {
  btnClearTrack.addEventListener('click', () => {
    if (!trackPoints.length) return;
    if (!window.confirm('Hapus seluruh riwayat track yang tersimpan?')) return;

    // Riwayat baru dikosongkan di memori setelah penyimpanan kosong berhasil.
    if (saveTrackToStorage([])) {
      trackSegmentId += 1;
      hasStartedTrackRecording = false;
    }
  });
}

// Median filter untuk menstabilkan telemetri tanpa mengubah koordinat mentah.
function getMedianSample(samples) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function addGpsSample(samples, value) {
  if (!Number.isFinite(value)) return getMedianSample(samples);
  samples.push(value);
  if (samples.length > GPS_FILTER_WINDOW) samples.shift();
  return getMedianSample(samples);
}

// Hysteresis mencegah status diam/bergerak berubah karena satu sampel GPS.
function updateMovementState(speedMs, displacementMeters, displacementThreshold) {
  if (!Number.isFinite(speedMs) || !Number.isFinite(displacementMeters)) {
    movingEvidenceCount = 0;
    stationaryEvidenceCount = 0;
    return movementState;
  }

  const hasMovementEvidence =
    speedMs >= MOVING_SPEED_THRESHOLD &&
    displacementMeters >= displacementThreshold;
  const hasStationaryEvidence =
    speedMs <= STATIONARY_SPEED_THRESHOLD &&
    displacementMeters < displacementThreshold;

  if (hasMovementEvidence) {
    movingEvidenceCount++;
    stationaryEvidenceCount = 0;
    if (movingEvidenceCount >= MOVING_CONFIRM_SAMPLES) {
      movementState = 'moving';
    }
  } else if (hasStationaryEvidence) {
    stationaryEvidenceCount++;
    movingEvidenceCount = 0;
    if (stationaryEvidenceCount >= STATIONARY_CONFIRM_SAMPLES) {
      movementState = 'stationary';
    }
  } else {
    movingEvidenceCount = 0;
    stationaryEvidenceCount = 0;
  }

  return movementState;
}

// GPS Anti-Drift & Anti-Speed-Noise
// GPS Lifecycle: cegah watcher ganda dan sediakan penghentian yang eksplisit.

function stopGPS() {
  if (gpsWatchId !== null && 'geolocation' in navigator) {
    navigator.geolocation.clearWatch(gpsWatchId);
  }
  gpsWatchId = null;
}

function startGPS() {
  // Pemanggilan berulang tidak boleh membuat watcher GPS baru.
  if (gpsWatchId !== null) return;

  if (!navigator.geolocation || typeof navigator.geolocation.watchPosition !== 'function') {
    if (currentCoordsEl) currentCoordsEl.textContent = 'Perangkat tidak mendukung GPS';
    if (gpsStatusEl) {
      gpsStatusEl.textContent = 'GPS tidak tersedia';
      gpsStatusEl.className = 'status-badge searching';
    }
    return;
  }

  try {
    gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        // Tolak fix yang tidak memiliki struktur, koordinat, akurasi, atau waktu valid.
        if (!pos || !pos.coords) {
          console.warn('GPS fix ditolak: data koordinat tidak tersedia.');
          return;
        }

        const { latitude, longitude, accuracy, speed, altitude, altitudeAccuracy } = pos.coords;
        const timestamp = pos.timestamp;
        const now = Date.now();
        const validCoordinates =
          Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
          Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
        const validAccuracy = Number.isFinite(accuracy) && accuracy > 0;
        const validTimestamp =
          Number.isFinite(timestamp) && timestamp > 0 &&
          timestamp <= now + 60000 && now - timestamp <= 60000;

        if (!validCoordinates || !validAccuracy || !validTimestamp) {
          console.warn('GPS fix ditolak: koordinat, akurasi, atau timestamp tidak valid.');
          if (gpsStatusEl) {
            gpsStatusEl.textContent = 'Menunggu data GPS valid';
            gpsStatusEl.className = 'status-badge searching';
          }
          return;
        }

        // Pulihkan sesi GPS setelah jeda: jangan campur filter/posisi lama dengan fix baru.
        const gpsRecovery = lastGpsFixTime > 0 && now - lastGpsFixTime > GPS_STALE_TIMEOUT_MS;
        if (gpsRecovery) {
          gpsAccuracySamples = [];
          gpsAltitudeSamples = [];
          gpsSpeedSamples = [];
          movementState = 'unknown';
          movingEvidenceCount = 0;
          stationaryEvidenceCount = 0;
          rawFilteredPos = null;
          currentPos = null;
          smoothedHeading = null;
          trackSegmentId += 1;
        }

        // Tolak fix yang datang terlambat atau berurutan mundur.
        // Timestamp harus selalu maju dalam satu sesi GPS yang sama.
        if (currentPos && Number.isFinite(currentPos._lastTs)) {
          if (timestamp <= currentPos._lastTs) {
            console.warn('GPS fix ditolak: timestamp duplikat atau tidak berurutan.');
            return;
          }

          // Batasi perpindahan berdasarkan waktu dan batas kecepatan sistem.
          // Toleransi akurasi ditambahkan agar perubahan posisi normal tidak terpotong.
          const elapsedSeconds = (timestamp - currentPos._lastTs) / 1000;
          const displacement = rawFilteredPos
            ? calculateDistance(rawFilteredPos.lat, rawFilteredPos.lon, latitude, longitude)
            : 0;
          const accuracyAllowance =
            accuracy + (Number.isFinite(currentPos.accuracy) ? currentPos.accuracy : accuracy);
          const maxPlausibleDisplacement =
            (60 * elapsedSeconds) + (accuracyAllowance * 2) + 10;

          if (
            !Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0 ||
            !Number.isFinite(displacement) ||
            displacement > maxPlausibleDisplacement
          ) {
            console.warn('GPS fix ditolak: perpindahan tidak konsisten dengan waktu dan akurasi.');
            return;
          }
        }

        const acc = accuracy;
        const baselineAccuracy = getMedianSample(gpsAccuracySamples);

        // Deteksi lonjakan akurasi buruk terhadap median fix yang sebelumnya diterima.
        // Jangan masukkan outlier ke jendela median dan jangan segarkan waktu fix valid.
        if (
          currentPos &&
          Number.isFinite(baselineAccuracy) &&
          acc > 35 &&
          acc > baselineAccuracy * 2
        ) {
          if (gpsAccuracyEl) {
            gpsAccuracyEl.textContent = `Akurasi: ±${Math.round(acc)} m (difilter)`;
          }
          console.warn('GPS fix ditolak: lonjakan nilai akurasi terhadap baseline.');
          return;
        }

        const displayAccuracy = addGpsSample(gpsAccuracySamples, acc);

        // Hanya fix yang lolos validasi dan filter yang menyegarkan status GPS.
        lastGpsFixTime = now;
        // Kecepatan GPS harus finite, non-negatif, dan dalam batas plausibel.
        // Nilai di luar batas diabaikan; estimasi jarak/waktu dapat menjadi fallback.
        // Jangan biarkan fix berakurasi buruk menggerakkan marker atau menghasilkan speed semu.
        const positionQuality = acc <= 5 ? 'excellent' : acc <= 10 ? 'good' : acc <= 25 ? 'fair' : 'poor';
        const validSpeed = (positionQuality === 'excellent' || positionQuality === 'good') &&
          Number.isFinite(speed) && speed >= 0 && speed <= 60 ? speed : null;
        // Android tidak selalu menyediakan altitudeAccuracy. Jangan buang altitude
        // yang valid hanya karena properti estimasi akurasinya tidak tersedia.
        const validAltitude = Number.isFinite(altitude) && altitude >= -1000 && altitude <= 10000
          ? altitude : null;
        if (validAltitude === null) gpsAltitudeSamples = [];
        const displayAltitude = validAltitude !== null
          ? addGpsSample(gpsAltitudeSamples, validAltitude) : null;
        let cleanSpeedMs = validSpeed;
        let movementDistanceMeters = 0;
        const movementDistanceThreshold = Math.max(2.5, Math.min(acc * 0.35, 6));
        const isFirstFix = !rawFilteredPos;

        if (positionQuality === 'poor' && !isFirstFix) {
          // Tahan koordinat terakhir saat ketidakpastian posisi terlalu besar.
          movementState = 'unknown';
          movingEvidenceCount = 0;
          stationaryEvidenceCount = 0;
          gpsSpeedSamples = [];
          currentPos = {
            ...currentPos, accuracy: acc, displayAccuracy,
            speed: null, displaySpeed: null,
            altitude: null, displayAltitude: null,
            positionQuality: 'poor', _lastTs: timestamp
          };
        } else if (isFirstFix) {
          rawFilteredPos = { lat: latitude, lon: longitude };
          // Fix pertama belum menyediakan bukti perpindahan untuk menghitung speed.
          cleanSpeedMs = null;
          const displaySpeed = null;
          currentPos = {
            lat: latitude,
            lon: longitude,
            accuracy: acc,
            speed: cleanSpeedMs,
            displaySpeed,
            altitude: validAltitude,
            displayAltitude,
            displayAccuracy,
            positionQuality,
            _lastTs: timestamp
          };
        } else {
          const movedMeters = calculateDistance(rawFilteredPos.lat, rawFilteredPos.lon, latitude, longitude);
          movementDistanceMeters = movedMeters;
          const hasReliableDisplacement =
            (positionQuality === 'excellent' || positionQuality === 'good') && movedMeters >= movementDistanceThreshold;

          if (!hasReliableDisplacement) {
            // Kecepatan mentah tidak dipercaya tanpa konfirmasi perpindahan.
            cleanSpeedMs = validSpeed !== null && validSpeed <= STATIONARY_SPEED_THRESHOLD ? 0 : null;
            const displaySpeed = cleanSpeedMs === 0 ? addGpsSample(gpsSpeedSamples, 0) : null;
            currentPos = {
              ...currentPos,
              accuracy: acc,
              displayAccuracy,
              speed: cleanSpeedMs,
              displaySpeed,
              altitude: validAltitude,
              displayAltitude,
              positionQuality,
              _lastTs: timestamp
            };
          } else {
            const alpha = acc <= 5 ? 0.25 : acc <= 10 ? 0.35 : 0.2;
            rawFilteredPos.lat += alpha * (latitude - rawFilteredPos.lat);
            rawFilteredPos.lon += alpha * (longitude - rawFilteredPos.lon);

            // Fallback posisi-kecepatan hanya boleh dipakai pada fix sangat akurat.
            if (validSpeed === null && acc <= 10 && currentPos.accuracy <= 10 && currentPos._lastTs) {
              const dtSec = (timestamp - currentPos._lastTs) / 1000;
              if (dtSec > 0.5 && dtSec < 5 && movedMeters >= 4) {
                cleanSpeedMs = movedMeters / dtSec;
              }
            }
            if (cleanSpeedMs !== null && cleanSpeedMs < 0.65) cleanSpeedMs = 0;
            if (cleanSpeedMs !== null && movedMeters < movementDistanceThreshold) cleanSpeedMs = null;
            const displaySpeed = cleanSpeedMs !== null
              ? addGpsSample(gpsSpeedSamples, cleanSpeedMs) : null;
            currentPos = {
              lat: rawFilteredPos.lat,
              lon: rawFilteredPos.lon,
              accuracy: acc,
              displayAccuracy,
              speed: cleanSpeedMs,
              displaySpeed,
              altitude: validAltitude,
              displayAltitude,
              positionQuality,
              _lastTs: timestamp
            };
          }
        }

        if (!isFirstFix) {
          const previousMovementState = movementState;
          if (positionQuality !== 'excellent' && positionQuality !== 'good') {
            movementState = 'unknown';
            movingEvidenceCount = 0;
            stationaryEvidenceCount = 0;
          }
          const nextMovementState = positionQuality === 'excellent' || positionQuality === 'good'
            ? updateMovementState(cleanSpeedMs, movementDistanceMeters, movementDistanceThreshold)
            : 'unknown';

          // Bersihkan median lintas transisi agar nilai lama tidak menahan status baru.
          if (nextMovementState !== previousMovementState && nextMovementState !== 'unknown') {
            gpsSpeedSamples = [cleanSpeedMs];
          }

          currentPos.movementState = nextMovementState;
          currentPos.isMoving = nextMovementState === 'moving';
          if (nextMovementState === 'stationary') {
            currentPos.displaySpeed = 0;
          } else if (nextMovementState === 'moving') {
            currentPos.displaySpeed = getMedianSample(gpsSpeedSamples);
          }
        } else {
          currentPos.movementState = 'unknown';
          currentPos.isMoving = null;
        }

        markGpsSignalState('locked');
        gpsStatusEl.textContent = positionQuality === 'excellent' ? 'GPS Sangat Baik' : positionQuality === 'good' ? 'GPS Baik' : positionQuality === 'fair' ? 'GPS Sedang • posisi ditahan' : 'GPS Lemah • posisi ditahan';
        gpsStatusEl.className = positionQuality === 'excellent' || positionQuality === 'good' ? 'status-badge locked' : 'status-badge searching';

        currentCoordsEl.textContent = formatCoordsPair(currentPos.lat, currentPos.lon);
        gpsAccuracyEl.textContent = `Akurasi: ±${Math.round(currentPos.displayAccuracy ?? currentPos.accuracy)} m (median)`;

        recordTrackPoint(currentPos);
        updateTelemetry();
        updateMapPosition(isFirstFix);
      },
      (err) => {
        const errorMessage = err && err.message ? err.message : 'Unknown error';
        if (err && err.code === 1) {
          markGpsSignalState('denied');
        } else {
          markGpsSignalState('unavailable');
        }
        console.warn('GPS Error:', errorMessage);

        // Izin ditolak tidak akan pulih dengan watcher yang sama.
        // Hentikan watcher agar pengguna dapat memberi izin lalu memulai ulang.
        if (err && err.code === 1) stopGPS();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  } catch (err) {
    gpsWatchId = null;
    if (gpsStatusEl) {
      gpsStatusEl.textContent = 'Gagal memulai GPS';
      gpsStatusEl.className = 'status-badge searching';
    }
    console.warn('GPS start failed:', err);
  }
}

// Kompas Halus
function startCompass() {
  const handleOrientation = (event) => {
    let heading = null;
    if (event.webkitCompassHeading !== undefined && event.webkitCompassHeading !== null) {
      heading = event.webkitCompassHeading;
    } else if (event.alpha !== null && event.alpha !== undefined) {
      heading = 360 - event.alpha;
    }

    if (heading !== null && !isNaN(heading)) {
      const norm = (heading + 360) % 360;
      if (smoothedHeading === null) {
        smoothedHeading = norm;
      } else {
        let diff = ((norm - smoothedHeading + 540) % 360) - 180;
        smoothedHeading = (smoothedHeading + 0.2 * diff + 360) % 360;
      }
      deviceHeading = smoothedHeading;
      compassDialEl.style.transform = `rotate(${-deviceHeading}deg)`;
      headingDegEl.textContent = `${Math.round(deviceHeading)}°`;
      updateArrowDirection();
    }
  };

  if ('ondeviceorientationabsolute' in window) {
    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
  }
  window.addEventListener('deviceorientation', handleOrientation, true);
}

// Haversine: hasil jarak meter dengan validasi koordinat dan batas numerik.
function calculateDistance(lat1, lon1, lat2, lon2) {
  return window.ArahAlamNavigation.distanceMeters(lat1, lon1, lat2, lon2);
}

function calculateBearing(lat1, lon1, lat2, lon2) {
  return window.ArahAlamNavigation.initialBearing(lat1, lon1, lat2, lon2);
}

// ETA adalah estimasi durasi garis lurus, bukan waktu tiba yang dijamin.
function formatETA(distMeters, speedMs) {
  const totalSeconds = window.ArahAlamNavigation.etaSeconds(distMeters, speedMs);
  if (totalSeconds === null) return 'ETA: --';
  if (totalSeconds < 60) return `ETA: ${totalSeconds} dtk`;
  if (totalSeconds < 3600) return `ETA: ${Math.round(totalSeconds / 60)} mnt`;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `ETA: ${hours}j ${minutes}m`;
}

// Konversi kecepatan selalu berawal dari meter per detik (m/s).
const MS_TO_KNOTS = 1.943844;
const MS_TO_KMH = 3.6;

function getDisplaySpeedMs() {
  if (!currentPos || gpsSignalState !== 'locked') return null;
  const rawSpeed = currentPos.displaySpeed ?? currentPos.speed;
  if (rawSpeed === null || rawSpeed === undefined) return null;
  const speed = Number(rawSpeed);
  return Number.isFinite(speed) && speed >= 0 ? speed : null;
}

function formatSpeed(speedMs) {
  if (!Number.isFinite(speedMs) || speedMs < 0) return '--';
  return isMarineMode
    ? `${(speedMs * MS_TO_KNOTS).toFixed(1)} knot`
    : `${(speedMs * MS_TO_KMH).toFixed(1)} km/j`;
}

function updateTelemetry() {
  if (!currentPos) return;

  const speedForDisplay = getDisplaySpeedMs();
  valSpeedEl.textContent = formatSpeed(speedForDisplay);

  const altitudeForDisplay = currentPos.displayAltitude ?? currentPos.altitude;
  valAltitudeEl.textContent =
    altitudeForDisplay !== null && altitudeForDisplay !== undefined
      ? `${Math.round(altitudeForDisplay)} mdpl`
      : '-- mdpl';

  if (activeTarget) {
    const distMeters = calculateDistance(currentPos.lat, currentPos.lon, activeTarget.lat, activeTarget.lon);
    const bearing = calculateBearing(currentPos.lat, currentPos.lon, activeTarget.lat, activeTarget.lon);

    if (!Number.isFinite(distMeters)) {
      valDistanceEl.textContent = '--';
      valBearingEl.textContent = '--°';
      if (valEtaEl) valEtaEl.textContent = 'ETA: --';
      targetArrowWrapperEl.classList.add('hidden');
      return;
    }

    // Saat tiba tepat di koordinat waypoint, jarak tetap 0; bearing tidak terdefinisi.
    valBearingEl.textContent = Number.isFinite(bearing) ? `${Math.round(bearing)}°` : '--°';
    if (valEtaEl) {
      // ETA memakai sumber kecepatan terfilter yang sama dengan tampilan speed.
      // Saat status diam, ETA sengaja tidak dihitung.
      const speedForEta = currentPos.movementState === 'stationary'
        ? 0
        : getDisplaySpeedMs();
      valEtaEl.textContent = formatETA(distMeters, speedForEta);
    }

    valDistanceEl.textContent = `${(distMeters / 1000).toFixed(2)} km`;

    updateArrowDirection(bearing);
  } else {
    valDistanceEl.textContent = '--';
    valBearingEl.textContent = '--°';
    if (valEtaEl) valEtaEl.textContent = 'ETA: --';
  }
}

function updateArrowDirection(precomputedBearing = null) {
  if (!activeTarget || !currentPos || gpsSignalState !== 'locked') {
    targetArrowWrapperEl.classList.add('hidden');
    return;
  }
  targetArrowWrapperEl.classList.remove('hidden');
  const bearing =
    precomputedBearing !== null
      ? precomputedBearing
      : calculateBearing(currentPos.lat, currentPos.lon, activeTarget.lat, activeTarget.lon);

  if (!Number.isFinite(bearing)) {
    targetArrowWrapperEl.classList.add('hidden');
    return;
  }
  const relativeAngle = (bearing - deviceHeading + 360) % 360;
  targetArrowWrapperEl.style.transform = `rotate(${relativeAngle}deg)`;
}

// ArahAlam mode laut: jarak kilometer dan kecepatan knot.
unitToggleBtn.textContent = '🌊 Laut';
unitToggleBtn.title = 'Mode laut aktif';
unitToggleBtn.disabled = true;

// Layar Tetap Menyala
let wakeLockSentinel = null;
const wakeLockBtn = document.getElementById('wakelock-toggle');

async function toggleWakeLock() {
  if (!('wakeLock' in navigator)) {
    alert('Perangkat belum mendukung Wake Lock otomatis.');
    return;
  }
  try {
    if (!wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockBtn.textContent = '🔆 Nyala';
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
        wakeLockBtn.textContent = '💡 Layar';
      });
    } else {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
      wakeLockBtn.textContent = '💡 Layar';
    }
  } catch (_) {}
}

if (wakeLockBtn) {
  wakeLockBtn.addEventListener('click', toggleWakeLock);
}

// Waypoints & Backup/Restore
function parseWaypointCoordinate(value, min, max) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;

  const parsed = typeof value === 'string' ? Number(value.trim()) : value;
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

function normalizeWaypoint(item, fallbackId = Date.now()) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;

  const lat = parseWaypointCoordinate(item.lat, -90, 90);
  const lon = parseWaypointCoordinate(item.lon, -180, 180);
  if (lat === null || lon === null) return null;

  const rawName = typeof item.name === 'string'
    ? item.name.replace(/[\u0000-\u001F\u007F]/g, '').trim()
    : '';
  const name = (rawName || 'Titik Tanpa Nama').slice(0, 80);

  const rawId = typeof item.id === 'number' || typeof item.id === 'string'
    ? Number(item.id)
    : NaN;
  const safeFallbackId = Number.isSafeInteger(fallbackId) && fallbackId > 0
    ? fallbackId
    : Date.now();
  const id = Number.isSafeInteger(rawId) && rawId > 0
    ? rawId
    : safeFallbackId;

  return { id, name, lat, lon };
}

function normalizeStoredTrackPoints(points) {
  if (!Array.isArray(points)) return { points: [], skipped: 0, repaired: 0 };

  const normalized = [];
  const lastTimestampBySegment = new Map();
  const segmentRemap = new Map();
  let maxSegment = points.reduce((max, item) => {
    const segment = item && Number.isSafeInteger(item.segment) && item.segment >= 0
      ? item.segment
      : 0;
    return Math.max(max, segment);
  }, 0);
  let skipped = 0;
  let repaired = 0;

  points.forEach((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      skipped += 1;
      return;
    }

    const hasLat = item.lat !== null && item.lat !== undefined && String(item.lat).trim() !== '';
    const hasLon = item.lon !== null && item.lon !== undefined && String(item.lon).trim() !== '';
    const lat = hasLat ? Number(item.lat) : NaN;
    const lon = hasLon ? Number(item.lon) : NaN;
    const rawTimestamp = item.ts !== undefined ? item.ts : item.timestamp;
    const timestamp = rawTimestamp !== null && rawTimestamp !== undefined &&
      String(rawTimestamp).trim() !== '' ? Number(rawTimestamp) : NaN;

    if (
      !Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lon) || lon < -180 || lon > 180 ||
      !Number.isFinite(timestamp) || timestamp <= 0 ||
      timestamp > Date.now() + 60000
    ) {
      skipped += 1;
      return;
    }

    const sourceSegment = Number.isSafeInteger(item.segment) && item.segment >= 0
      ? item.segment
      : 0;
    if (sourceSegment !== item.segment) repaired += 1;

    let segment = segmentRemap.has(sourceSegment)
      ? segmentRemap.get(sourceSegment)
      : sourceSegment;
    const previousTimestamp = lastTimestampBySegment.get(segment);
    if (previousTimestamp !== undefined && timestamp <= previousTimestamp) {
      // Setelah urutan waktu rusak, lanjutkan seluruh titik berikutnya pada
      // segmen hasil pemetaan agar tidak membuat segmen satu titik berulang.
      maxSegment += 1;
      segment = maxSegment;
      segmentRemap.set(sourceSegment, segment);
      repaired += 1;
    }

    const rawAccuracy = item.accuracy;
    const accuracy = rawAccuracy !== null && rawAccuracy !== undefined &&
      String(rawAccuracy).trim() !== '' && Number.isFinite(Number(rawAccuracy)) &&
      Number(rawAccuracy) > 0
      ? Number(rawAccuracy)
      : null;
    const rawSpeed = item.speed;
    const speed = rawSpeed !== null && rawSpeed !== undefined &&
      String(rawSpeed).trim() !== '' && Number.isFinite(Number(rawSpeed)) &&
      Number(rawSpeed) >= 0
      ? Number(rawSpeed)
      : 0;
    const rawAltitude = item.altitude;
    const altitude = rawAltitude !== null && rawAltitude !== undefined &&
      String(rawAltitude).trim() !== '' && Number.isFinite(Number(rawAltitude))
      ? Number(rawAltitude)
      : null;

    if (accuracy !== rawAccuracy || speed !== rawSpeed || altitude !== rawAltitude) {
      repaired += 1;
    }

    normalized.push({ lat, lon, segment, ts: timestamp, accuracy, speed, altitude });
    lastTimestampBySegment.set(segment, timestamp);
  });

  return { points: normalized, skipped, repaired };
}

function loadTrackPointsFromStorage() {
  try {
    const raw = localStorage.getItem('arahalam_track_points');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn('Data track tersimpan bukan array. Data asli tidak dihapus.');
      return [];
    }

    const result = normalizeStoredTrackPoints(parsed);
    if (result.skipped || result.repaired) {
      console.warn(
        `Pemulihan track: ${result.points.length} titik dipertahankan, ${result.skipped} dilewati, ${result.repaired} diperbaiki. Penyimpanan asli belum diubah.`
      );
    }
    return result.points;
  } catch (error) {
    console.warn('Rekaman track tidak dapat dibaca dari penyimpanan:', error);
    return [];
  }
}

function loadWaypointsFromStorage() {
  try {
    const raw = localStorage.getItem('arahalam_waypoints');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn('Data waypoint tersimpan bukan array; data asli dipertahankan.');
      return [];
    }

    const usedIds = new Set();
    const valid = [];
    parsed.forEach((item, index) => {
      let waypoint = normalizeWaypoint(item, Date.now() + index);
      if (!waypoint) return;
      if (usedIds.has(waypoint.id)) {
        waypoint = { ...waypoint, id: Date.now() + index + valid.length + 1 };
        while (usedIds.has(waypoint.id)) waypoint.id += 1;
      }
      usedIds.add(waypoint.id);
      valid.push(waypoint);
    });
    return valid;
  } catch (error) {
    console.warn('Gagal membaca waypoint tersimpan. Data asli tidak dihapus:', error);
    return [];
  }
}

function saveWaypointsToStorage(nextWaypoints = waypoints) {
  const usedIds = new Set();
  const candidate = nextWaypoints
    .map((item, index) => normalizeWaypoint(item, Date.now() + index))
    .filter((item) => {
      if (!item || usedIds.has(item.id)) return false;
      usedIds.add(item.id);
      return true;
    });

  try {
    localStorage.setItem('arahalam_waypoints', JSON.stringify(candidate));
  } catch (error) {
    console.error('Gagal menyimpan waypoint:', error);
    alert('Penyimpanan waypoint gagal. Perubahan dibatalkan dan data sebelumnya tetap digunakan. Periksa ruang penyimpanan atau izin penyimpanan aplikasi.');
    return false;
  }

  waypoints = candidate;
  updateWaypointCount();
  renderWaypointList();
  renderMapWaypoints();
  return true;
}

function updateWaypointCount() {
  wpCountEl.textContent = waypoints.length;
}

const ACTIVE_WAYPOINT_STORAGE_KEY = 'arahalam_active_waypoint_id';

function persistActiveWaypointId(id) {
  try {
    if (id === null || id === undefined) {
      localStorage.removeItem(ACTIVE_WAYPOINT_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_WAYPOINT_STORAGE_KEY, String(id));
    }
    return true;
  } catch (error) {
    console.warn('Gagal menyimpan tujuan aktif:', error);
    return false;
  }
}

function restoreActiveWaypoint() {
  try {
    const rawId = localStorage.getItem(ACTIVE_WAYPOINT_STORAGE_KEY);
    if (rawId === null) return;
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      persistActiveWaypointId(null);
      return;
    }
    const savedWaypoint = waypoints.find((wp) => wp.id === id);
    if (savedWaypoint) {
      setActiveTarget(savedWaypoint, false);
    } else {
      persistActiveWaypointId(null);
    }
  } catch (error) {
    console.warn('Gagal memulihkan tujuan aktif:', error);
  }
}

function setActiveTarget(wp, persist = true) {
  if (!wp || !Number.isSafeInteger(wp.id) ||
      !Number.isFinite(wp.lat) || !Number.isFinite(wp.lon)) return false;
  if (persist && !persistActiveWaypointId(wp.id)) {
    alert('Tujuan tidak diubah karena status tujuan aktif gagal disimpan.');
    return false;
  }
  activeTarget = wp;
  activeTargetNameEl.textContent = wp.name;
  activeTargetCoordsEl.textContent = formatCoordsPair(wp.lat, wp.lon);
  btnClearTarget.classList.remove('hidden');
  updateTelemetry();
  syncWaypointMarkerState();
  updateTargetLineOnMap();
  return true;
}

function clearActiveTarget(forceClear = false) {
  const persisted = persistActiveWaypointId(null);
  if (!persisted && !forceClear) {
    alert('Tujuan tetap aktif karena perubahan penyimpanan gagal. Coba lagi setelah ruang penyimpanan tersedia.');
    return false;
  }
  if (!persisted) {
    console.warn('ID tujuan lama tidak dapat dihapus; akan divalidasi kembali saat aplikasi dibuka.');
  }
  activeTarget = null;
  activeTargetNameEl.textContent = 'Belum ada tujuan dipilih';
  activeTargetCoordsEl.textContent = '-- , --';
  if (valEtaEl) valEtaEl.textContent = 'ETA: --';
  btnClearTarget.classList.add('hidden');
  targetArrowWrapperEl.classList.add('hidden');
  updateTelemetry();
  syncWaypointMarkerState();
  updateTargetLineOnMap();
  return true;
}

btnClearTarget.addEventListener('click', clearActiveTarget);
restoreActiveWaypoint();

const modalSaveCurrent = document.getElementById('modal-save-current');
document.getElementById('btn-save-spot').addEventListener('click', () => {
  if (!currentPos || gpsSignalState !== 'locked') {
    alert('Tunggu hingga sinyal GPS terkunci terlebih dahulu.');
    return;
  }
  pendingSaveCoords = { lat: currentPos.lat, lon: currentPos.lon };
  document.getElementById('modal-save-title').textContent = 'Tandai Lokasi Saat Ini';
  document.getElementById('save-preview-coords').textContent =
    `Koordinat: ${currentPos.lat.toFixed(6)}, ${currentPos.lon.toFixed(6)}`;
  document.getElementById('input-current-name').value = `Titik #${waypoints.length + 1}`;
  modalSaveCurrent.classList.remove('hidden');
});

document.getElementById('btn-close-save').addEventListener('click', () => {
  modalSaveCurrent.classList.add('hidden');
  pendingSaveCoords = null;
});

document.getElementById('btn-confirm-save').addEventListener('click', () => {
  if (!pendingSaveCoords) return;
  const enteredName = document.getElementById('input-current-name').value.trim();
  const name = (enteredName || `Titik #${waypoints.length + 1}`).slice(0, 80);
  const newWp = normalizeWaypoint({
    id: Date.now(),
    name,
    lat: pendingSaveCoords.lat,
    lon: pendingSaveCoords.lon
  });
  if (!newWp) {
    alert('Koordinat waypoint tidak valid. Lokasi tidak disimpan.');
    return;
  }
  if (!saveWaypointsToStorage([newWp, ...waypoints])) return;
  setActiveTarget(newWp);
  modalSaveCurrent.classList.add('hidden');
  pendingSaveCoords = null;
});

const modalWaypoints = document.getElementById('modal-waypoints');
document.getElementById('btn-open-waypoints').addEventListener('click', () => {
  renderWaypointList();
  modalWaypoints.classList.remove('hidden');
});

document.getElementById('btn-close-modal').addEventListener('click', () => {
  modalWaypoints.classList.add('hidden');
});

document.getElementById('btn-add-manual').addEventListener('click', () => {
  const name = document.getElementById('input-wp-name').value.trim();
  const latInput = document.getElementById('input-wp-lat').value.trim();
  const lonInput = document.getElementById('input-wp-lon').value.trim();
  const lat = Number(latInput);
  const lon = Number(lonInput);

  if (!name || name.length > 80 || !latInput || !lonInput ||
      !Number.isFinite(lat) || !Number.isFinite(lon) ||
      lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    alert('Masukkan nama (maksimal 80 karakter) serta koordinat Latitude dan Longitude yang valid.');
    return;
  }

  const newWaypoint = normalizeWaypoint({ id: Date.now(), name, lat, lon });
  if (!newWaypoint || !saveWaypointsToStorage([newWaypoint, ...waypoints])) return;

  document.getElementById('input-wp-name').value = '';
  document.getElementById('input-wp-lat').value = '';
  document.getElementById('input-wp-lon').value = '';
});

const backupArea = document.getElementById('backup-json-area');
const btnExportWp = document.getElementById('btn-export-wp');
const btnImportWp = document.getElementById('btn-import-wp');

if (btnExportWp && backupArea) {
  btnExportWp.addEventListener('click', async () => {
    const jsonStr = JSON.stringify(waypoints, null, 2);
    backupArea.value = jsonStr;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(jsonStr);
        alert('Backup titik lokasi disalin ke clipboard & kotak teks!');
      } else {
        alert('Backup titik lokasi ditampilkan di kotak teks.');
      }
    } catch (_) {
      alert('Backup titik lokasi ditampilkan di kotak teks.');
    }
  });
}

if (btnImportWp && backupArea) {
  btnImportWp.addEventListener('click', () => {
    const raw = backupArea.value.trim();
    const MAX_BACKUP_BYTES = 1024 * 1024;
    const MAX_WAYPOINTS = 5000;

    if (!raw) {
      alert('Tempelkan data JSON backup terlebih dahulu.');
      return;
    }

    if (new Blob([raw]).size > MAX_BACKUP_BYTES) {
      alert('Ukuran backup melebihi batas 1 MB. Impor dibatalkan.');
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      alert('Gagal membaca JSON. Pastikan teks backup lengkap dan valid.');
      return;
    }

    if (!Array.isArray(parsed)) {
      alert('Format backup tidak valid. Data harus berupa array waypoint.');
      return;
    }

    if (parsed.length === 0) {
      alert('Backup kosong. Daftar waypoint saat ini tidak diubah.');
      return;
    }

    if (parsed.length > MAX_WAYPOINTS) {
      alert(`Backup berisi lebih dari ${MAX_WAYPOINTS} titik. Impor dibatalkan.`);
      return;
    }

    const usedIds = new Set();
    const imported = [];
    let skipped = 0;
    parsed.forEach((item, index) => {
      let waypoint = normalizeWaypoint(item, Date.now() + index);
      if (!waypoint) {
        skipped += 1;
        return;
      }

      if (usedIds.has(waypoint.id)) {
        let replacementId = Date.now() + index + imported.length + 1;
        while (usedIds.has(replacementId)) replacementId += 1;
        waypoint = { ...waypoint, id: replacementId };
      }
      usedIds.add(waypoint.id);
      imported.push(waypoint);
    });

    if (imported.length === 0) {
      alert('Backup tidak memiliki waypoint valid. Data saat ini tetap dipertahankan.');
      return;
    }

    const confirmed = window.confirm(
      `Pulihkan ${imported.length} waypoint valid?` +
      (skipped ? `\n${skipped} data tidak valid akan dilewati.` : '') +
      '\nDaftar waypoint saat ini akan diganti.'
    );
    if (!confirmed) return;

    const previousTargetId = activeTarget ? activeTarget.id : null;
    if (!saveWaypointsToStorage(imported)) return;

    if (previousTargetId !== null) {
      const restoredTarget = waypoints.find((wp) => wp.id === previousTargetId);
      if (restoredTarget) {
        setActiveTarget(restoredTarget, false);
      } else {
        clearActiveTarget(true);
      }
    }

    editingWaypointId = null;
    renderWaypointList();
    alert(
      `Restore selesai: ${imported.length} waypoint dipulihkan` +
      (skipped ? `, ${skipped} data tidak valid dilewati.` : '.')
    );
  });
}

function renderWaypointList() {
  const listEl = document.getElementById('waypoint-list');
  listEl.innerHTML = '';

  if (waypoints.length === 0) {
    editingWaypointId = null;
    const empty = document.createElement('p');
    empty.className = 'waypoint-empty';
    empty.textContent = 'Belum ada titik lokasi tersimpan.';
    listEl.appendChild(empty);
    return;
  }

  waypoints.forEach((wp) => {
    const item = document.createElement('div');
    item.className = 'wp-item';

    if (editingWaypointId === wp.id) {
      const editor = document.createElement('div');
      editor.className = 'wp-edit-form';

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.maxLength = 80;
      nameInput.className = 'wp-edit-name';
      nameInput.value = wp.name;
      nameInput.setAttribute('aria-label', 'Nama waypoint');

      const coordInputs = document.createElement('div');
      coordInputs.className = 'coord-inputs';
      const latInput = document.createElement('input');
      latInput.type = 'number';
      latInput.step = 'any';
      latInput.className = 'wp-edit-lat';
      latInput.value = String(wp.lat);
      latInput.setAttribute('aria-label', 'Latitude waypoint');
      const lonInput = document.createElement('input');
      lonInput.type = 'number';
      lonInput.step = 'any';
      lonInput.className = 'wp-edit-lon';
      lonInput.value = String(wp.lon);
      lonInput.setAttribute('aria-label', 'Longitude waypoint');
      coordInputs.append(latInput, lonInput);

      const editActions = document.createElement('div');
      editActions.className = 'wp-edit-actions';
      const saveButton = document.createElement('button');
      saveButton.className = 'btn-go';
      saveButton.dataset.action = 'save-edit';
      saveButton.dataset.id = String(wp.id);
      saveButton.textContent = 'Simpan';
      const cancelButton = document.createElement('button');
      cancelButton.className = 'btn-secondary';
      cancelButton.dataset.action = 'cancel-edit';
      cancelButton.textContent = 'Batal';
      editActions.append(saveButton, cancelButton);
      editor.append(nameInput, coordInputs, editActions);
      item.appendChild(editor);
      listEl.appendChild(item);
      return;
    }

    const info = document.createElement('div');
    info.className = 'wp-item-info';
    const name = document.createElement('strong');
    const coordinates = document.createElement('small');
    name.textContent = wp.name;
    coordinates.textContent = `${wp.lat.toFixed(6)}, ${wp.lon.toFixed(6)}`;
    info.append(name, coordinates);

    const actions = document.createElement('div');
    actions.className = 'wp-actions';
    const goButton = document.createElement('button');
    goButton.className = 'btn-go';
    goButton.dataset.action = 'go';
    goButton.dataset.id = String(wp.id);
    goButton.textContent = 'Tuju';

    const editButton = document.createElement('button');
    editButton.className = 'btn-edit';
    editButton.dataset.action = 'edit';
    editButton.dataset.id = String(wp.id);
    editButton.textContent = 'Edit';

    const deleteButton = document.createElement('button');
    deleteButton.className = 'btn-del';
    deleteButton.dataset.action = 'delete';
    deleteButton.dataset.id = String(wp.id);
    deleteButton.textContent = 'Hapus';
    actions.append(goButton, editButton, deleteButton);

    item.append(info, actions);
    listEl.appendChild(item);
  });

  listEl.querySelectorAll('button[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action;
      const id = Number(button.dataset.id);

      if (action === 'cancel-edit') {
        editingWaypointId = null;
        renderWaypointList();
        return;
      }

      const selected = waypoints.find((wp) => wp.id === id);
      if (!selected) return;

      if (action === 'go') {
        setActiveTarget(selected);
        modalWaypoints.classList.add('hidden');
        focusWaypointOnMap(selected);
        return;
      }

      if (action === 'edit') {
        editingWaypointId = id;
        renderWaypointList();
        const input = listEl.querySelector('.wp-edit-name');
        if (input) input.focus();
        return;
      }

      if (action === 'save-edit') {
        const row = button.closest('.wp-edit-form');
        if (!row) return;
        const name = row.querySelector('.wp-edit-name').value.trim();
        const latText = row.querySelector('.wp-edit-lat').value.trim();
        const lonText = row.querySelector('.wp-edit-lon').value.trim();
        const lat = Number(latText);
        const lon = Number(lonText);

        if (!name || name.length > 80 || !latText || !lonText ||
            !Number.isFinite(lat) || !Number.isFinite(lon) ||
            lat < -90 || lat > 90 || lon < -180 || lon > 180) {
          alert('Nama wajib diisi (maksimal 80 karakter). Latitude harus -90 sampai 90 dan Longitude -180 sampai 180.');
          return;
        }

        const updated = normalizeWaypoint({ id: selected.id, name, lat, lon });
        if (!updated) {
          alert('Data waypoint tidak valid dan tidak disimpan.');
          return;
        }
        const updatedWaypoints = waypoints.map((wp) => wp.id === id ? updated : wp);
        if (!saveWaypointsToStorage(updatedWaypoints)) return;
        editingWaypointId = null;
        if (activeTarget && activeTarget.id === id) setActiveTarget(updated, false);
        return;
      }

      if (action === 'delete') {
        if (!window.confirm(`Hapus waypoint "${selected.name}"?`)) return;
        const remainingWaypoints = waypoints.filter((wp) => wp.id !== id);
        if (!saveWaypointsToStorage(remainingWaypoints)) return;
        editingWaypointId = null;
        if (activeTarget && activeTarget.id === id) clearActiveTarget(true);
      }
    });
  });
}

document.getElementById('btn-share-pos').addEventListener('click', async () => {
  if (!currentPos || gpsSignalState !== 'locked') {
    alert('Koordinat GPS terkini belum tersedia. Tunggu hingga sinyal GPS terkunci.');
    return;
  }
  const text = `Posisi GPS (ArahAlam):\nLat: ${currentPos.lat.toFixed(6)}\nLon: ${currentPos.lon.toFixed(6)}\nhttps://maps.google.com/?q=${currentPos.lat},${currentPos.lon}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Lokasi GPS ArahAlam', text });
    } catch (_) {}
  } else {
    navigator.clipboard.writeText(text);
    alert('Koordinat berhasil disalin ke clipboard!');
  }
});

// Sinkronkan ukuran kanvas Leaflet setelah perubahan ukuran layar/orientasi.
let mapResizeTimer = null;
window.addEventListener('resize', () => {
  if (!map || viewMap.classList.contains('hidden')) return;
  clearTimeout(mapResizeTimer);
  mapResizeTimer = setTimeout(() => {
    if (map && !viewMap.classList.contains('hidden')) {
      map.invalidateSize({ pan: false });
    }
  }, 120);
});
