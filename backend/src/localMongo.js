/**
 * Local MongoDB connection helper (127.0.0.1 / localhost only).
 * Used as a local persistence mirror/fallback alongside Firebase.
 */
import { MongoClient } from 'mongodb';

const DEFAULT_URI = 'mongodb://127.0.0.1:27017';
const DEFAULT_DB = 'trinetra';

function isLocalMongoUri(uri) {
  try {
    const u = new URL(uri);
    const host = (u.hostname || '').toLowerCase();
    return (
      u.protocol === 'mongodb:' &&
      (host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]')
    );
  } catch {
    return false;
  }
}

let client = null;
let db = null;
let connectPromise = null;
let lastError = null;

export function getMongoConfig() {
  const uri = (process.env.MONGODB_URI || DEFAULT_URI).trim();
  const dbName = (process.env.MONGODB_DB || DEFAULT_DB).trim() || DEFAULT_DB;
  return { uri, dbName };
}

export async function getLocalDb() {
  if (db) return db;
  if (connectPromise) return connectPromise;

  const { uri, dbName } = getMongoConfig();
  if (!isLocalMongoUri(uri)) {
    lastError = 'Only local MongoDB URIs (mongodb://127.0.0.1:27017 or localhost) are allowed';
    return null;
  }

  connectPromise = (async () => {
    try {
      client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 2000,
        connectTimeoutMS: 2000,
      });
      await client.connect();
      const database = client.db(dbName);
      await Promise.all([
        database.collection('telemetry').createIndex({ timestamp: -1 }),
        database.collection('events').createIndex({ timestamp: -1 }),
        database.collection('images').createIndex({ timestamp: -1 }),
        database.collection('images').createIndex({ cycle_id: -1 }),
        database.collection('gas').createIndex({ timestamp: -1 }),
        database.collection('gas').createIndex({ cycle_id: -1 }),
        database.collection('pose').createIndex({ timestamp: -1 }),
      ]);
      db = database;
      lastError = null;
      return db;
    } catch (err) {
      lastError = err?.message || 'Failed to connect to local MongoDB';
      try {
        await client?.close();
      } catch {
        // Ignore close errors
      }
      client = null;
      db = null;
      return null;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function getMongoStatus() {
  const { dbName } = getMongoConfig();
  const database = await getLocalDb();
  if (!database) {
    return {
      connected: false,
      db: dbName,
      collections: null,
      error: lastError || 'Local MongoDB unreachable on mongodb://127.0.0.1:27017',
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
    db = null;
    return {
      connected: false,
      db: dbName,
      collections: null,
      error: err?.message || 'MongoDB status query failed',
    };
  }
}

export async function closeLocalDb() {
  if (client) {
    await client.close().catch(() => {});
    client = null;
    db = null;
  }
}
