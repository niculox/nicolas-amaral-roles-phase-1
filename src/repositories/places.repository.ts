import type { Collection, Filter } from 'mongodb';
import type { PlaceCategory, PlaceEnvironment, PlaceResponse } from '../schemas/place.schema.js';
import { fromGeoJsonPoint, toGeoJsonPoint, type GeoJsonPoint } from '../utils/geo.js';
import { getDatabase } from './mongo-client.js';

export interface PlaceDocument {
  id: string;
  name: string;
  shortDescription: string;
  category: PlaceCategory;
  environment: PlaceEnvironment;
  location: GeoJsonPoint;
  createdAt: Date;
  updatedAt: Date;
  lastEditedAt: Date | null;
  lastEditedTimezone: string | null;
}

export interface CreatePlaceRecordInput {
  id: string;
  name: string;
  shortDescription: string;
  category: PlaceCategory;
  environment: PlaceEnvironment;
  lat: number;
  lon: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdatePlaceRecordInput {
  name: string;
  shortDescription: string;
  category: PlaceCategory;
  environment: PlaceEnvironment;
  lat: number;
  lon: number;
  updatedAt: Date;
  lastEditedAt: Date;
  lastEditedTimezone: string;
}

export interface PlaceFilters {
  category?: PlaceCategory;
  environment?: PlaceEnvironment;
}

export interface PaginationParams {
  limit: number;
  offset: number;
}

// Return typed MongoDB collection for places
function getCollection(): Collection<PlaceDocument> {
  return getDatabase().collection<PlaceDocument>('places');
}

// Map MongoDB document to public API response
export function toPlaceResponse(doc: PlaceDocument): PlaceResponse {
  const { lat, lon } = fromGeoJsonPoint(doc.location);
  return {
    id: doc.id,
    name: doc.name,
    shortDescription: doc.shortDescription,
    category: doc.category,
    environment: doc.environment,
    lat,
    lon,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

// Find the closest existing place within maxDistanceMeters using the 2dsphere index
export async function findNearbyPlace(
  lat: number,
  lon: number,
  maxDistanceMeters: number,
  excludeId?: string,
): Promise<PlaceResponse | null> {
  const filter: Filter<PlaceDocument> = {
    location: {
      $nearSphere: {
        $geometry: toGeoJsonPoint({ lat, lon }),
        $maxDistance: maxDistanceMeters,
      },
    },
  };

  // Exclude the place being edited so it does not conflict with itself
  if (excludeId) {
    filter.id = { $ne: excludeId };
  }

  const doc = await getCollection().findOne(filter);
  if (!doc) {
    return null;
  }

  return toPlaceResponse(doc);
}

// Insert a new place with GeoJSON Point coordinates
export async function insertPlace(input: CreatePlaceRecordInput): Promise<PlaceResponse> {
  const doc: PlaceDocument = {
    id: input.id,
    name: input.name,
    shortDescription: input.shortDescription,
    category: input.category,
    environment: input.environment,
    location: toGeoJsonPoint({ lat: input.lat, lon: input.lon }),
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
    lastEditedAt: null,
    lastEditedTimezone: null,
  };

  await getCollection().insertOne(doc);
  return toPlaceResponse(doc);
}

// Query places with optional filters and pagination
export async function listPlacesFromDb(
  filters: PlaceFilters,
  pagination: PaginationParams,
): Promise<{ items: PlaceResponse[]; total: number; limit: number; offset: number }> {
  const query: Filter<PlaceDocument> = {};

  if (filters.category) {
    query.category = filters.category;
  }

  if (filters.environment) {
    query.environment = filters.environment;
  }

  const collection = getCollection();

  // Execute data retrieval and total count concurrently
  const [docs, total] = await Promise.all([
    collection
      .find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.offset)
      .limit(pagination.limit)
      .toArray(),
    collection.countDocuments(query),
  ]);

  return {
    items: docs.map(toPlaceResponse),
    total,
    limit: pagination.limit,
    offset: pagination.offset,
  };
}

// Find a raw place document including edit tracking metadata
export async function findPlaceDocumentById(id: string): Promise<PlaceDocument | null> {
  return getCollection().findOne({ id });
}

// Find a single place by its internal UUID
export async function findPlaceById(id: string): Promise<PlaceResponse | null> {
  const doc = await findPlaceDocumentById(id);
  if (!doc) {
    return null;
  }
  return toPlaceResponse(doc);
}

// Update place fields and record daily edit metadata
export async function updatePlaceById(
  id: string,
  input: UpdatePlaceRecordInput,
): Promise<PlaceResponse | null> {
  const updatedDoc = await getCollection().findOneAndUpdate(
    { id },
    {
      $set: {
        name: input.name,
        shortDescription: input.shortDescription,
        category: input.category,
        environment: input.environment,
        location: toGeoJsonPoint({ lat: input.lat, lon: input.lon }),
        updatedAt: input.updatedAt,
        lastEditedAt: input.lastEditedAt,
        lastEditedTimezone: input.lastEditedTimezone,
      },
    },
    { returnDocument: 'after' },
  );

  if (!updatedDoc) {
    return null;
  }

  return toPlaceResponse(updatedDoc);
}
