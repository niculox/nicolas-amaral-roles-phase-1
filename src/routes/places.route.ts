import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createPlaceSchema,
  PLACE_CATEGORIES,
  PLACE_ENVIRONMENTS,
} from '../schemas/place.schema.js';
import { createPlace } from '../services/places.service.js';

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
  // RN-01: Create a new place
  app.post(
    '/places',
    {
      schema: {
        tags: ['Places'],
        summary: 'Create a new place (RN-01)',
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
}
