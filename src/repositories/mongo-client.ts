import { Db, MongoClient } from 'mongodb';
import { env } from '../config/env.js';

let client: MongoClient | null = null;
let database: Db | null = null;

export async function connectToDatabase(): Promise<Db> {
  if (database) {
    return database;
  }

  client = new MongoClient(env.MONGODB_URI);
  await client.connect();
  database = client.db(env.MONGODB_DB);

  await ensureIndexes(database);
  return database;
}

export function getDatabase(): Db {
  if (!database) {
    throw new Error('Database connection has not been initialized');
  }
  return database;
}

export async function closeDatabase(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    database = null;
  }
}

async function ensureIndexes(db: Db): Promise<void> {
  const placesCollection = db.collection('places');
  await placesCollection.createIndex({ id: 1 }, { unique: true });
  await placesCollection.createIndex({ location: '2dsphere' });

  const weatherCacheCollection = db.collection('weather_cache');
  await weatherCacheCollection.createIndex({ coordKey: 1 }, { unique: true });
  await weatherCacheCollection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
