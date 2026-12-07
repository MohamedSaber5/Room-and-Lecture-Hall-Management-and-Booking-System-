import { Router } from 'express';
import { getDB, sanitizeUser } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// GET /api/users?role=... or ?roles=admin,super_admin
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const filter = {};
    if (req.query.role) {
      filter.role = req.query.role;
    } else if (req.query.roles) {
      filter.role = { $in: String(req.query.roles).split(',').map(s => s.trim()) };
    }
    const docs = await db.collection('users').find(filter).toArray();
    res.json(docs.map(sanitizeUser));
  } catch (err) {
    console.error('GET /users error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/users/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const doc = await db.collection('users').findOne({ _id: req.params.id });
    if (!doc) return res.status(404).json({ error: 'User not found' });
    res.json(sanitizeUser(doc));
  } catch (err) {
    console.error('GET /users/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/users/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, passwordHash, password, ...updates } = req.body || {};
    await db.collection('users').updateOne(
      { _id: req.params.id },
      { $set: updates },
      { upsert: false }
    );
    const updated = await db.collection('users').findOne({ _id: req.params.id });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json(sanitizeUser(updated));
  } catch (err) {
    console.error('PATCH /users/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
