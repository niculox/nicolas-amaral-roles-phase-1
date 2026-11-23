import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { MongoServerError } from 'mongodb';
import { ZodError } from 'zod';
import { registerOpenApi } from './docs/openapi.js';
import { AppError } from './errors/app-error.js';
import { healthRoutes } from './routes/health.route.js';
import { placesRoutes } from './routes/places.route.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: true,
  });

  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request payload or parameters',
          details: error.flatten(),
        },
      });
    }

    if ('validation' in error && error.validation) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
          details: error.validation,
        },
      });
    }

    if (
      ('code' in error && error.code === 'FST_ERR_CTP_INVALID_JSON') ||
      ('statusCode' in error && error.statusCode === 400)
    ) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body',
        },
      });
    }

    if (error instanceof MongoServerError) {
      if (error.code === 11000) {
        request.log.warn({ err: error }, 'MongoDB duplicate key conflict');
        return reply.status(409).send({
          error: {
            code: 'CONFLICT',
            message: 'A record with these unique attributes already exists',
            details: error.keyPattern ? { fields: Object.keys(error.keyPattern) } : undefined,
          },
        });
      }

      request.log.error({ err: error, mongoCode: error.code }, 'MongoDB server error');
      return reply.status(500).send({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Database operation failed',
        },
      });
    }

    request.log.error({ err: error }, 'Unhandled error');
    return reply.status(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  });

  app.setNotFoundHandler((request, reply) => {
    return reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: `Route ${request.method} ${request.url} not found`,
      },
    });
  });

  await registerOpenApi(app);
  await app.register(healthRoutes);
  await app.register(placesRoutes);

  return app;
}
