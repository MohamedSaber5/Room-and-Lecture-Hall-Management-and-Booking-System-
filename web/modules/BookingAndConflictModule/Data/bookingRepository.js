import { getDB } from '../../SharedModule/Data/db.js';

export async function findBookings(filter = {}) {
  const db = getDB();
  return db.collection('bookings').find(filter).sort({ createdAt: -1 }).toArray();
}

export async function findBookingById(id) {
  const db = getDB();
  return db.collection('bookings').findOne({ _id: id });
}

export async function insertBooking(doc) {
  const db = getDB();
  return db.collection('bookings').insertOne(doc);
}

export async function insertBookingsBatch(docs) {
  const db = getDB();
  return db.collection('bookings').insertMany(docs);
}

export async function updateBookingById(id, updates) {
  const db = getDB();
  return db.collection('bookings').updateOne({ _id: id }, { $set: updates });
}

export async function deleteBookingById(id) {
  const db = getDB();
  return db.collection('bookings').deleteOne({ _id: id });
}

export async function deleteWeeklyLectureBookings() {
  const db = getDB();
  return db.collection('bookings').deleteMany({
    $or: [{ source: 'weekly_lecture' }, { is16WeekFixed: true }],
  });
}
