export interface LatLon {
  lat: number;
  lon: number;
}

export interface GeoJsonPoint {
  type: 'Point';
  coordinates: [number, number]; // [lon, lat] required by GeoJSON
}

// Convert lat/lon input into GeoJSON Point [lon, lat]
export function toGeoJsonPoint(coords: LatLon): GeoJsonPoint {
  return {
    type: 'Point',
    coordinates: [coords.lon, coords.lat],
  };
}

// Convert MongoDB GeoJSON Point [lon, lat] back into { lat, lon }
export function fromGeoJsonPoint(point: GeoJsonPoint): LatLon {
  const [lon, lat] = point.coordinates;
  return { lat, lon };
}
