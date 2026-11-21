// State Aplikasi
let currentPos = null; // { lat, lon, accuracy, speed, altitude }
let rawFilteredPos = null;
let deviceHeading = 0; // Arah kompas HP (0-360)
let activeTarget = null; // { id, name, lat, lon }
let isMarineMode = false; // false = Darat/Gunung (km, km/j), true = Laut (NM, knot)
let waypoints = JSON.parse(localStorage.getItem('arahalam_waypoints')) || [];

// Elemen DOM
const gpsStatusEl = document.getElementById('gps-status');
const unitToggleBtn = document.getElementById('unit-toggle');
const activeTargetNameEl = document.getElementById('active-target-name');
const activeTargetCoordsEl = document.getElementById('active-target-coords');
const btnClearTarget = document.getElementById('btn-clear-target');

const compassDialEl = document.getElementById('compass-dial');
const targetArrowWrapperEl = document.getElementById('target-arrow-wrapper');
const headingDegEl = document.getElementById('heading-deg');

const valDistanceEl = document.getElementById('val-distance');
const valSpeedEl = document.getElementById('val-speed');
const valBearingEl = document.getElementById('val-bearing');
const valAltitudeEl = document.getElementById('val-altitude');

const currentCoordsEl = document.getElementById('current-coords');
const gpsAccuracyEl = document.getElementById('gps-accuracy');
const wpCountEl = document.getElementById('wp-count');

// Inisialisasi Awal
updateWaypointCount();
startGPS();
startCompass();

// 1. Pelacakan GPS Satelit Real-time dengan Filter Drift & Akurasi
function startGPS() {
  if (!('geolocation' in navigator)) {
    currentCoordsEl.textContent = 'Perangkat tidak mendukung GPS';
    return;
  }

  navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude, longitude, accuracy, speed, altitude } = pos.coords;
      const acc = typeof accuracy === 'number' && accuracy > 0 ? accuracy : 999;

      // Tolak pembacaan sangat melenceng jika sudah punya posisi yang jauh lebih akurat
      if (currentPos && acc > 35 && acc > currentPos.accuracy * 2) {
        gpsAccuracyEl.textContent = `Akurasi: ±${Math.round(acc)} m (difilter)`;
        return;
      }

      let cleanSpeedMs = typeof speed === 'number' && speed >= 0 ? speed : 0;

      if (!rawFilteredPos) {
        rawFilteredPos = { lat: latitude, lon: longitude };
        currentPos = {
          lat: latitude,
          lon: longitude,
          accuracy: acc,
          speed: cleanSpeedMs < 0.6 ? 0 : cleanSpeedMs,
          altitude: altitude
        };
      } else {
        const movedMeters = calculateDistance(
          rawFilteredPos.lat,
          rawFilteredPos.lon,
          latitude,
          longitude
        );

        // Ambang batas gerak: jika pergeseran lebih kecil dari setengah akurasi (atau < 2.5m), anggap diam
        const jitterThreshold = Math.max(2.5, Math.min(acc * 0.45, 12));

        if (movedMeters < jitterThreshold && cleanSpeedMs < 1.2) {
          // Pertahankan koordinat agar tidak merayap saat diam, perbarui akurasi & altitude saja
          currentPos = {
            ...currentPos,
            accuracy: acc,
            speed: 0,
            altitude: altitude !== null && altitude !== undefined ? altitude : currentPos.altitude
          };
        } else {
          // Haluskan koordinat dengan bobot lebih besar saat akurasi bagus
          const alpha = acc <= 10 ? 0.45 : acc <= 20 ? 0.3 : 0.15;
          rawFilteredPos.lat = rawFilteredPos.lat + alpha * (latitude - rawFilteredPos.lat);
          rawFilteredPos.lon = rawFilteredPos.lon + alpha * (longitude - rawFilteredPos.lon);

          // Jika browser tidak memberi speed valid, hitung estimasi kecepatan dari jarak & waktu
          if ((speed === null || speed === undefined || speed <= 0) && currentPos._lastTs) {
            const dtSec = (pos.timestamp - currentPos._lastTs) / 1000;
            if (dtSec > 0.3 && dtSec < 10) {
              const stepDist = calculateDistance(currentPos.lat, currentPos.lon, rawFilteredPos.lat, rawFilteredPos.lon);
              cleanSpeedMs = stepDist / dtSec;
            }
          }

          // Redam noise kecepatan rendah (< 0.65 m/s ≈ 2.3 km/jam)
          if (cleanSpeedMs < 0.65) {
            cleanSpeedMs = 0;
          }

          currentPos = {
            lat: rawFilteredPos.lat,
            lon: rawFilteredPos.lon,
            accuracy: acc,
            speed: cleanSpeedMs,
            altitude: altitude !== null && altitude !== undefined ? altitude : currentPos.altitude,
            _lastTs: pos.timestamp
          };
        }

        if (!currentPos._lastTs) {
          currentPos._lastTs = pos.timestamp;
        }
      }

      gpsStatusEl.textContent = acc <= 15 ? 'Satelit Akurat' : 'Satelit Terkunci';
      gpsStatusEl.className = 'status-badge locked';

      currentCoordsEl.textContent = `${currentPos.lat.toFixed(6)}, ${currentPos.lon.toFixed(6)}`;
      gpsAccuracyEl.textContent = `Akurasi: ±${Math.round(currentPos.accuracy)} m`;

      updateTelemetry();
    },
    (err) => {
      gpsStatusEl.textContent = 'Sinyal Lemah / Cek Izin GPS';
      gpsStatusEl.className = 'status-badge searching';
      console.warn('GPS Error:', err.message);
    },
    {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000
    }
  );
}

