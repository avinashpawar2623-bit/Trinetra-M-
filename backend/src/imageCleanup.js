/**
 * Image validation, legacy backfill (createdAt / sizeBytes), and
 * single-flight storage cleanup for the MongoDB `images` collection.
 */

const MB = 1024 * 1024;
const DEFAULT_MAX_MB = 450;
const DEFAULT_FREE_MB = 200;

let cleanupInFlight = null;

export function getCleanupLimits(overrides = {}) {
  const rawMax = overrides.maxStorageMb ?? process.env.IMAGE_MAX_STORAGE_MB;
  const rawFree = overrides.freeTargetMb ?? process.env.IMAGE_FREE_TARGET_MB;
  const maxMb = Number(rawMax) > 0 ? Number(rawMax) : DEFAULT_MAX_MB;
  const freeMb = Number(rawFree) > 0 ? Number(rawFree) : DEFAULT_FREE_MB;
  return {
    maxBytes: Math.round(maxMb * MB),
    freeTargetBytes: Math.round(freeMb * MB),
  };
}

export function isCompleteImagePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.partial === true) return false;
  if (
    typeof body.chunksReceived === 'number' &&
    typeof body.totalChunks === 'number' &&
    body.totalChunks > 0 &&
    body.chunksReceived < body.totalChunks
  ) {
    return false;
  }
  const hasData = [body.jpg_b64, body.thumbB64, body.url, body.thumbUrl, body.dataUrl].some(
    (v) => typeof v === 'string' && v.trim().length > 0,
  );
  return hasData;
}

export function estimateImageBytes(doc) {
  try {
    return Buffer.byteLength(JSON.stringify(doc), 'utf8');
  } catch {
    return 0;
  }
}

export function deriveCreatedAt(doc) {
  if (doc?.createdAt instanceof Date && !Number.isNaN(doc.createdAt.getTime())) {
    return doc.createdAt;
  }
  if (doc?.savedAt instanceof Date && !Number.isNaN(doc.savedAt.getTime())) {
    return doc.savedAt;
  }
  if (typeof doc?.timestamp === 'number' && Number.isFinite(doc.timestamp)) {
    return new Date(doc.timestamp);
  }
  if (doc?._id && typeof doc._id.getTimestamp === 'function') {
    return doc._id.getTimestamp();
  }
  return new Date();
}

export async function backfillLegacyImages(collection) {
  const missing = await collection
    .find({
      $or: [
        { createdAt: { $exists: false } },
        { createdAt: null },
        { sizeBytes: { $exists: false } },
        { sizeBytes: null },
      ],
    })
    .toArray();

  if (missing.length === 0) return 0;

  const ops = missing.map((doc) => ({
    updateOne: {
      filter: { _id: doc._id },
      update: {
        $set: {
          createdAt: deriveCreatedAt(doc),
          sizeBytes:
            typeof doc.sizeBytes === 'number' && Number.isFinite(doc.sizeBytes)
              ? doc.sizeBytes
              : estimateImageBytes(doc),
        },
      },
    },
  }));

  await collection.bulkWrite(ops, { ordered: false });
  return ops.length;
}

async function performCleanup(db, excludeId, limits) {
  const collection = db.collection('images');
  await backfillLegacyImages(collection);

  const agg = await collection
    .aggregate([{ $group: { _id: null, totalBytes: { $sum: '$sizeBytes' } } }])
    .toArray();
  const totalBytes = agg[0]?.totalBytes || 0;

  if (totalBytes < limits.maxBytes) {
    return { ran: false, totalBytes, deletedCount: 0, freedBytes: 0 };
  }

  const filter = excludeId ? { _id: { $ne: excludeId } } : {};
  const cursor = collection
    .find(filter, { projection: { _id: 1, sizeBytes: 1 } })
    .sort({ createdAt: 1, _id: 1 });

  const idsToDelete = [];
  let freedBytes = 0;

  for await (const doc of cursor) {
    idsToDelete.push(doc._id);
    freedBytes += typeof doc.sizeBytes === 'number' ? doc.sizeBytes : 0;
    if (freedBytes >= limits.freeTargetBytes) break;
  }

  if (idsToDelete.length > 0) {
    await collection.deleteMany({ _id: { $in: idsToDelete } });
  }

  return {
    ran: true,
    totalBytes,
    deletedCount: idsToDelete.length,
    freedBytes,
  };
}

/**
 * Single-flight cleanup: prevents concurrent cleanups from racing.
 */
export function runImageCleanup(db, excludeId, limitOverrides) {
  if (cleanupInFlight) return cleanupInFlight;
  const limits = getCleanupLimits(limitOverrides);
  cleanupInFlight = performCleanup(db, excludeId, limits).finally(() => {
    cleanupInFlight = null;
  });
  return cleanupInFlight;
}
