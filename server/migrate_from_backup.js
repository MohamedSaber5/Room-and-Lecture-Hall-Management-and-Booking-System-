import 'dotenv/config';
import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import { MongoClient } from 'mongodb';
import bcrypt from 'bcryptjs';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const backupPath = resolve(__dirname, '../firebase_backup.json');

const PASSWORD_MAP = {
  admin: 'aast1234',
  secretary: 'aast1234',
  manager: 'aast1234',
  '12345': '111111',
};

async function migrate() {
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
  const client = new MongoClient(process.env.MONGODB_URI);

  console.log('🔌 Connecting to MongoDB Atlas...');
  await client.connect();
  const db = client.db(process.env.DB_NAME || 'aast_booking');
  console.log(`✅ Connected to database: ${db.databaseName}`);

  const collections = backup.collections || {};

  for (const [colName, docs] of Object.entries(collections)) {
    const col = db.collection(colName);
    if (!Array.isArray(docs) || docs.length === 0) {
      console.log(`⚠️  Skipping empty collection: ${colName}`);
      continue;
    }

    const operations = [];
    for (const rawDoc of docs) {
      const { id, ...rest } = rawDoc;
      const docToStore = { _id: id, ...rest };

      if (colName === 'users') {
        const empIdKey = (docToStore.employeeId || '').toString().toLowerCase();
        const plainPassword = PASSWORD_MAP[empIdKey] || 'aast1234';
        docToStore.passwordHash = await bcrypt.hash(plainPassword, 10);
        if (!docToStore.email && docToStore.employeeId) {
          docToStore.email = `${docToStore.employeeId}@aast.edu`.toLowerCase();
        } else if (docToStore.email) {
          docToStore.email = docToStore.email.toLowerCase();
        }
      }

      operations.push({
        replaceOne: {
          filter: { _id: id },
          replacement: docToStore,
          upsert: true,
        },
      });
    }

    await col.bulkWrite(operations);
    console.log(`✅ Migrated ${colName}: ${docs.length} documents`);
  }

  // Create helpful indexes
  await db.collection('users').createIndex({ email: 1 });
  await db.collection('users').createIndex({ employeeId: 1 });
  await db.collection('bookings').createIndex({ roomId: 1, date: 1 });
  await db.collection('bookings').createIndex({ userId: 1 });
  await db.collection('bookings').createIndex({ status: 1 });
  await db.collection('notifications').createIndex({ userId: 1 });
  await db.collection('audit_logs').createIndex({ timestamp: -1 });
  console.log('📇 Created MongoDB indexes.');

  await client.close();
  console.log('🎉 Migration complete!');
}

migrate().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
