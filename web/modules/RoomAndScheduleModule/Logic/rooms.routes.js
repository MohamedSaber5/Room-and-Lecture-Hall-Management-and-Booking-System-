import { Router } from 'express';
import { getDB, toClient } from '../../SharedModule/Data/db.js';
import { requireAuth } from '../../AuthAndRBACModule/External/auth.middleware.js';

const router = Router();

// GET /api/rooms?type=multi|fixed
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const filter = {};
    if (req.query.type) {
      filter.type = req.query.type;
    }
    const docs = await db.collection('rooms').find(filter).toArray();
    res.json(docs.map(toClient));
  } catch (err) {
    console.error('GET /rooms error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/rooms/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const doc = await db.collection('rooms').findOne({ _id: req.params.id });
    if (!doc) return res.status(404).json({ error: 'Room not found' });
    res.json(toClient(doc));
  } catch (err) {
    console.error('GET /rooms/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/rooms
router.post('/', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const roomData = req.body || {};
    const roomId = String(roomData.roomNumber || roomData.id || '').trim();
    if (!roomId) {
      return res.status(400).json({ error: 'رقم القاعة مطلوب' });
    }

    const existing = await db.collection('rooms').findOne({ _id: roomId });
    if (existing) {
      return res.status(409).json({ error: 'قاعة بنفس الرقم موجودة بالفعل.' });
    }

    const newRoom = {
      _id: roomId,
      id: roomId,
      roomNumber: roomId,
      type: roomData.type || 'fixed',
      building: roomData.building || '',
      floor: Number(roomData.floor || 1),
      capacity: Number(roomData.capacity || 0),
      status: roomData.status || 'available',
      createdAt: new Date().toISOString(),
    };

    await db.collection('rooms').insertOne(newRoom);
    res.status(201).json(toClient(newRoom));
  } catch (err) {
    console.error('POST /rooms error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/rooms/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, ...updates } = req.body || {};
    if (updates.floor !== undefined) updates.floor = Number(updates.floor);
    if (updates.capacity !== undefined) updates.capacity = Number(updates.capacity);
    updates.updatedAt = new Date().toISOString();

    await db.collection('rooms').updateOne(
      { _id: req.params.id },
      { $set: updates },
      { upsert: false }
    );
    const updated = await db.collection('rooms').findOne({ _id: req.params.id });
    if (!updated) return res.status(404).json({ error: 'Room not found' });
    res.json(toClient(updated));
  } catch (err) {
    console.error('PATCH /rooms/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/rooms/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const roomId = req.params.id;
    const { replacementRoomId, activeBookingIds } = req.body || {};

    if (Array.isArray(activeBookingIds) && activeBookingIds.length > 0) {
      if (!replacementRoomId) {
        return res.status(400).json({ error: 'يجب تحديد قاعة بديلة لترحيل الحجوزات النشطة.' });
      }
      await db.collection('bookings').updateMany(
        { _id: { $in: activeBookingIds } },
        { $set: { roomId: replacementRoomId } }
      );
    }

    await db.collection('rooms').deleteOne({ _id: roomId });
    res.json({ ok: true, id: roomId });
  } catch (err) {
    console.error('DELETE /rooms/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
