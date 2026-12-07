import { Router } from 'express';
import crypto from 'crypto';
import { getDB, toClient } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// GET /api/notifications?userId=...
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const filter = {};
    if (req.query.userId) {
      filter.userId = req.query.userId;
    }
    const docs = await db.collection('notifications').find(filter).sort({ createdAt: -1 }).toArray();
    res.json(docs.map(toClient));
  } catch (err) {
    console.error('GET /notifications error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/notifications
router.post('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, ...payload } = req.body || {};
    const doc = {
      _id: id || crypto.randomUUID(),
      ...payload,
      read: payload.read ?? false,
      isRead: payload.isRead ?? payload.read ?? false,
      createdAt: payload.createdAt || new Date().toISOString(),
    };
    await db.collection('notifications').insertOne(doc);
    res.status(201).json(toClient(doc));
  } catch (err) {
    console.error('POST /notifications error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/notifications/mark-all-read
router.patch('/mark-all-read', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const userId = req.body?.userId || req.auth.uid;
    await db.collection('notifications').updateMany(
      { userId },
      { $set: { read: true, isRead: true } }
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('PATCH /notifications/mark-all-read error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/notifications/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, ...updates } = req.body || {};
    if (updates.read !== undefined && updates.isRead === undefined) {
      updates.isRead = updates.read;
    }
    if (updates.isRead !== undefined && updates.read === undefined) {
      updates.read = updates.isRead;
    }
    await db.collection('notifications').updateOne(
      { _id: req.params.id },
      { $set: updates }
    );
    const updated = await db.collection('notifications').findOne({ _id: req.params.id });
    if (!updated) return res.status(404).json({ error: 'Notification not found' });
    res.json(toClient(updated));
  } catch (err) {
    console.error('PATCH /notifications/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
