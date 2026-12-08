import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB } from '../modules/SharedModule/Data/db.js';

import authRoutes from '../modules/AuthAndRBACModule/Logic/auth.routes.js';
import usersRoutes from '../modules/AuthAndRBACModule/Logic/users.routes.js';
import roomsRoutes from '../modules/RoomAndScheduleModule/Logic/rooms.routes.js';
import bookingsRoutes from '../modules/BookingAndConflictModule/Logic/bookings.routes.js';
import notificationsRoutes from '../modules/NotificationAndReportModule/Logic/notifications.routes.js';
import auditLogsRoutes from '../modules/SharedModule/Logic/auditLogs.routes.js';
import settingsRoutes from '../modules/RoomAndScheduleModule/Logic/settings.routes.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', database: process.env.DB_NAME || 'aast_booking' });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/rooms', roomsRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/audit-logs', auditLogsRoutes);
app.use('/api/settings', settingsRoutes);

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 AAST Booking API Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ Failed to connect to MongoDB:', err);
    process.exit(1);
  });
