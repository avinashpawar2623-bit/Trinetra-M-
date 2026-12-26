import express, { Router } from 'express';
import { getLocalDb, getMongoStatus } from '../localMongo.js';
import {
  estimateImageBytes,
  isCompleteImagePayload,
  runImageCleanup,
} from '../imageCleanup.js';

const router = Router();

function clampLimit(raw, fallback = 50, max = 500) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.floor(n));
}

async function requireDb(res) {
  const db = await getLocalDb();
  if (!db) {
    res.status(503).json({ error: 'Local MongoDB is not running on 127.0.0.1:27017' });
    return null;
  }
  return db;
}

router.get('/status', async (_req, res) => {
  const status = await getMongoStatus();
  res.status(status.connected ? 200 : 503).json(status);
});

router.post('/telemetry', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Body must be a JSON object' });
  }
  const doc = {
    ...body,
    timestamp: typeof body.timestamp === 'number' ? body.timestamp : Date.now(),
    savedAt: new Date(),
  };
  const result = await db.collection('telemetry').insertOne(doc);
  return res.status(201).json({ ok: true, id: String(result.insertedId) });
});

router.get('/telemetry', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const limit = clampLimit(req.query.limit, 100, 1000);
  const docs = await db
    .collection('telemetry')
    .find({})
    .sort({ timestamp: -1 })
    .limit(limit)
    .toArray();
  return res.json({ items: docs });
});

router.post('/events', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Body must be a JSON object' });
  }
  const doc = {
    type: String(body.type || 'unknown'),
    label: body.label ? String(body.label) : null,
    confidence: typeof body.confidence === 'number' ? body.confidence : null,
    message: body.message ? String(body.message) : null,
    source: body.source ? String(body.source) : 'dashboard',
    timestamp: typeof body.timestamp === 'number' ? body.timestamp : Date.now(),
    savedAt: new Date(),
  };
  const result = await db.collection('events').insertOne(doc);
  return res.status(201).json({ ok: true, id: String(result.insertedId) });
});

router.get('/events', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const limit = clampLimit(req.query.limit, 50, 500);
  const docs = await db
    .collection('events')
    .find({})
    .sort({ timestamp: -1 })
    .limit(limit)
    .toArray();
  return res.json({
    items: docs.map((d) => ({ ...d, id: String(d._id) })),
  });
});

router.post('/gas', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Body must be a JSON object' });
  }
  const doc = {
    ...body,
    cycle_id: body.cycle_id ?? null,
    source: body.source === 'wifi' || body.source === 'lora' ? body.source : 'wifi',
    timestamp: typeof body.timestamp === 'number' ? body.timestamp : Date.now(),
    savedAt: new Date(),
  };
  const result = await db.collection('gas').insertOne(doc);
  return res.status(201).json({ ok: true, id: String(result.insertedId) });
});

router.get('/gas', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const limit = clampLimit(req.query.limit, 100, 1000);
  const docs = await db
    .collection('gas')
    .find({})
    .sort({ timestamp: -1 })
    .limit(limit)
    .toArray();
  return res.json({
    items: docs.map((d) => ({ ...d, id: String(d._id) })),
  });
});

// Allow up to 5mb JSON for base64 image thumbnails when saving locally
router.post('/images', express.json({ limit: '5mb' }), async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Body must be a JSON object' });
  }
  if (!isCompleteImagePayload(body)) {
    return res.status(400).json({ error: 'Incomplete or empty image payload' });
  }
  const ts = typeof body.timestamp === 'number' ? body.timestamp : Date.now();
  const now = new Date();
  const baseDoc = {
    ...body,
    timestamp: ts,
    createdAt: new Date(ts),
    savedAt: now,
  };
  const doc = {
    ...baseDoc,
    sizeBytes: estimateImageBytes(baseDoc),
  };

  let savedId;
  let responseId;
  if (body.id) {
    const extId = String(body.id);
    const updated = await db.collection('images').findOneAndUpdate(
      { externalId: extId },
      { $set: { ...doc, externalId: extId } },
      { upsert: true, returnDocument: 'after', projection: { _id: 1 } },
    );
    savedId = updated?._id ?? null;
    responseId = extId;
  } else {
    const result = await db.collection('images').insertOne(doc);
    savedId = result.insertedId;
    responseId = String(result.insertedId);
  }

  try {
    await runImageCleanup(db, savedId);
  } catch {
    // Cleanup failure must never fail the image upload
  }

  return res.status(201).json({ ok: true, id: responseId });
});

router.get('/images', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const limit = clampLimit(req.query.limit, 24, 100);
  const rawBefore = Number(req.query.before);
  const rawSkip = Number(req.query.skip);
  const filter = Number.isFinite(rawBefore) && rawBefore > 0 ? { timestamp: { $lt: rawBefore } } : {};
  const skip = Number.isFinite(rawSkip) && rawSkip > 0 ? Math.floor(rawSkip) : 0;

  const docs = await db
    .collection('images')
    .find(filter, {
      projection: {
        externalId: 1,
        id: 1,
        cycle_id: 1,
        source: 1,
        timestamp: 1,
        capturedAt: 1,
        createdAt: 1,
        savedAt: 1,
        jpg_b64: 1,
        thumbB64: 1,
        data: 1,
        dataUrl: 1,
        image_url: 1,
        imageUrl: 1,
        url: 1,
        thumbUrl: 1,
        width: 1,
        height: 1,
        label: 1,
        confidence: 1,
        detections: 1,
        lat: 1,
        lon: 1,
        note: 1,
        rssi: 1,
        snr: 1,
        chunksReceived: 1,
        totalChunks: 1,
      },
    })
    .sort({ timestamp: -1, _id: -1 })
    .skip(skip)
    .limit(limit + 1)
    .toArray();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;
  const items = pageDocs.map((d) => ({ ...d, id: d.externalId || d.id || String(d._id) }));
  const nextBefore = hasMore && items.length
    ? (typeof items[items.length - 1].timestamp === 'number' ? items[items.length - 1].timestamp : null)
    : null;

  return res.json({
    items,
    hasMore,
    nextBefore,
    nextSkip: hasMore ? skip + items.length : null,
  });
});

router.post('/pose', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Body must be a JSON object' });
  }
  const doc = {
    ...body,
    timestamp: typeof body.timestamp === 'number' ? body.timestamp : Date.now(),
    savedAt: new Date(),
  };
  const result = await db.collection('pose').insertOne(doc);
  return res.status(201).json({ ok: true, id: String(result.insertedId) });
});

router.get('/pose', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return undefined;
  const limit = clampLimit(req.query.limit, 200, 2000);
  const docs = await db
    .collection('pose')
    .find({})
    .sort({ timestamp: -1 })
    .limit(limit)
    .toArray();
  return res.json({ items: docs });
});

export default router;
