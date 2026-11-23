import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { ConflictError, NotFoundError } from '../errors/app-error.js';
import {
  findNearbyPlace,
  findPlaceById,
  findPlaceDocumentById,
  insertPlace,
  listPlacesFromDb,
  updatePlaceById,
  type PaginationParams,
  type PlaceFilters,
} from '../repositories/places.repository.js';
import {
  assertCategoryEnvironmentCompatible,
  type CreatePlaceInput,
  type PlaceResponse,
  type UpdatePlaceInput,
} from '../schemas/place.schema.js';
import { fromGeoJsonPoint } from '../utils/geo.js';
import { isSameCivilDay, toCivilDateString } from '../utils/timezone.js';
import { deleteWeatherCacheByPlaceId } from '../repositories/weather-cache.repository.js';

// Validate, check geospatial duplicates (RN-03), and create a place (RN-01)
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

// Update a place (RN-04) enforcing max 1 successful edit per civil day (RN-05)
export async function updatePlace(
  id: string,
  input: UpdatePlaceInput,
  timezone: string,
): Promise<PlaceResponse> {
  const existing = await findPlaceDocumentById(id);
  if (!existing) {
    throw new NotFoundError(`Place with id "${id}" was not found`);
  }

  const now = new Date();

  // RN-05: Block more than one successful edit in the same civil calendar day
  if (existing.lastEditedAt && isSameCivilDay(existing.lastEditedAt, now, timezone)) {
    throw new ConflictError('This place has already been edited today', {
      placeId: id,
      civilDate: toCivilDateString(now, timezone),
      timezone,
      lastEditedAt: existing.lastEditedAt.toISOString(),
    });
  }

  const currentCoords = fromGeoJsonPoint(existing.location);
  const nextCategory = input.category ?? existing.category;
  const nextEnvironment = input.environment ?? existing.environment;
  const nextLat = input.lat ?? currentCoords.lat;
  const nextLon = input.lon ?? currentCoords.lon;

  // Re-validate category/environment compatibility on merged values
  assertCategoryEnvironmentCompatible(nextCategory, nextEnvironment);

  // If coordinates changed, re-check proximity duplicates excluding the current place
  if (input.lat !== undefined || input.lon !== undefined) {
    const nearbyPlace = await findNearbyPlace(
      nextLat,
      nextLon,
      env.DUPLICATE_RADIUS_METERS,
      id,
    );

    if (nearbyPlace) {
      throw new ConflictError(
        `A place already exists within ${env.DUPLICATE_RADIUS_METERS}m of the updated coordinates`,
        {
          radiusMeters: env.DUPLICATE_RADIUS_METERS,
          existingPlace: nearbyPlace,
        },
      );
    }
  }

  const updated = await updatePlaceById(id, {
    name: input.name ?? existing.name,
    shortDescription: input.shortDescription ?? existing.shortDescription,
    category: nextCategory,
    environment: nextEnvironment,
    lat: nextLat,
    lon: nextLon,
    updatedAt: now,
    lastEditedAt: now,
    lastEditedTimezone: timezone,
  });

  if (input.lat !== undefined || input.lon !== undefined) {
    await deleteWeatherCacheByPlaceId(id);
  }

  if (!updated) {
    throw new NotFoundError(`Place with id "${id}" was not found`);
  }

  return updated;
}
