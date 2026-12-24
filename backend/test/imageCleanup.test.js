import test from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import {
  backfillLegacyImages,
  estimateImageBytes,
  isCompleteImagePayload,
  runImageCleanup,
} from '../src/imageCleanup.js';

const TEST_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017';
const TEST_DB = 'trinetra_cleanup_test';

test('isCompleteImagePayload rejects partial or empty image payloads', () => {
  assert.equal(isCompleteImagePayload({ partial: true, jpg_b64: 'abc' }), false);
  assert.equal(isCompleteImagePayload({ chunksReceived: 3, totalChunks: 5, jpg_b64: 'abc' }), false);
  assert.equal(isCompleteImagePayload({ id: '1' }), false);
  assert.equal(isCompleteImagePayload({ chunksReceived: 5, totalChunks: 5, jpg_b64: 'abc' }), true);
  assert.equal(isCompleteImagePayload({ jpg_b64: 'abc' }), true);
});

test('image cleanup enforces 5 MB max / 2 MB free on separate test DB and backfills legacy docs', async (t) => {
  const client = new MongoClient(TEST_URI, { serverSelectionTimeoutMS: 2000, connectTimeoutMS: 2000 });
  try {
    await client.connect();
  } catch (err) {
    t.skip(`Local MongoDB not running for integration test (${err.message})`);
    return;
  }

  const db = client.db(TEST_DB);
  const col = db.collection('images');

  try {
    await db.dropDatabase();
    await col.createIndex({ createdAt: 1 });

    // ~1.1 MB payload per image -> 5 images = ~5.5 MB (> 5 MB limit)
    const bigB64 = 'A'.repeat(1_100_000);
    const baseTs = Date.now() - 60_000;

    // Insert 2 legacy images WITHOUT createdAt or sizeBytes
    await col.insertMany([
      { externalId: 'legacy-1', jpg_b64: bigB64, timestamp: baseTs + 1000 },
      { externalId: 'legacy-2', jpg_b64: bigB64, timestamp: baseTs + 2000 },
    ]);

    // Insert 2 modern images + 1 newly saved image (must NEVER be deleted)
    const docs = [3, 4, 5].map((i) => {
      const d = {
        externalId: `img-${i}`,
        jpg_b64: bigB64,
        timestamp: baseTs + i * 1000,
        createdAt: new Date(baseTs + i * 1000),
      };
      return { ...d, sizeBytes: estimateImageBytes(d) };
    });
    const inserted = await col.insertMany(docs);
    const newestId = inserted.insertedIds[2];

    // Run two concurrent cleanups to verify single-flight lock + 5 MB / 2 MB limits
    const [res1, res2] = await Promise.all([
      runImageCleanup(db, newestId, { maxStorageMb: 5, freeTargetMb: 2 }),
      runImageCleanup(db, newestId, { maxStorageMb: 5, freeTargetMb: 2 }),
    ]);

    assert.equal(res1, res2, 'concurrent cleanup calls must share the same in-flight promise');
    assert.equal(res1.ran, true);
    assert.ok(res1.freedBytes >= 2 * 1024 * 1024, `expected >= 2 MB freed, got ${res1.freedBytes}`);
    assert.equal(res1.deletedCount, 2, 'oldest 2 legacy images (~2.2 MB) should be deleted');

    const remaining = await col.find({}).sort({ createdAt: 1 }).toArray();
    assert.equal(remaining.length, 3);
    assert.ok(remaining.some((d) => String(d._id) === String(newestId)), 'newly saved image must never be deleted');

    // Verify backfill helper on a fresh legacy doc
    await col.insertOne({ externalId: 'legacy-3', jpg_b64: 'abc', timestamp: baseTs + 6000 });
    const backfilled = await backfillLegacyImages(col);
    assert.equal(backfilled, 1);
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close().catch(() => {});
  }
});
