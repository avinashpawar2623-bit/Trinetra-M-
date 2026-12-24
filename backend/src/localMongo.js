/**
 * MongoDB connection helper (supports MongoDB Atlas mongodb+srv:// and local mongodb://).
 * Caches a single MongoClient across Vercel serverless invocations via globalThis.
 */
import { MongoClient } from 'mongodb';

const DEFAULT_URI = 'mongodb://127.0.0.1:27017';
const DEFAULT_DB = 'trinetra';

function isValidMongoUri(uri) {
  try {
    const u = new URL(uri);
    return u.protocol === 'mongodb:' || u.protocol === 'mongodb+srv:';
  } catch {
    return false;
  }
}

const cache = globalThis.__trinetraMongo || (globalThis.__trinetraMongo = {
  client: null,
  db: null,
  connectPromise: null,
  uri: null,
  dbName: null,
  lastError: null,
});

export function getMongoConfig() {
  const uri = (process.env.MONGODB_URI || DEFAULT_URI).trim();
  const dbName = (process.env.MONGODB_DB || DEFAULT_DB).trim() || DEFAULT_DB;
  return { uri, dbName };
}

export async function getLocalDb() {
  const { uri, dbName } = getMongoConfig();
  if (cache.db && cache.uri === uri && cache.dbName === dbName) return cache.db;
  if (cache.connectPromise && cache.uri === uri && cache.dbName === dbName) {
    return cache.connectPromise;
  }

  if (!isValidMongoUri(uri)) {
    cache.lastError = 'Invalid MONGODB_URI (must use mongodb:// or mongodb+srv://)';
    return null;
  }

  cache.uri = uri;
  cache.dbName = dbName;

  cache.connectPromise = (async () => {
    try {
      cache.client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        maxPoolSize: 5,
      });
      await cache.client.connect();
      const database = cache.client.db(dbName);
      await Promise.all([
        database.collection('telemetry').createIndex({ timestamp: -1 }),
        database.collection('events').createIndex({ timestamp: -1 }),
        database.collection('images').createIndex({ createdAt: 1 }),
        database.collection('images').createIndex({ timestamp: -1 }),
        database.collection('images').createIndex({ cycle_id: -1 }),
        database.collection('gas').createIndex({ timestamp: -1 }),
        database.collection('gas').createIndex({ cycle_id: -1 }),
        database.collection('pose').createIndex({ timestamp: -1 }),
      ]);
      cache.db = database;
      cache.lastError = null;
      return cache.db;
    } catch (err) {
      cache.lastError = err?.message || 'Failed to connect to MongoDB';
      try {
        await cache.client?.close();
      } catch {
        // Ignore close errors
      }
      cache.client = null;
      cache.db = null;
      return null;
    } finally {
      cache.connectPromise = null;
    }
  })();

  return cache.connectPromise;
}

export async function getMongoStatus() {
  const { dbName } = getMongoConfig();
  const database = await getLocalDb();
  if (!database) {
    return {
      connected: false,
      db: dbName,
      collections: null,
      error: cache.lastError || 'MongoDB unreachable',
    };
  }
  try {
    const [telemetry, events, images, gas, pose] = await Promise.all([
      database.collection('telemetry').estimatedDocumentCount(),
      database.collection('events').estimatedDocumentCount(),
      database.collection('images').estimatedDocumentCount(),
      database.collection('gas').estimatedDocumentCount(),
      database.collection('pose').estimatedDocumentCount(),
    ]);
    return {
      connected: true,
      db: dbName,
      collections: { telemetry, events, images, gas, pose },
      error: null,
    };
  } catch (err) {
    cache.db = null;
    return {
      connected: false,
      db: dbName,
      collections: null,
      error: err?.message || 'MongoDB status query failed',
    };
  }
}

export async function closeLocalDb() {
  if (cache.client) {
    await cache.client.close().catch(() => {});
    cache.client = null;
    cache.db = null;
  }
}
