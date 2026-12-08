import { api, emitDataChange, subscribeResource } from '../../SharedModule/Data/api';

// ==========================================
// REPOSITORY PATTERN: Room Service
// Abstracts all MongoDB API logic for rooms
// ==========================================

class RoomService {
  /**
   * Subscribe to room updates (Observer Pattern)
   */
  subscribeToRooms(callback) {
    return subscribeResource('rooms', () => api.get('/rooms'), callback);
  }

  /**
   * Add a new room
   */
  async addRoom(roomData, currentUser) {
    const newRoom = await api.post('/rooms', {
      id: roomData.roomNumber,
      roomNumber: roomData.roomNumber,
      type: roomData.type,
      building: roomData.building,
      floor: Number(roomData.floor),
      capacity: Number(roomData.capacity),
      status: roomData.status || 'available',
    });

    emitDataChange('rooms');

    await this.logAuditAction(
      'ADD_ROOM',
      `تم إضافة قاعة جديدة برقم/اسم: ${newRoom.roomNumber} بسعة ${newRoom.capacity}`,
      currentUser
    );

    return newRoom;
  }

  /**
   * Update an existing room
   */
  async updateRoom(roomId, roomData, currentUser) {
    await api.patch(`/rooms/${encodeURIComponent(roomId)}`, {
      roomNumber: roomData.roomNumber,
      type: roomData.type,
      building: roomData.building,
      floor: Number(roomData.floor),
      capacity: Number(roomData.capacity),
      status: roomData.status,
    });

    emitDataChange('rooms');

    await this.logAuditAction('EDIT_ROOM', `تم تعديل بيانات القاعة: ${roomData.roomNumber}`, currentUser);
  }

  /**
   * Delete a room, with optional migration of active bookings
   */
  async deleteRoom(roomId, replacementRoomId, activeBookings, currentUser) {
    if (activeBookings && activeBookings.length > 0 && !replacementRoomId) {
      throw new Error('يجب تحديد قاعة بديلة لترحيل الحجوزات النشطة.');
    }

    await api.delete(`/rooms/${encodeURIComponent(roomId)}`, {
      replacementRoomId,
      activeBookingIds: (activeBookings || []).map((b) => b.id),
    });

    emitDataChange('rooms');
    emitDataChange('bookings');

    const details =
      activeBookings && activeBookings.length > 0 && replacementRoomId
        ? `تم إزالة القاعة ${roomId} وترحيل ${activeBookings.length} حجوزات نشطة إلى القاعة ${replacementRoomId}`
        : `تم إزالة القاعة ${roomId} (بدون حجوزات نشطة)`;

    await this.logAuditAction('DELETE_ROOM', details, currentUser);
  }

  /**
   * Get active bookings for a specific room
   */
  async getActiveBookingsForRoom(roomId) {
    const bookings = await api.get(`/bookings?roomId=${encodeURIComponent(roomId)}`);
    return bookings.filter((b) =>
      ['pending', 'awaiting_manager_final', 'approved', 'approved_by_branch'].includes(b.status)
    );
  }

  /**
   * Get ALL bookings for a room (Useful for PDF reporting)
   */
  async getAllBookingsForRoom(roomId) {
    return api.get(`/bookings?roomId=${encodeURIComponent(roomId)}`);
  }

  /**
   * Get active bookings for a specific date (Useful for Availability Search)
   */
  async getBookingsByDate(date) {
    const bookings = await api.get(`/bookings?date=${encodeURIComponent(date)}`);
    return bookings.filter((b) =>
      ['pending', 'awaiting_manager_final', 'approved', 'approved_by_branch'].includes(b.status)
    );
  }

  /**
   * Helper for creating audit logs
   */
  async logAuditAction(actionType, details, currentUser) {
    if (!currentUser) return;
    await api.post('/audit-logs', {
      actionBy: currentUser.email,
      actionByName: currentUser.displayName || 'Admin',
      actionType,
      details,
    });
    emitDataChange('audit_logs');
  }
}

export const roomService = new RoomService();
