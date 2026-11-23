import { fetchCurrentWeatherFromOpenMeteo, type CurrentWeatherData } from '../clients/open-meteo.client.js';
import { env } from '../config/env.js';
import { NotFoundError } from '../errors/app-error.js';
import { findPlaceById } from '../repositories/places.repository.js';
import { findValidWeatherCache, saveWeatherCache } from '../repositories/weather-cache.repository.js';

export interface PlaceWeatherResponse {
  placeId: string;
  placeName: string;
  lat: number;
  lon: number;
  cached: boolean;
  fetchedAt: string;
  expiresAt: string;
  weather: CurrentWeatherData;
}

// Fetch current weather for a place using MongoDB TTL cache (RN-06, RN-07)
export async function getPlaceWeather(placeId: string): Promise<PlaceWeatherResponse> {
  const place = await findPlaceById(placeId);
  if (!place) {
    throw new NotFoundError(`Place with id "${placeId}" was not found`);
  }

  const now = new Date();

  // RN-07: Return cached weather if still within TTL
  const cachedEntry = await findValidWeatherCache(place.id, now);
  if (cachedEntry) {
    return {
      placeId: place.id,
      placeName: place.name,
      lat: place.lat,
      lon: place.lon,
      cached: true,
      fetchedAt: cachedEntry.fetchedAt.toISOString(),
      expiresAt: cachedEntry.expiresAt.toISOString(),
      weather: cachedEntry.weather,
    };
  }

  // RN-06: Fetch live weather from Open-Meteo on cache miss
  const liveWeather = await fetchCurrentWeatherFromOpenMeteo(place.lat, place.lon);
  const fetchedAt = new Date();
  const expiresAt = new Date(fetchedAt.getTime() + env.WEATHER_CACHE_TTL_SECONDS * 1000);

  await saveWeatherCache({
    placeId: place.id,
    lat: place.lat,
    lon: place.lon,
    weather: liveWeather,
    fetchedAt,
    expiresAt,
  });

  return {
    placeId: place.id,
    placeName: place.name,
    lat: place.lat,
    lon: place.lon,
    cached: false,
    fetchedAt: fetchedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    weather: liveWeather,
  };
}
