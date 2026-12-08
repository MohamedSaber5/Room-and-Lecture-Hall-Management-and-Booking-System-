import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import { MongoClient } from 'mongodb';
import { getServerConfig } from '../External/configLoader.js';

let client = null;
let db = null;

export async function connectDB() {
  if (db) return db;
  const { mongoUri, dbName } = getServerConfig();
  if (!mongoUri) {
    throw new Error('MONGODB_URI is not defined in server/.env');
  }
  client = new MongoClient(mongoUri);
  await client.connect();
  db = client.db(dbName);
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
