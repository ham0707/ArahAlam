(function (root) {
  "use strict";
  const EARTH_RADIUS_METERS = 6371000;

  function validCoordinate(lat, lon) {
    return Number.isFinite(Number(lat)) && Number(lat) >= -90 && Number(lat) <= 90 &&
      Number.isFinite(Number(lon)) && Number(lon) >= -180 && Number(lon) <= 180;
  }

  function distanceMeters(lat1, lon1, lat2, lon2) {
    if (!validCoordinate(lat1, lon1) || !validCoordinate(lat2, lon2)) return NaN;
    const toRad = (value) => value * Math.PI / 180;
    const dLat = toRad(Number(lat2) - Number(lat1));
    const dLon = toRad(Number(lon2) - Number(lon1));
    const sinLat = Math.sin(dLat / 2);
    const sinLon = Math.sin(dLon / 2);
    const a = Math.min(1, Math.max(0,
      sinLat * sinLat +
      Math.cos(toRad(Number(lat1))) * Math.cos(toRad(Number(lat2))) *
      sinLon * sinLon
    ));
    const result = EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number.isFinite(result) ? result : NaN;
  }

  function initialBearing(lat1, lon1, lat2, lon2) {
    if (!validCoordinate(lat1, lon1) || !validCoordinate(lat2, lon2)) return NaN;
    if (distanceMeters(lat1, lon1, lat2, lon2) < 0.01) return NaN;
    const toRad = (value) => value * Math.PI / 180;
    const toDeg = (value) => value * 180 / Math.PI;
    const phi1 = toRad(Number(lat1));
    const phi2 = toRad(Number(lat2));
    const deltaLambda = toRad(Number(lon2) - Number(lon1));
    const y = Math.sin(deltaLambda) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) -
      Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function etaSeconds(distance, speedMetersPerSecond) {
    if (!Number.isFinite(distance) || distance < 0 ||
        !Number.isFinite(speedMetersPerSecond) || speedMetersPerSecond < 0.42) return null;
    const seconds = Math.round(distance / speedMetersPerSecond);
    return Number.isSafeInteger(seconds) ? seconds : null;
  }

  function snapshot(position, target, speedMetersPerSecond) {
    if (!position || !target ||
        !validCoordinate(position.lat, position.lon) ||
        !validCoordinate(target.lat, target.lon)) return null;
    const distance = distanceMeters(position.lat, position.lon, target.lat, target.lon);
    const bearing = initialBearing(position.lat, position.lon, target.lat, target.lon);
    if (!Number.isFinite(distance)) return null;
    return {
      distanceMeters: distance,
      bearingDegrees: Number.isFinite(bearing) ? bearing : null,
      etaSeconds: etaSeconds(distance, speedMetersPerSecond),
      method: "great-circle-initial-bearing",
      routeSafety: "not-a-safe-navigation-route"
    };
  }

  root.ArahAlamNavigation = Object.freeze({
    validCoordinate, distanceMeters, initialBearing, etaSeconds, snapshot
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
