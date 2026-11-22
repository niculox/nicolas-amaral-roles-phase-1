import { buildApp } from './app.js';
import { env } from './config/env.js';
import { closeDatabase, connectToDatabase } from './repositories/mongo-client.js';

async function start(): Promise<void> {
  try {
    await connectToDatabase();
    const app = await buildApp();

    await app.listen({ port: env.PORT, host: '0.0.0.0' });
    app.log.info(`Swagger docs available at http://localhost:${env.PORT}/docs`);

    const shutdown = async () => {
      app.log.info('Shutting down server...');
      await app.close();
      await closeDatabase();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

void start();
