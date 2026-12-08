import jwt from 'jsonwebtoken';
import { getServerConfig } from '../../SharedModule/External/configLoader.js';

export function signToken(user) {
  const { jwtSecret } = getServerConfig();
  return jwt.sign(
    {
      uid: user.id,
      email: user.email,
      employeeId: user.employeeId,
      role: user.role,
    },
    jwtSecret,
    { expiresIn: '7d' }
  );
}

export function requireAuth(req, res, next) {
  const { jwtSecret } = getServerConfig();
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: missing token' });
  }
  try {
    req.auth = jwt.verify(token, jwtSecret);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: invalid or expired token' });
  }
}
