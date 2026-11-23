import { randomUUID } from 'node:crypto';
import { NotFoundError } from '../errors/app-error.js';
import {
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
