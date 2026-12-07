import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getDB, sanitizeUser } from '../db.js';
import { signToken, requireAuth } from '../middleware/auth.js';

const router = Router();

async function evaluateTempAdmin(db, userDoc) {
  if (!userDoc) return userDoc;
  if (userDoc.role === 'temp_admin' && userDoc.tempAccessEnd) {
    const now = new Date();
    const endDate = new Date(userDoc.tempAccessEnd);
    const startDate = userDoc.tempAccessStart ? new Date(userDoc.tempAccessStart) : null;

    if (startDate && now < startDate) {
      return { ...userDoc, role: 'employee' };
    }
    if (now > endDate) {
      await db.collection('users').updateOne(
        { _id: userDoc._id },
        {
          $set: {
            role: 'employee',
            tempAccessStart: null,
            tempAccessEnd: null,
            collegeName: null,
          },
        }
      );
      return {
        ...userDoc,
        role: 'employee',
        tempAccessStart: null,
        tempAccessEnd: null,
        collegeName: null,
      };
    }
  }
  return userDoc;
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { employeeId, password } = req.body || {};
    if (!employeeId || !password) {
      return res.status(400).json({ code: 'auth/missing-credentials', error: 'يرجى إدخال الرقم الوظيفي وكلمة المرور' });
    }

    const db = getDB();
    const trimmed = String(employeeId).trim();
    const normalizedEmail = trimmed.includes('@') ? trimmed.toLowerCase() : `${trimmed.toLowerCase()}@aast.edu`;
    const escapedId = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const userDoc = await db.collection('users').findOne({
      $or: [
        { employeeId: { $regex: `^${escapedId}$`, $options: 'i' } },
        { email: normalizedEmail },
      ],
    });

    if (!userDoc) {
      return res.status(401).json({ code: 'auth/user-not-found', error: 'هذا الرقم الوظيفي غير مسجل' });
    }

    const valid = await bcrypt.compare(String(password), userDoc.passwordHash || '');
    if (!valid) {
      return res.status(401).json({ code: 'auth/wrong-password', error: 'كلمة المرور غير صحيحة' });
    }

    const evaluated = await evaluateTempAdmin(db, userDoc);
    const user = sanitizeUser(evaluated);
    const token = signToken(user);

    res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, employeeId, role, password } = req.body || {};
    if (!name || !employeeId || !password) {
      return res.status(400).json({ error: 'يرجى ملء جميع الحقول المطلوبة' });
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
      return res.status(409).json({ code: 'auth/email-already-in-use', error: 'الرقم الوظيفي مسجل مسبقاً' });
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(String(password), 10);
    const newDoc = {
      _id: id,
      displayName: String(name).trim(),
      employeeId: trimmedId,
      email,
      role: role || 'employee',
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    await db.collection('users').insertOne(newDoc);
    const user = sanitizeUser(newDoc);
    const token = signToken(user);

    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const db = getDB();
    const userDoc = await db.collection('users').findOne({ _id: req.auth.uid });
    if (!userDoc) {
      return res.status(404).json({ error: 'User not found' });
    }
    const evaluated = await evaluateTempAdmin(db, userDoc);
    res.json({ user: sanitizeUser(evaluated) });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/seed
router.post('/seed', async (req, res) => {
  try {
    const db = getDB();
    const defaults = [
      { employeeId: 'admin', email: 'admin@aast.edu', password: 'aast1234', role: 'admin', displayName: 'المسؤول العام' },
      { employeeId: 'manager', email: 'manager@aast.edu', password: 'aast1234', role: 'branch_manager', displayName: 'مدير الفرع' },
      { employeeId: 'secretary', email: 'secretary@aast.edu', password: 'aast1234', role: 'secretary', displayName: 'سكرتير الكلية' },
      { employeeId: '12345', email: '12345@aast.edu', password: '111111', role: 'employee', displayName: 'موظف أكاديمي' },
    ];

    for (const u of defaults) {
      const passwordHash = await bcrypt.hash(u.password, 10);
      const existing = await db.collection('users').findOne({ email: u.email });
      if (existing) {
        await db.collection('users').updateOne(
          { _id: existing._id },
          { $set: { passwordHash, role: u.role, employeeId: u.employeeId, displayName: u.displayName } }
        );
      } else {
        await db.collection('users').insertOne({
          _id: crypto.randomUUID(),
          employeeId: u.employeeId,
          email: u.email,
          role: u.role,
          displayName: u.displayName,
          passwordHash,
          createdAt: new Date().toISOString(),
        });
      }
    }

    res.json({ ok: true, message: 'Default users seeded successfully' });
  } catch (err) {
    console.error('Seed error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
