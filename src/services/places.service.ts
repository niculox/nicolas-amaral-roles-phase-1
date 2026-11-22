import { randomUUID } from 'node:crypto';
import { insertPlace } from '../repositories/places.repository.js';
import {
  assertCategoryEnvironmentCompatible,
  type CreatePlaceInput,
  type PlaceResponse,
} from '../schemas/place.schema.js';

// Validate and create a place immediately available without moderation
export async function createPlace(input: CreatePlaceInput): Promise<PlaceResponse> {
  assertCategoryEnvironmentCompatible(input.category, input.environment);

  const now = new Date();
  return insertPlace({
    id: randomUUID(),
    name: input.name,
    shortDescription: input.shortDescription,
    category: input.category,
    environment: input.environment,
    lat: input.lat,
    lon: input.lon,
    createdAt: now,
    updatedAt: now,
  });
}
