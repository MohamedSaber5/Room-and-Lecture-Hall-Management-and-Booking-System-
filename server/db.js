import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import { MongoClient } from 'mongodb';

let client = null;
let db = null;

export async function connectDB() {
  if (db) return db;
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not defined in server/.env');
  }
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(process.env.DB_NAME || 'aast_booking');
  console.log(`✅ Connected to MongoDB database: ${db.databaseName}`);
  return db;
}

export function getDB() {
  if (!db) {
    throw new Error('Database not initialized. Call connectDB() first.');
  }
  return db;
}

export function toClient(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest };
}

export function sanitizeUser(doc) {
  if (!doc) return null;
  const clientDoc = toClient(doc);
  delete clientDoc.passwordHash;
  clientDoc.uid = clientDoc.id;
  return clientDoc;
}
