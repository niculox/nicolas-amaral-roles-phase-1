import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createPlaceSchema,
  PLACE_CATEGORIES,
  PLACE_ENVIRONMENTS,
  updatePlaceSchema,
} from '../schemas/place.schema.js';
import {
  createPlace,
  getPlaceById,
  listPlaces,
  updatePlace,
} from '../services/places.service.js';
import { getPlaceWeather } from '../services/weather.service.js';
import { resolveTimezone } from '../utils/timezone.js';

// Query params validation schema for listing places
const listPlacesQuerySchema = z.object({
  category: z.enum(PLACE_CATEGORIES).optional(),
  environment: z.enum(PLACE_ENVIRONMENTS).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

// Route params schema for place lookup by id
const placeIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'id is required'),
});

const placeResponseOpenApiSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string' },
    shortDescription: { type: 'string' },
    category: { type: 'string', enum: [...PLACE_CATEGORIES] },
    environment: { type: 'string', enum: [...PLACE_ENVIRONMENTS] },
    lat: { type: 'number', examples: [-14.8661] },
    lon: { type: 'number', examples: [-40.8394] },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const placeWeatherResponseOpenApiSchema = {
  type: 'object',
  properties: {
    placeId: { type: 'string', format: 'uuid' },
    placeName: { type: 'string' },
    lat: { type: 'number' },
    lon: { type: 'number' },
    cached: { type: 'boolean' },
    fetchedAt: { type: 'string', format: 'date-time' },
    expiresAt: { type: 'string', format: 'date-time' },
    weather: {
      type: 'object',
      properties: {
        temperatureC: { type: 'number' },
        apparentTemperatureC: { type: 'number' },
        relativeHumidityPercent: { type: 'number' },
        precipitationMm: { type: 'number' },
        windSpeedKmh: { type: 'number' },
        weatherCode: { type: 'integer' },
        weatherDescription: { type: 'string' },
      },
    },
  },
};

const errorResponseOpenApiSchema = {
  type: 'object',
  properties: {
    error: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        details: {},
      },
    },
  },
};

export async function placesRoutes(app: FastifyInstance): Promise<void> {
  // RN-01 & RN-03: Create a new place with geospatial duplicate check
  app.post(
    '/places',
    {
      schema: {
        tags: ['Places'],
        summary: 'Create a new place (RN-01, RN-03)',
        body: {
          type: 'object',
          required: ['name', 'shortDescription', 'category', 'environment', 'lat', 'lon'],
          properties: {
            name: {
              type: 'string',
              minLength: 2,
              maxLength: 120,
              examples: ['Serra do Periperi Park'],
            },
            shortDescription: {
              type: 'string',
              minLength: 5,
              maxLength: 280,
              examples: ['Urban park with scenic viewpoints and walking trails'],
            },
            category: {
              type: 'string',
              enum: [...PLACE_CATEGORIES],
              examples: ['park'],
            },
            environment: {
              type: 'string',
              enum: [...PLACE_ENVIRONMENTS],
              examples: ['urban'],
            },
            lat: {
              type: 'number',
              minimum: -90,
              maximum: 90,
              examples: [-14.8661],
            },
            lon: {
              type: 'number',
              minimum: -180,
              maximum: 180,
              examples: [-40.8394],
            },
          },
        },
        response: {
          201: placeResponseOpenApiSchema,
          400: errorResponseOpenApiSchema,
          409: errorResponseOpenApiSchema,
          422: errorResponseOpenApiSchema,
          500: errorResponseOpenApiSchema,
        },
      },
    },
    async (request, reply) => {
      // Validate untrusted request body before passing to the service
      const parsedInput = createPlaceSchema.parse(request.body);
      const created = await createPlace(parsedInput);
      return reply.status(201).send(created);
    },
  );

  // RN-02: Publicly list places with optional filters and pagination
  app.get(
    '/places',
    {
      schema: {
        tags: ['Places'],
        summary: 'List places publicly (RN-02)',
        querystring: {
          type: 'object',
          properties: {
            category: { type: 'string', enum: [...PLACE_CATEGORIES] },
            environment: { type: 'string', enum: [...PLACE_ENVIRONMENTS] },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            offset: { type: 'integer', minimum: 0, default: 0 },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              items: { type: 'array', items: placeResponseOpenApiSchema },
              total: { type: 'integer' },
              limit: { type: 'integer' },
              offset: { type: 'integer' },
            },
          },
          400: errorResponseOpenApiSchema,
          500: errorResponseOpenApiSchema,
        },
      },
    },
    async (request, reply) => {
      const { category, environment, limit, offset } = listPlacesQuerySchema.parse(request.query);
      const result = await listPlaces({ category, environment }, { limit, offset });
      return reply.status(200).send(result);
    },
  );

  // RN-02: Publicly get a single place by id
  app.get(
    '/places/:id',
    {
      schema: {
        tags: ['Places'],
        summary: 'Get place by id publicly (RN-02)',
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
          },
        },
        response: {
          200: placeResponseOpenApiSchema,
          400: errorResponseOpenApiSchema,
          404: errorResponseOpenApiSchema,
          500: errorResponseOpenApiSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = placeIdParamsSchema.parse(request.params);
      const place = await getPlaceById(id);
      return reply.status(200).send(place);
    },
  );

  // RN-04 & RN-05: Partially update a place (max 1 successful edit per civil day)
  app.patch(
    '/places/:id',
    {
      schema: {
        tags: ['Places'],
        summary: 'Update a place partially (RN-04, RN-05)',
        headers: {
          type: 'object',
          properties: {
            'x-timezone': {
              type: 'string',
              description: 'Optional IANA timezone (defaults to America/Sao_Paulo)',
              examples: ['America/Sao_Paulo'],
            },
          },
        },
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
          },
        },
        body: {
          type: 'object',
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 120 },
            shortDescription: { type: 'string', minLength: 5, maxLength: 280 },
            category: { type: 'string', enum: [...PLACE_CATEGORIES] },
            environment: { type: 'string', enum: [...PLACE_ENVIRONMENTS] },
            lat: { type: 'number', minimum: -90, maximum: 90 },
            lon: { type: 'number', minimum: -180, maximum: 180 },
          },
        },
        response: {
          200: placeResponseOpenApiSchema,
          400: errorResponseOpenApiSchema,
          404: errorResponseOpenApiSchema,
          409: errorResponseOpenApiSchema,
          422: errorResponseOpenApiSchema,
          500: errorResponseOpenApiSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = placeIdParamsSchema.parse(request.params);
      const parsedBody = updatePlaceSchema.parse(request.body);
      const timezone = resolveTimezone(request.headers['x-timezone']);

      const updated = await updatePlace(id, parsedBody, timezone);
      return reply.status(200).send(updated);
    },
  );

  // RN-06 & RN-07: Get current weather for a place with MongoDB TTL cache
  app.get(
    '/places/:id/weather',
    {
      schema: {
        tags: ['Places'],
        summary: 'Get current weather for a place (RN-06, RN-07)',
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
          },
        },
        response: {
          200: placeWeatherResponseOpenApiSchema,
          400: errorResponseOpenApiSchema,
          404: errorResponseOpenApiSchema,
          502: errorResponseOpenApiSchema,
          500: errorResponseOpenApiSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = placeIdParamsSchema.parse(request.params);
      const weather = await getPlaceWeather(id);
      return reply.status(200).send(weather);
    },
  );
}
