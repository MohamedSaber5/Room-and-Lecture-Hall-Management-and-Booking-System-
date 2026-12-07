import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, collection, getDocs, Timestamp } from 'firebase/firestore';
import { writeFileSync } from 'fs';

const firebaseConfig = {
  apiKey: "AIzaSyAolYvwI1kPyNuaguc4xxYCuStRfw8aLuA",
  authDomain: "aast-booking-system.firebaseapp.com",
  projectId: "aast-booking-system",
  storageBucket: "aast-booking-system.firebasestorage.app",
  messagingSenderId: "724657515386",
  appId: "1:724657515386:web:ed6ebc9f36df4b661884c3",
  measurementId: "G-SVSWFX6T14"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

function serializeValue(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    return val.toDate().toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(serializeValue);
  }
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

const COLLECTIONS = ['users', 'rooms', 'bookings', 'audit_logs', 'notifications', 'settings'];

async function exportAll() {
  console.log('🔐 Signing in to Firebase as admin@aast.edu...');
  await signInWithEmailAndPassword(auth, 'admin@aast.edu', 'aast1234');
  console.log('✅ Signed in successfully.');

  const backup = {
    exportedAt: new Date().toISOString(),
    projectId: firebaseConfig.projectId,
    collections: {}
  };

  for (const colName of COLLECTIONS) {
    try {
      const snap = await getDocs(collection(db, colName));
      const docs = snap.docs.map(d => ({
        id: d.id,
        ...serializeValue(d.data())
      }));
      backup.collections[colName] = docs;
      console.log(`📦 Exported ${colName}: ${docs.length} documents`);
    } catch (err) {
      console.error(`❌ Failed to export ${colName}:`, err.message);
      backup.collections[colName] = [];
    }
  }

  writeFileSync('./firebase_backup.json', JSON.stringify(backup, null, 2), 'utf8');
  console.log('💾 Saved complete backup to ./firebase_backup.json');
  process.exit(0);
}

exportAll().catch((err) => {
  console.error('❌ Export failed:', err);
  process.exit(1);
});
