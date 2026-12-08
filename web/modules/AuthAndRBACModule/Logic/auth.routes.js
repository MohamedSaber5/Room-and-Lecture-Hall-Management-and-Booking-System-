import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { sanitizeUser } from '../../SharedModule/Data/db.js';
import { signToken, requireAuth } from '../External/auth.middleware.js';
import { findUserByIdentifier, findUserById, insertUser, updateUserById } from '../Data/userRepository.js';

const router = Router();

async function evaluateTempAdmin(userDoc) {
  if (!userDoc) return userDoc;
  if (userDoc.role === 'temp_admin' && userDoc.tempAccessEnd) {
    const now = new Date();
    const endDate = new Date(userDoc.tempAccessEnd);
    const startDate = userDoc.tempAccessStart ? new Date(userDoc.tempAccessStart) : null;

    if (startDate && now < startDate) {
      return { ...userDoc, role: 'employee' };
    }
    if (now > endDate) {
      await updateUserById(userDoc._id, {
        role: 'employee',
        tempAccessStart: null,
        tempAccessEnd: null,
        collegeName: null,
      });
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

    const trimmed = String(employeeId).trim();
    const userDoc = await findUserByIdentifier(trimmed);

    if (!userDoc) {
      return res.status(401).json({ code: 'auth/user-not-found', error: 'هذا الرقم الوظيفي غير مسجل' });
    }

    const valid = await bcrypt.compare(String(password), userDoc.passwordHash || '');
    if (!valid) {
      return res.status(401).json({ code: 'auth/wrong-password', error: 'كلمة المرور غير صحيحة' });
    }

    const evaluated = await evaluateTempAdmin(userDoc);
    const user = sanitizeUser(evaluated);
    const token = signToken(user);

    res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/register — disabled for public self-signup
router.post('/register', (req, res) => {
  return res.status(403).json({
    error: 'التسجيل الذاتي معطل. يتم إضافة الموظفين من خلال مسؤول النظام فقط.',
  });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const userDoc = await findUserById(req.auth.uid);
    if (!userDoc) {
      return res.status(404).json({ error: 'User not found' });
    }
    const evaluated = await evaluateTempAdmin(userDoc);
    res.json({ user: sanitizeUser(evaluated) });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/seed
router.post('/seed', async (req, res) => {
  try {
    const defaults = [
      { employeeId: 'admin', email: 'admin@aast.edu', password: 'aast1234', role: 'admin', displayName: 'المسؤول العام' },
      { employeeId: 'manager', email: 'manager@aast.edu', password: 'aast1234', role: 'branch_manager', displayName: 'مدير الفرع' },
      { employeeId: 'secretary', email: 'secretary@aast.edu', password: 'aast1234', role: 'secretary', displayName: 'سكرتير الكلية' },
      { employeeId: '12345', email: '12345@aast.edu', password: '111111', role: 'employee', displayName: 'موظف أكاديمي' },
    ];

    for (const u of defaults) {
      const passwordHash = await bcrypt.hash(u.password, 10);
      const existing = await findUserByIdentifier(u.email);
      if (existing) {
        await updateUserById(existing._id, {
          passwordHash,
          role: u.role,
          employeeId: u.employeeId,
          displayName: u.displayName,
        });
      } else {
        await insertUser({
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
