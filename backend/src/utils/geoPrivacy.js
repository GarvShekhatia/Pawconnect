import crypto from 'node:crypto';

/**
 * Computes an approximate public coordinate ~350-450 meters away from exactLocation
 * so private addresses are never exposed on public endpoints or map pins.
 */
export function approximateCoordinates(latitude, longitude, seed = '') {
  const hash = crypto
    .createHash('sha256')
    .update(`${latitude.toFixed(5)}:${longitude.toFixed(5)}:${seed}`)
    .digest();

  const angleRad = ((hash.readUInt16BE(0) / 65535) * 2 * Math.PI);
  const distanceMeters = 350 + (hash.readUInt16BE(2) / 65535) * 120;

  const earthRadiusMeters = 6378137;
  const dLat = (distanceMeters * Math.cos(angleRad)) / earthRadiusMeters;
  const latRad = (latitude * Math.PI) / 180;
  const dLng =
    (distanceMeters * Math.sin(angleRad)) /
    (earthRadiusMeters * Math.max(Math.cos(latRad), 0.1));

  const approxLat = Number((latitude + (dLat * 180) / Math.PI).toFixed(5));
  const approxLng = Number((longitude + (dLng * 180) / Math.PI).toFixed(5));

  return {
    latitude: Math.max(-85, Math.min(85, approxLat)),
    longitude: Math.max(-180, Math.min(180, approxLng)),
  };
}
