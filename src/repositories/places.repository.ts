import type { Collection } from 'mongodb';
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
