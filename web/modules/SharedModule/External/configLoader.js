export function getServerConfig() {
  return {
    port: process.env.PORT || 5000,
    dbName: process.env.DB_NAME || 'aast_booking',
    mongoUri: process.env.MONGODB_URI,
    jwtSecret: process.env.JWT_SECRET || 'aast_booking_jwt_secret_2026',
  };
}
