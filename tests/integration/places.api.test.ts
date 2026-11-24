import type { FastifyInstance } from 'fastify';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let mongod: MongoMemoryServer;
let app: FastifyInstance;
let connectToDatabase: () => Promise<unknown>;
let closeDatabaseConnection: () => Promise<void>;
let getDatabase: () => { collection: (name: string) => { deleteMany: (filter: object) => Promise<unknown> } };

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  process.env.MONGODB_DB_NAME = 'roles_test';
  process.env.OPEN_METEO_BASE_URL = 'https://api.open-meteo.com/v1';
  process.env.WEATHER_CACHE_TTL_SECONDS = '3600';

  // Dynamic imports ensure env.ts reads the in-memory MongoDB URI
  const mongoModule = await import('../../src/repositories/mongo-client.js');
  const appModule = await import('../../src/app.js');

  connectToDatabase = mongoModule.connectToDatabase;
  closeDatabaseConnection = mongoModule.closeDatabase;
  getDatabase = mongoModule.getDatabase;

  await connectToDatabase();
  app = await appModule.buildApp();
});

beforeEach(async () => {
  const db = getDatabase();
  await db.collection('places').deleteMany({});
  await db.collection('weather_cache').deleteMany({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  if (app) {
    await app.close();
  }
  if (closeDatabaseConnection) {
    await closeDatabaseConnection();
  }
  if (mongod) {
    await mongod.stop();
  }
});

describe('Places & Weather API Integration (RN-01 to RN-07)', () => {
  const validPlacePayload = {
    name: 'Serra do Periperi Park',
    shortDescription: 'Urban park with scenic viewpoints and walking trails',
    category: 'park',
    environment: 'urban',
    lat: -14.8661,
    lon: -40.8394,
  };

  it('GET /health returns 200 ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
  });

  it('RN-01: creates a valid place (201) and rejects incompatible category/environment (422)', async () => {
    const createdRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: validPlacePayload,
    });

    expect(createdRes.statusCode).toBe(201);
    const created = createdRes.json();
    expect(created.id).toBeDefined();
    expect(created.name).toBe(validPlacePayload.name);

    const incompatibleRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: {
        ...validPlacePayload,
        name: 'Urban Waterfall Impossible',
        category: 'waterfall',
        environment: 'urban',
        lat: -14.9,
      },
    });

    expect(incompatibleRes.statusCode).toBe(422);
    expect(incompatibleRes.json().error.code).toBe('UNPROCESSABLE_ENTITY');
  });

  it('RN-02: lists places with filters/pagination and fetches a single place by id', async () => {
    const first = await app.inject({
      method: 'POST',
      url: '/places',
      payload: validPlacePayload,
    });
    const second = await app.inject({
      method: 'POST',
      url: '/places',
      payload: {
        name: 'Fumaca Waterfall',
        shortDescription: 'High free-fall waterfall in Chapada Diamantina',
        category: 'waterfall',
        environment: 'nature',
        lat: -12.6012,
        lon: -41.4547,
      },
    });

    const firstId = first.json().id;
    expect(second.statusCode).toBe(201);

    const listRes = await app.inject({
      method: 'GET',
      url: '/places?environment=nature&limit=10&offset=0',
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().total).toBe(1);
    expect(listRes.json().items[0].name).toBe('Fumaca Waterfall');

    const getByIdRes = await app.inject({
      method: 'GET',
      url: `/places/${firstId}`,
    });
    expect(getByIdRes.statusCode).toBe(200);
    expect(getByIdRes.json().id).toBe(firstId);

    const notFoundRes = await app.inject({
      method: 'GET',
      url: '/places/00000000-0000-0000-0000-000000000000',
    });
    expect(notFoundRes.statusCode).toBe(404);
  });

  it('RN-03: blocks creating another place within 100 meters (409) and allows beyond 100m (201)', async () => {
    const baseRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: validPlacePayload,
    });
    expect(baseRes.statusCode).toBe(201);

    // ~33 meters north
    const nearbyRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: {
        ...validPlacePayload,
        name: 'Too Close Spot',
        lat: -14.8658,
      },
    });
    expect(nearbyRes.statusCode).toBe(409);
    expect(nearbyRes.json().error.code).toBe('CONFLICT');

    // ~540 meters south
    const distantRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: {
        ...validPlacePayload,
        name: 'Distant Spot',
        lat: -14.871,
      },
    });
    expect(distantRes.statusCode).toBe(201);
  });

  it('RN-04 & RN-05: allows 1 partial update per civil day (200) and blocks a 2nd update on the same day (409)', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: validPlacePayload,
    });
    const placeId = createRes.json().id;

    // Empty body -> 400
    const emptyPatch = await app.inject({
      method: 'PATCH',
      url: `/places/${placeId}`,
      payload: {},
    });
    expect(emptyPatch.statusCode).toBe(400);

    // 1st valid edit -> 200
    const firstPatch = await app.inject({
      method: 'PATCH',
      url: `/places/${placeId}`,
      headers: { 'x-timezone': 'America/Sao_Paulo' },
      payload: { shortDescription: 'Updated park description for visitors' },
    });
    expect(firstPatch.statusCode).toBe(200);
    expect(firstPatch.json().shortDescription).toBe('Updated park description for visitors');

    // 2nd edit on the same civil day -> 409
    const secondPatch = await app.inject({
      method: 'PATCH',
      url: `/places/${placeId}`,
      headers: { 'x-timezone': 'America/Sao_Paulo' },
      payload: { name: 'Second Edit Same Day' },
    });
    expect(secondPatch.statusCode).toBe(409);
    expect(secondPatch.json().error.code).toBe('CONFLICT');
  });

  it('RN-06 & RN-07: fetches live weather (cached: false), serves cached weather (cached: true), and maps upstream failure to 502', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: validPlacePayload,
    });
    const placeId = createRes.json().id;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          current: {
            temperature_2m: 24.5,
            apparent_temperature: 26.1,
            relative_humidity_2m: 72,
            precipitation: 0,
            wind_speed_10m: 9.4,
            weather_code: 2,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    // 1st call -> cache miss (cached: false)
    const firstWeather = await app.inject({
      method: 'GET',
      url: `/places/${placeId}/weather`,
    });
    expect(firstWeather.statusCode).toBe(200);
    expect(firstWeather.json().cached).toBe(false);
    expect(firstWeather.json().weather.weatherDescription).toBe('Partly cloudy');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 2nd call -> cache hit (cached: true, no extra fetch)
    const secondWeather = await app.inject({
      method: 'GET',
      url: `/places/${placeId}/weather`,
    });
    expect(secondWeather.statusCode).toBe(200);
    expect(secondWeather.json().cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Simulate upstream failure for a place without cache -> 502 Bad Gateway
    const otherRes = await app.inject({
      method: 'POST',
      url: '/places',
      payload: {
        ...validPlacePayload,
        name: 'Another Park',
        lat: -14.88,
      },
    });
    const otherId = otherRes.json().id;

    fetchMock.mockRejectedValueOnce(new Error('Connection refused'));

    const failedWeather = await app.inject({
      method: 'GET',
      url: `/places/${otherId}/weather`,
    });
    expect(failedWeather.statusCode).toBe(502);
    expect(failedWeather.json().error.code).toBe('BAD_GATEWAY');
  });

  it('returns consistent 400 and 404 envelopes for malformed JSON and unknown routes', async () => {
    const badJsonRes = await app.inject({
      method: 'POST',
      url: '/places',
      headers: { 'content-type': 'application/json' },
      payload: '{"name": "Broken JSON"',
    });
    expect(badJsonRes.statusCode).toBe(400);
    expect(badJsonRes.json().error.code).toBe('INVALID_JSON');

    const unknownRouteRes = await app.inject({
      method: 'GET',
      url: '/unknown-endpoint',
    });
    expect(unknownRouteRes.statusCode).toBe(404);
    expect(unknownRouteRes.json().error.code).toBe('NOT_FOUND');
  });
});
