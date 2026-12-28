export function normalizeTrackPoints(input) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((point) => {
    if (!point || typeof point !== "object" || Array.isArray(point)) return [];
    const hasLat = point.lat !== null && point.lat !== undefined && String(point.lat).trim() !== "";
    const hasLon = point.lon !== null && point.lon !== undefined && String(point.lon).trim() !== "";
    const hasTimestamp = (point.ts ?? point.timestamp) !== null &&
      (point.ts ?? point.timestamp) !== undefined && String(point.ts ?? point.timestamp).trim() !== "";
    const lat = hasLat ? Number(point.lat) : NaN;
    const lon = hasLon ? Number(point.lon) : NaN;
    const ts = hasTimestamp ? Number(point.ts ?? point.timestamp) : NaN;
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
        !Number.isFinite(lon) || lon < -180 || lon > 180 ||
        !Number.isFinite(ts) || ts <= 0 || ts > Date.now() + 60000) return [];
    const rawSegment = Number(point.segment ?? 0);
    const segment = Number.isSafeInteger(rawSegment) && rawSegment >= 0 ? rawSegment : 0;
    const accuracy = Number(point.accuracy);
    const speed = Number(point.speed);
    const altitude = point.altitude == null || point.altitude === "" ? null : Number(point.altitude);
    return [{
      lat, lon, ts, segment,
      accuracy: Number.isFinite(accuracy) && accuracy > 0 ? accuracy : null,
      speed: point.speed !== null && point.speed !== undefined && String(point.speed).trim() !== "" && Number.isFinite(speed) && speed >= 0 ? speed : null,
      altitude: altitude !== null && Number.isFinite(altitude) ? altitude : null
    }];
  });
}

export function groupTrackSegments(points) {
  const groups = new Map();
  for (const point of normalizeTrackPoints(points)) {
    if (!groups.has(point.segment)) groups.set(point.segment, []);
    groups.get(point.segment).push(point);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([segment, items]) => ({ segment, points: items }));
}

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[char]);
}

function isoTime(point) {
  return new Date(point.ts).toISOString();
}

export function createGPX(points) {
  const segments = groupTrackSegments(points)
    .filter((group) => group.points.length > 0)
    .map(({ segment, points: items }) => {
      const trackPoints = items.map((point) => {
        const elevation = point.altitude === null ? "" : `<ele>${point.altitude.toFixed(2)}</ele>`;
        return `<trkpt lat="${point.lat}" lon="${point.lon}">${elevation}<time>${isoTime(point)}</time></trkpt>`;
      }).join("\n");
      return `<trkseg><name>Segmen ${segment + 1}</name>\n${trackPoints}\n</trkseg>`;
    }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="ArahAlam" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>ArahAlam Track</name>
${segments}
</trk>
</gpx>`;
}

export function createKML(points) {
  const placemarks = groupTrackSegments(points)
    .filter((group) => group.points.length > 0)
    .map(({ segment, points: items }) => {
      const coordinates = items.map((point) =>
        `${point.lon},${point.lat},${point.altitude ?? 0}`
      ).join("\n");
      return `<Placemark><name>Segmen ${segment + 1}</name><LineString><tessellate>1</tessellate><coordinates>
${coordinates}
</coordinates></LineString></Placemark>`;
    }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<name>ArahAlam Track</name>
${placemarks}
</Document></kml>`;
}

export function createTXT(points) {
  const rows = ["segment,timestamp_utc,latitude,longitude,altitude_m,accuracy_m,speed_mps"];
  for (const { segment, points: items } of groupTrackSegments(points)) {
    for (const point of items) {
      rows.push([
        segment, isoTime(point), point.lat.toFixed(7), point.lon.toFixed(7),
        point.altitude ?? "", point.accuracy ?? "", point.speed ?? ""
      ].join(","));
    }
  }
  return rows.join("\n");
}

export function getTrackPointCount(points) {
  return normalizeTrackPoints(points).length;
}
