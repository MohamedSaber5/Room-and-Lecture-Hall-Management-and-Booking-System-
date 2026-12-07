import jwt from 'jsonwebtoken';

export function signToken(user) {
  return jwt.sign(
    {
      uid: user.id,
      email: user.email,
      employeeId: user.employeeId,
      role: user.role,
    },
    process.env.JWT_SECRET || 'aast_booking_jwt_secret_2026',
    { expiresIn: '7d' }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: missing token' });
  }
  try {
    req.auth = jwt.verify(token, process.env.JWT_SECRET || 'aast_booking_jwt_secret_2026');
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: invalid or expired token' });
  }
}
