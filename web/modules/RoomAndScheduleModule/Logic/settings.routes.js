import { Router } from 'express';
import { getDB, toClient } from '../../SharedModule/Data/db.js';
import { requireAuth } from '../../AuthAndRBACModule/External/auth.middleware.js';

const router = Router();

// GET /api/settings/:id
router.get('/:id', async (req, res) => {
  try {
    const db = getDB();
    const doc = await db.collection('settings').findOne({ _id: req.params.id });
    if (!doc) {
      return res.json({ id: req.params.id, isRamadanMode: false, ramadanMode: false });
    }
    res.json(toClient(doc));
  } catch (err) {
    console.error('GET /settings/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/settings/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, ...updates } = req.body || {};
    if (updates.isRamadanMode !== undefined && updates.ramadanMode === undefined) {
      updates.ramadanMode = updates.isRamadanMode;
    }
    await db.collection('settings').updateOne(
      { _id: req.params.id },
      { $set: updates },
      { upsert: true }
    );
    const updated = await db.collection('settings').findOne({ _id: req.params.id });
    res.json(toClient(updated));
  } catch (err) {
    console.error('PATCH /settings/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
