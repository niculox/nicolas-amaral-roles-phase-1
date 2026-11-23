import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { ConflictError, NotFoundError } from '../errors/app-error.js';
import {
  findNearbyPlace,
  findPlaceById,
  insertPlace,
  listPlacesFromDb,
  type PaginationParams,
  type PlaceFilters,
} from '../repositories/places.repository.js';
import {
  assertCategoryEnvironmentCompatible,
  type CreatePlaceInput,
  type PlaceResponse,
} from '../schemas/place.schema.js';

export async function createPlace(input: CreatePlaceInput): Promise<PlaceResponse> {
  assertCategoryEnvironmentCompatible(input.category, input.environment);

  // Check if another place already exists within the configured radius (default 100m)
  const nearbyPlace = await findNearbyPlace(
    input.lat,
    input.lon,
    env.DUPLICATE_RADIUS_METERS,
  );

  if (nearbyPlace) {
    throw new ConflictError(
      `A place already exists within ${env.DUPLICATE_RADIUS_METERS}m of the given coordinates`,
      {
        radiusMeters: env.DUPLICATE_RADIUS_METERS,
        existingPlace: nearbyPlace,
      },
    );
  }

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

// List places publicly with optional filters and pagination
export async function listPlaces(filters: PlaceFilters, pagination: PaginationParams) {
  return listPlacesFromDb(filters, pagination);
}

// Fetch a single place by id or throw 404
export async function getPlaceById(id: string): Promise<PlaceResponse> {
  const place = await findPlaceById(id);
  if (!place) {
    throw new NotFoundError(`Place with id "${id}" was not found`);
  }
  return place;
}
