import { Router } from 'express';
import crypto from 'crypto';
import { getDB, toClient } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// GET /api/bookings?roomId=&date=&userId=&status=&roomType=&source=&college=&department=&group=&period=
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const filter = {};
    if (req.query.roomId) filter.roomId = req.query.roomId;
    if (req.query.date) filter.date = req.query.date;
    if (req.query.userId) filter.userId = req.query.userId;
    if (req.query.roomType) filter.roomType = req.query.roomType;
    if (req.query.source) filter.source = req.query.source;
    if (req.query.group) filter.group = req.query.group;
    if (req.query.period) filter.period = String(req.query.period);
    if (req.query.status) {
      const statuses = String(req.query.status).split(',').map(s => s.trim()).filter(Boolean);
      filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
    }

    const docs = await db.collection('bookings').find(filter).sort({ createdAt: -1 }).toArray();
    res.json(docs.map(toClient));
  } catch (err) {
    console.error('GET /bookings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/bookings
router.post('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, ...payload } = req.body || {};
    const newId = id || crypto.randomUUID();
    const doc = {
      _id: newId,
      ...payload,
      createdAt: payload.createdAt || new Date().toISOString(),
    };
    await db.collection('bookings').insertOne(doc);
    res.status(201).json(toClient(doc));
  } catch (err) {
    console.error('POST /bookings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/bookings/batch
router.post('/batch', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const items = Array.isArray(req.body?.bookings) ? req.body.bookings : [];
    if (items.length === 0) {
      return res.status(400).json({ error: 'No bookings provided' });
    }
    const now = new Date().toISOString();
    const docs = items.map(item => {
      const { id, _id, ...payload } = item;
      return {
        _id: id || crypto.randomUUID(),
        ...payload,
        createdAt: payload.createdAt || now,
      };
    });
    await db.collection('bookings').insertMany(docs);
    res.status(201).json({ count: docs.length, bookings: docs.map(toClient) });
  } catch (err) {
    console.error('POST /bookings/batch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/bookings/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, ...updates } = req.body || {};
    updates.updatedAt = new Date().toISOString();

    await db.collection('bookings').updateOne(
      { _id: req.params.id },
      { $set: updates }
    );
    const updated = await db.collection('bookings').findOne({ _id: req.params.id });
    if (!updated) return res.status(404).json({ error: 'Booking not found' });
    res.json(toClient(updated));
  } catch (err) {
    console.error('PATCH /bookings/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/bookings/weekly-lectures — remove all bulk-scheduled weekly lectures
router.delete('/weekly-lectures', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection('bookings').deleteMany({
      $or: [{ source: 'weekly_lecture' }, { is16WeekFixed: true }],
    });
    res.json({ ok: true, deletedCount: result.deletedCount });
  } catch (err) {
    console.error('DELETE /bookings/weekly-lectures error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/bookings/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    await db.collection('bookings').deleteOne({ _id: req.params.id });
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    console.error('DELETE /bookings/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
