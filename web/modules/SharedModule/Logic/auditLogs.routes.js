import { Router } from 'express';
import crypto from 'crypto';
import { getDB, toClient } from '../Data/db.js';
import { requireAuth } from '../../AuthAndRBACModule/External/auth.middleware.js';

const router = Router();

// GET /api/audit-logs
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const docs = await db.collection('audit_logs').find({}).sort({ timestamp: -1 }).toArray();
    res.json(docs.map(toClient));
  } catch (err) {
    console.error('GET /audit-logs error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/audit-logs
router.post('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, ...payload } = req.body || {};
    const doc = {
      _id: id || crypto.randomUUID(),
      ...payload,
      timestamp: payload.timestamp || new Date().toISOString(),
    };
    await db.collection('audit_logs').insertOne(doc);
    res.status(201).json(toClient(doc));
  } catch (err) {
    console.error('POST /audit-logs error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
