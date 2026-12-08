import { Router } from 'express';
import crypto from 'crypto';
import { toClient } from '../../SharedModule/Data/db.js';
import { requireAuth } from '../../AuthAndRBACModule/External/auth.middleware.js';
import {
  findBookings,
  findBookingById,
  insertBooking,
  insertBookingsBatch,
  updateBookingById,
  deleteBookingById,
  deleteWeeklyLectureBookings,
} from '../Data/bookingRepository.js';

const router = Router();

// GET /api/bookings?roomId=&date=&userId=&status=&roomType=&source=&college=&department=&group=&period=
router.get('/', requireAuth, async (req, res) => {
  try {
    const docs = await findBookings(filter);
    res.json(docs.map(toClient));
  } catch (err) {
    console.error('GET /bookings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/bookings
router.post('/', requireAuth, async (req, res) => {
  try {
    await insertBooking(doc);
    res.status(201).json(toClient(doc));
  } catch (err) {
    console.error('POST /bookings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/bookings/batch
router.post('/batch', requireAuth, async (req, res) => {
  try {
    await insertBookingsBatch(docs);
    res.status(201).json({ count: docs.length, bookings: docs.map(toClient) });
  } catch (err) {
    console.error('POST /bookings/batch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/bookings/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    await updateBookingById(req.params.id, updates);
    const updated = await findBookingById(req.params.id);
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
    const result = await deleteWeeklyLectureBookings();
    res.json({ ok: true, deletedCount: result.deletedCount });
  } catch (err) {
    console.error('DELETE /bookings/weekly-lectures error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/bookings/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await deleteBookingById(req.params.id);
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    console.error('DELETE /bookings/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
