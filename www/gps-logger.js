
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

(function () {
  "use strict";

  const STORAGE_KEY = "arahalam_track_points";

  function getPoints() {
    try {
      const points = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "[]"
      );

      return Array.isArray(points)
        ? points.filter((p) =>
            Number.isFinite(Number(p.lat)) &&
            Number.isFinite(Number(p.lon)) &&
            Number(p.lat) >= -90 &&
            Number(p.lat) <= 90 &&
            Number(p.lon) >= -180 &&
            Number(p.lon) <= 180
          )
        : [];
    } catch (error) {
      console.error("Gagal membaca track", error);
      return [];
    }
  }

  function timestamp(point) {
    const value = Number(point.ts);
    const date = Number.isFinite(value) && value > 0
      ? new Date(value)
      : new Date();

    return date.toISOString();
  }

  function createGPX(points) {
    const segments = points.map((p) => {
      const altitude =
        p.altitude != null && Number.isFinite(Number(p.altitude))
          ? `<ele>${Number(p.altitude).toFixed(2)}</ele>`
          : "";

      const time = p.ts
        ? `<time>${timestamp(p)}</time>`
        : "";

      return `<trkpt lat="${Number(p.lat)}" lon="${Number(p.lon)}">${altitude}${time}</trkpt>`;
    }).join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="ArahAlam" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>ArahAlam Track</name><trkseg>
${segments}
</trkseg></trk>
</gpx>`;
  }

  function createKML(points) {
    const coordinates = points.map((p) => {
      const altitude =
        p.altitude != null && Number.isFinite(Number(p.altitude))
          ? Number(p.altitude)
          : 0;

      return `${Number(p.lon)},${Number(p.lat)},${altitude}`;
    }).join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
<name>ArahAlam Track</name>
<Placemark>
<name>Jejak Perjalanan</name>
<LineString>
<tessellate>1</tessellate>
<coordinates>
${coordinates}
</coordinates>
</LineString>
</Placemark>
</Document>
</kml>`;
  }

  function createTXT(points) {
    const rows = [
      "timestamp_utc,latitude,longitude,altitude_m,accuracy_m,speed_mps"
    ];

    points.forEach((p) => {
      rows.push([
        p.ts ? timestamp(p) : "",
        Number(p.lat).toFixed(7),
        Number(p.lon).toFixed(7),
        p.altitude ?? "",
        p.accuracy ?? "",
        p.speed ?? ""
      ].join(","));
    });

    return rows.join("\n");
  }

  function showMessage(message) {
    let notice = document.getElementById("gps-logger-notice");

    if (!notice) {
      notice = document.createElement("div");
      notice.id = "gps-logger-notice";

      notice.style.cssText =
        "position:absolute;left:8px;right:8px;bottom:8px;" +
        "z-index:700;padding:8px;border-radius:8px;" +
        "background:#111923;color:#eaf7ff;" +
        "border:1px solid #00e5ff;font:12px sans-serif;" +
        "text-align:center";

      const mapSection = document.getElementById("view-map");

      if (mapSection) {
        mapSection.appendChild(notice);
      }
    }

    if (!notice) return;

    notice.textContent = message;
    notice.style.display = "block";

    clearTimeout(notice._hideTimer);

    notice._hideTimer = setTimeout(() => {
      notice.style.display = "none";
    }, 3500);
  }

  async function saveExport(content, format, mime, points) {
    const filename =
      "arahalam-track-" + Date.now() + "." + format;

    try {
      const result = await Filesystem.writeFile({
        path: "ArahAlam/" + filename,
        data: content,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true
      });

      showMessage(
        `${points} titik berhasil disimpan: Documents/ArahAlam/${filename}`
      );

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

      showMessage(
        "Gagal menyimpan file. Periksa izin penyimpanan dan coba lagi."
      );
    }
  }

  async function runExport(format) {
    const points = getPoints();

    if (!points.length) {
      showMessage("Belum ada titik jejak untuk diekspor.");
      return;
    }

    let content;
    let mime;

    if (format === "gpx") {
      content = createGPX(points);
      mime = "application/gpx+xml";
    } else if (format === "kml") {
      content = createKML(points);
      mime = "application/vnd.google-earth.kml+xml";
    } else if (format === "txt") {
      content = createTXT(points);
      mime = "text/plain";
    } else {
      showMessage("Format ekspor tidak dikenal.");
      return;
    }

    await saveExport(content, format, mime, points.length);
  }

  function addExportControls() {
    const mapSection = document.getElementById("view-map");

    if (
      !mapSection ||
      document.getElementById("gps-logger-export")
    ) return;

    const panel = document.createElement("div");

    panel.id = "gps-logger-export";

    panel.style.cssText =
      "position:absolute;left:8px;bottom:8px;z-index:460;" +
      "display:flex;gap:5px;flex-wrap:wrap;max-width:70%";

    ["gpx", "kml", "txt"].forEach((format) => {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = format.toUpperCase();

      button.style.cssText =
        "background:#111923;color:#00e5ff;" +
        "border:1px solid #253544;border-radius:7px;" +
        "padding:6px 9px;font-size:10px;font-weight:700";

      button.addEventListener("click", () => {
        runExport(format);
      });

      panel.appendChild(button);
    });

    mapSection.appendChild(panel);
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      addExportControls,
      { once: true }
    );
  } else {
    addExportControls();
  }
})();
