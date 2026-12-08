import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getDB, sanitizeUser } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function requireAdmin(req, res, next) {
  if (!req.auth || !['admin', 'temp_admin'].includes(req.auth.role)) {
    return res.status(403).json({ error: 'غير مصرح: هذه العملية لمسؤول النظام فقط' });
  }
  next();
}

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

// POST /api/users — Admin creates a new employee/user
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { displayName, employeeId, role, password, collegeName, department } = req.body || {};
    if (!displayName || !employeeId || !password) {
      return res.status(400).json({ error: 'يرجى إدخال الاسم والرقم الوظيفي وكلمة المرور' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
    }

    const db = getDB();
    const trimmedId = String(employeeId).trim();
    const email = trimmedId.includes('@') ? trimmedId.toLowerCase() : `${trimmedId.toLowerCase()}@aast.edu`;
    const escapedId = trimmedId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const existing = await db.collection('users').findOne({
      $or: [
        { employeeId: { $regex: `^${escapedId}$`, $options: 'i' } },
        { email },
      ],
    });
    if (existing) {
      return res.status(409).json({ error: 'الرقم الوظيفي مسجل مسبقاً' });
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(String(password), 10);
    const newDoc = {
      _id: id,
      displayName: String(displayName).trim(),
      employeeId: trimmedId,
      email,
      role: role || 'employee',
      ...(collegeName ? { collegeName: String(collegeName).trim() } : {}),
      ...(department ? { department: String(department).trim() } : {}),
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    await db.collection('users').insertOne(newDoc);
    res.status(201).json(sanitizeUser(newDoc));
  } catch (err) {
    console.error('POST /users error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/users/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const { id, _id, passwordHash, password, ...updates } = req.body || {};
    if (password && String(password).trim().length >= 6) {
      updates.passwordHash = await bcrypt.hash(String(password).trim(), 10);
    }
    if (updates.employeeId) {
      const trimmedId = String(updates.employeeId).trim();
      updates.employeeId = trimmedId;
      updates.email = trimmedId.includes('@') ? trimmedId.toLowerCase() : `${trimmedId.toLowerCase()}@aast.edu`;
    }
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

// DELETE /api/users/:id — Admin deletes a user
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (req.params.id === req.auth.uid) {
      return res.status(400).json({ error: 'لا يمكنك حذف حسابك الشخصي أثناء تسجيل الدخول' });
    }
    const db = getDB();
    const result = await db.collection('users').deleteOne({ _id: req.params.id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'المستخدم غير موجود' });
    }
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    console.error('DELETE /users/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
