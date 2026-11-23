import type { Collection } from 'mongodb';
import type { CurrentWeatherData } from '../clients/open-meteo.client.js';
import { getDatabase } from './mongo-client.js';

export interface WeatherCacheDocument {
  placeId: string;
  lat: number;
  lon: number;
  weather: CurrentWeatherData;
  fetchedAt: Date;
  expiresAt: Date;
}

// Return typed MongoDB collection for weather cache
function getCollection(): Collection<WeatherCacheDocument> {
  return getDatabase().collection<WeatherCacheDocument>('weather_cache');
}

// Retrieve non-expired weather cache entry for a place
export async function findValidWeatherCache(
  placeId: string,
  now: Date = new Date(),
): Promise<WeatherCacheDocument | null> {
  return getCollection().findOne({
    placeId,
    expiresAt: { $gt: now },
  });
}

// Upsert weather cache document with TTL expiration date
export async function saveWeatherCache(entry: WeatherCacheDocument): Promise<void> {
  await getCollection().updateOne(
    { placeId: entry.placeId },
    { $set: entry },
    { upsert: true },
  );
}

// Invalidate cached weather when a place updates its coordinates
export async function deleteWeatherCacheByPlaceId(placeId: string): Promise<void> {
  await getCollection().deleteOne({ placeId });
}
