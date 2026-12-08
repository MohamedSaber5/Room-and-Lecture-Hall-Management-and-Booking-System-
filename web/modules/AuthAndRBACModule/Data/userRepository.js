import { getDB } from '../../SharedModule/Data/db.js';

export async function findUserByIdentifier(trimmed) {
  const db = getDB();
  const normalizedEmail = trimmed.includes('@') ? trimmed.toLowerCase() : `${trimmed.toLowerCase()}@aast.edu`;
  const escapedId = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return db.collection('users').findOne({
    $or: [
      { employeeId: { $regex: `^${escapedId}$`, $options: 'i' } },
      { email: normalizedEmail },
    ],
  });
}

export async function findUserById(id) {
  const db = getDB();
  return db.collection('users').findOne({ _id: id });
}

export async function findUsers(filter = {}) {
  const db = getDB();
  return db.collection('users').find(filter).toArray();
}

export async function insertUser(doc) {
  const db = getDB();
  return db.collection('users').insertOne(doc);
}

export async function updateUserById(id, updates) {
  const db = getDB();
  return db.collection('users').updateOne({ _id: id }, { $set: updates }, { upsert: false });
}

export async function deleteUserById(id) {
  const db = getDB();
  return db.collection('users').deleteOne({ _id: id });
}