// 2. Sensor Kompas HP (Magnetometer)
function startCompass() {
  const handleOrientation = (event) => {
    let heading = null;
    if (event.webkitCompassHeading !== undefined && event.webkitCompassHeading !== null) {
      heading = event.webkitCompassHeading;
    } else if (event.alpha !== null && event.alpha !== undefined) {
      heading = 360 - event.alpha;
    }

    if (heading !== null && !isNaN(heading)) {
      deviceHeading = (heading + 360) % 360;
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

// 3. Perhitungan Matematika Navigasi (Haversine & Bearing)
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Radius bumi dalam meter
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // hasil dalam meter
}

function calculateBearing(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

// 4. Update Data Layar
function updateTelemetry() {
  if (!currentPos) return;

  // Kecepatan
  if (isMarineMode) {
    const knots = currentPos.speed * 1.94384;
    valSpeedEl.textContent = `${knots.toFixed(1)} knot`;
  } else {
    const kmh = currentPos.speed * 3.6;
    valSpeedEl.textContent = `${kmh.toFixed(1)} km/j`;
  }

  // Ketinggian (MDPL)
  if (currentPos.altitude !== null && currentPos.altitude !== undefined) {
    valAltitudeEl.textContent = `${Math.round(currentPos.altitude)} mdpl`;
  } else {
    valAltitudeEl.textContent = `-- mdpl`;
  }

  // Jarak & Arah ke Target Aktif
  if (activeTarget) {
    const distMeters = calculateDistance(
      currentPos.lat,
      currentPos.lon,
      activeTarget.lat,
      activeTarget.lon
    );
    const bearing = calculateBearing(
      currentPos.lat,
      currentPos.lon,
      activeTarget.lat,
      activeTarget.lon
    );

    valBearingEl.textContent = `${Math.round(bearing)}°`;

    if (isMarineMode) {
      const nm = distMeters / 1852;
      valDistanceEl.textContent = nm < 0.1 ? `${Math.round(distMeters)} m` : `${nm.toFixed(2)} NM`;
    } else {
      valDistanceEl.textContent =
        distMeters < 1000 ? `${Math.round(distMeters)} m` : `${(distMeters / 1000).toFixed(2)} km`;
    }

    updateArrowDirection(bearing);
  } else {
    valDistanceEl.textContent = '--';
    valBearingEl.textContent = '--°';
  }
}

function updateArrowDirection(precomputedBearing = null) {
  if (!activeTarget || !currentPos) {
    targetArrowWrapperEl.classList.add('hidden');
    return;
  }
  targetArrowWrapperEl.classList.remove('hidden');
  const bearing =
    precomputedBearing !== null
      ? precomputedBearing
      : calculateBearing(currentPos.lat, currentPos.lon, activeTarget.lat, activeTarget.lon);

  const relativeAngle = (bearing - deviceHeading + 360) % 360;
  targetArrowWrapperEl.style.transform = `rotate(${relativeAngle}deg)`;
}

// 5. Ganti Mode Medan (Darat/Gunung vs Laut)
unitToggleBtn.addEventListener('click', () => {
  isMarineMode = !isMarineMode;
  unitToggleBtn.textContent = isMarineMode ? '🌊 Mode Laut' : '🏔️ Darat/Gunung';
  updateTelemetry();
});

// 6. Manajemen Waypoints (Simpan, Pilih, Hapus)
function saveWaypointsToStorage() {
  localStorage.setItem('arahalam_waypoints', JSON.stringify(waypoints));
  updateWaypointCount();
  renderWaypointList();
}

function updateWaypointCount() {
  wpCountEl.textContent = waypoints.length;
}

function setActiveTarget(wp) {
  activeTarget = wp;
  activeTargetNameEl.textContent = wp.name;
  activeTargetCoordsEl.textContent = `${wp.lat.toFixed(6)}, ${wp.lon.toFixed(6)}`;
  btnClearTarget.classList.remove('hidden');
  updateTelemetry();
}

btnClearTarget.addEventListener('click', () => {
  activeTarget = null;
  activeTargetNameEl.textContent = 'Belum ada tujuan dipilih';
  activeTargetCoordsEl.textContent = '-- , --';
  btnClearTarget.classList.add('hidden');
  targetArrowWrapperEl.classList.add('hidden');
  updateTelemetry();
});

// Modal Simpan Lokasi Saat Ini
const modalSaveCurrent = document.getElementById('modal-save-current');
document.getElementById('btn-save-spot').addEventListener('click', () => {
  if (!currentPos) {
    alert('Tunggu hingga sinyal GPS terkunci terlebih dahulu.');
    return;
  }
  document.getElementById('save-preview-coords').textContent =
    `Koordinat: ${currentPos.lat.toFixed(6)}, ${currentPos.lon.toFixed(6)}`;
  document.getElementById('input-current-name').value = `Titik #${waypoints.length + 1}`;
  modalSaveCurrent.classList.remove('hidden');
});

document.getElementById('btn-close-save').addEventListener('click', () => {
  modalSaveCurrent.classList.add('hidden');
});

document.getElementById('btn-confirm-save').addEventListener('click', () => {
  const name = document.getElementById('input-current-name').value.trim() || `Titik #${waypoints.length + 1}`;
  waypoints.unshift({
    id: Date.now(),
    name,
    lat: currentPos.lat,
    lon: currentPos.lon
  });
  saveWaypointsToStorage();
  modalSaveCurrent.classList.add('hidden');
});

// Modal Daftar Waypoints & Input Manual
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
  const lat = parseFloat(document.getElementById('input-wp-lat').value);
  const lon = parseFloat(document.getElementById('input-wp-lon').value);

  if (!name || isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    alert('Masukkan nama lokasi serta angka Latitude (-90 s/d 90) dan Longitude (-180 s/d 180) yang valid.');
    return;
  }

  waypoints.unshift({ id: Date.now(), name, lat, lon });
  saveWaypointsToStorage();

  document.getElementById('input-wp-name').value = '';
  document.getElementById('input-wp-lat').value = '';
  document.getElementById('input-wp-lon').value = '';
});

function renderWaypointList() {
  const listEl = document.getElementById('waypoint-list');
  listEl.innerHTML = '';

  if (waypoints.length === 0) {
    listEl.innerHTML = '<p style="text-align:center; color:#8fa3b8; font-size:13px; padding:12px;">Belum ada titik lokasi tersimpan.</p>';
    return;
  }

  waypoints.forEach((wp) => {
    const item = document.createElement('div');
    item.className = 'wp-item';
    item.innerHTML = `
      <div class="wp-item-info">
        <strong>${wp.name}</strong>
        <small>${wp.lat.toFixed(6)}, ${wp.lon.toFixed(6)}</small>
      </div>
      <div class="wp-actions">
        <button class="btn-go" data-id="${wp.id}">Tuju</button>
        <button class="btn-del" data-id="${wp.id}">Hapus</button>
      </div>
    `;
    listEl.appendChild(item);
  });

  listEl.querySelectorAll('.btn-go').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = Number(e.target.dataset.id);
      const selected = waypoints.find((w) => w.id === id);
      if (selected) {
        setActiveTarget(selected);
        modalWaypoints.classList.add('hidden');
      }
    });
  });

  listEl.querySelectorAll('.btn-del').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = Number(e.target.dataset.id);
      waypoints = waypoints.filter((w) => w.id !== id);
      saveWaypointsToStorage();
    });
  });
}

// 7. Bagikan Koordinat Saat Ini
document.getElementById('btn-share-pos').addEventListener('click', async () => {
  if (!currentPos) {
    alert('Koordinat GPS belum tersedia.');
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
