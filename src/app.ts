import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { registerOpenApi } from './docs/openapi.js';
import { AppError } from './errors/app-error.js';
import { healthRoutes } from './routes/health.route.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: true,
  });

  app.setErrorHandler((error, _request, reply) => {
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

    app.log.error(error);
    return reply.status(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  });

  await registerOpenApi(app);
  await app.register(healthRoutes);

  return app;
}
