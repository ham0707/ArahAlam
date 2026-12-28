import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { normalizeTrackPoints, createGPX, createKML, createTXT } from "./track-export-core.mjs";

(function () {
  "use strict";
  const STORAGE_KEY = "arahalam_track_points";

  function getPoints() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return normalizeTrackPoints(raw);
    } catch (error) {
      console.error("Gagal membaca track", error);
      return [];
    }
  }

  function showMessage(message) {
    let notice = document.getElementById("gps-logger-notice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "gps-logger-notice";
      notice.style.cssText = "position:absolute;left:8px;right:8px;bottom:8px;z-index:700;padding:8px;border-radius:8px;background:#111923;color:#eaf7ff;border:1px solid #00e5ff;font:12px sans-serif;text-align:center";
      const mapSection = document.getElementById("view-map");
      if (mapSection) mapSection.appendChild(notice);
    }
    if (!notice) return;
    notice.textContent = message;
    notice.style.display = "block";
    clearTimeout(notice._hideTimer);
    notice._hideTimer = setTimeout(() => { notice.style.display = "none"; }, 3500);
  }

  async function saveExport(content, format, points) {
    const filename = "arahalam-track-" + Date.now() + "." + format;
    try {
      const result = await Filesystem.writeFile({
        path: "ArahAlam/" + filename,
        data: content,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true
      });
      showMessage(`${points} titik dalam beberapa segmen disimpan: Documents/ArahAlam/${filename}`);
      try {
        await Share.share({
          title: "ArahAlam Track",
          text: "File jejak GPS ArahAlam (" + format.toUpperCase() + ")",
          url: result.uri,
          dialogTitle: "Bagikan hasil ekspor"
        });
      } catch (shareError) {
        console.warn("Berbagi file dibatalkan atau gagal", shareError);
      }
    } catch (error) {
      console.error("Gagal menyimpan file", error);
      showMessage("Gagal menyimpan file. Periksa ruang penyimpanan dan coba lagi.");
    }
  }

  async function runExport(format) {
    const points = getPoints();
    if (!points.length) {
      showMessage("Belum ada titik jejak valid untuk diekspor.");
      return;
    }
    const builders = { gpx: createGPX, kml: createKML, txt: createTXT };
    const builder = builders[format];
    if (!builder) {
      showMessage("Format ekspor tidak dikenal.");
      return;
    }
    await saveExport(builder(points), format, points.length);
  }

  function addExportControls() {
    const mapSection = document.getElementById("view-map");
    if (!mapSection || document.getElementById("gps-logger-export")) return;
    const panel = document.createElement("div");
    panel.id = "gps-logger-export";
    panel.style.cssText = "position:absolute;left:8px;bottom:8px;z-index:460;display:flex;gap:5px;flex-wrap:wrap;max-width:70%";
    ["gpx", "kml", "txt"].forEach((format) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = format.toUpperCase();
      button.style.cssText = "background:#111923;color:#00e5ff;border:1px solid #253544;border-radius:7px;padding:6px 9px;font-size:10px;font-weight:700";
      button.addEventListener("click", () => { runExport(format); });
      panel.appendChild(button);
    });
    mapSection.appendChild(panel);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addExportControls, { once: true });
  } else {
    addExportControls();
  }
})();
