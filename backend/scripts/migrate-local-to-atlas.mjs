/**
 * One-way, idempotent migration script: Local MongoDB -> MongoDB Atlas.
 *
 * - Only READS from local MongoDB (never writes to or modifies the local database).
 * - Safe to run multiple times (upserts by _id via $setOnInsert).
 * - Checks total data size against ATLAS_MAX_MB (default 450 MB) before copying.
 * - Backfills createdAt and sizeBytes on migrated `images` documents if missing.
 *
 * Usage:
 *   LOCAL_MONGODB_URI="mongodb://127.0.0.1:27017" \
 *   ATLAS_MONGODB_URI="mongodb+srv://..." \
 *   node backend/scripts/migrate-local-to-atlas.mjs
 */
import { MongoClient } from 'mongodb';
import { deriveCreatedAt, estimateImageBytes } from '../src/imageCleanup.js';

const LOCAL_URI = (process.env.LOCAL_MONGODB_URI || 'mongodb://127.0.0.1:27017').trim();
const LOCAL_DB = (process.env.LOCAL_MONGODB_DB || 'trinetra').trim();
const ATLAS_URI = (process.env.ATLAS_MONGODB_URI || process.env.MONGODB_URI || '').trim();
const ATLAS_DB = (process.env.ATLAS_MONGODB_DB || process.env.MONGODB_DB || 'trinetra').trim();
const ATLAS_MAX_MB = Number(process.env.ATLAS_MAX_MB) > 0 ? Number(process.env.ATLAS_MAX_MB) : 450;
const COLLECTIONS = ['telemetry', 'events', 'images', 'gas', 'pose'];

if (!ATLAS_URI || !ATLAS_URI.startsWith('mongodb+srv://')) {
  console.error('Error: Set ATLAS_MONGODB_URI (or MONGODB_URI) to your mongodb+srv:// Atlas URI.');
  process.exit(1);
}

const localClient = new MongoClient(LOCAL_URI, { serverSelectionTimeoutMS: 5000 });
const atlasClient = new MongoClient(ATLAS_URI, { serverSelectionTimeoutMS: 10000 });

try {
  await localClient.connect();
  await atlasClient.connect();

  const srcDb = localClient.db(LOCAL_DB);
  const dstDb = atlasClient.db(ATLAS_DB);

  // Estimate total local data size before copying
  let totalBytes = 0;
  const counts = {};
  for (const name of COLLECTIONS) {
    const col = srcDb.collection(name);
    const docs = await col.find({}).toArray();
    counts[name] = docs.length;
    for (const d of docs) {
      totalBytes += typeof d.sizeBytes === 'number' ? d.sizeBytes : estimateImageBytes(d);
    }
  }

  const totalMb = totalBytes / (1024 * 1024);
  console.log(`Local DB "${LOCAL_DB}" summary:`, counts, `(${totalMb.toFixed(2)} MB)`);

  if (totalMb > ATLAS_MAX_MB) {
    console.error(
      `Aborting: local data (${totalMb.toFixed(2)} MB) exceeds ATLAS_MAX_MB (${ATLAS_MAX_MB} MB).`,
    );
    process.exit(1);
  }

  for (const name of COLLECTIONS) {
    const docs = await srcDb.collection(name).find({}).toArray();
    if (docs.length === 0) {
      console.log(`[${name}] 0 documents to migrate.`);
      continue;
    }

    const ops = docs.map((raw) => {
      const doc = { ...raw };
      if (name === 'images') {
        if (!doc.createdAt) doc.createdAt = deriveCreatedAt(doc);
        if (typeof doc.sizeBytes !== 'number') doc.sizeBytes = estimateImageBytes(doc);
      }
      return {
        updateOne: {
          filter: { _id: doc._id },
          update: { $setOnInsert: doc },
          upsert: true,
        },
      };
    });

    const res = await dstDb.collection(name).bulkWrite(ops, { ordered: false });
    console.log(
      `[${name}] total=${docs.length}, inserted=${res.upsertedCount}, alreadyPresent=${docs.length - res.upsertedCount}`,
    );
  }

  await dstDb.collection('images').createIndex({ createdAt: 1 });
  console.log('Migration complete. Local database was not modified.');
} finally {
  await localClient.close().catch(() => {});
  await atlasClient.close().catch(() => {});
}
