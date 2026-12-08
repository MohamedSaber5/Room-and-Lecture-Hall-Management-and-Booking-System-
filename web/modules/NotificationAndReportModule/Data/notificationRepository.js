import { getDB } from '../../SharedModule/Data/db.js';

export async function findNotifications(filter = {}) {
  const db = getDB();
  return db.collection('notifications').find(filter).sort({ createdAt: -1 }).toArray();
}

export async function findNotificationById(id) {
  const db = getDB();
  return db.collection('notifications').findOne({ _id: id });
}

export async function insertNotification(doc) {
  const db = getDB();
  return db.collection('notifications').insertOne(doc);
}

export async function markAllNotificationsReadForUser(userId) {
  const db = getDB();
  return db.collection('notifications').updateMany(
    { userId },
    { $set: { read: true, isRead: true } }
  );
}

export async function updateNotificationById(id, updates) {
  const db = getDB();
  return db.collection('notifications').updateOne({ _id: id }, { $set: updates });
}
