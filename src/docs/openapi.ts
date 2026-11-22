import type { FastifyInstance } from 'fastify';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

export async function registerOpenApi(app: FastifyInstance): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'Rolês API — Phase 1',
        description:
          'Public REST API catalog for nature-oriented places (nature & urban) with geospatial duplicate checks, daily edit limits, and Open-Meteo weather forecasts.',
        version: '1.0.0',
      },
      tags: [
        { name: 'Health', description: 'API health and status checks' },
        { name: 'Places', description: 'Nature and urban places management (RN-01 to RN-06)' },
        { name: 'Weather', description: 'On-demand weather forecast via Open-Meteo (RN-07)' },
      ],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });
}
