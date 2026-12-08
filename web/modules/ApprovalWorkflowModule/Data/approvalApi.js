import { api } from '../../SharedModule/Data/api';

export function patchBookingApproval(bookingId, payload) {
  return api.patch(`/bookings/${encodeURIComponent(bookingId)}`, payload);
}

export function postInstantBooking(payload) {
  return api.post('/bookings', payload);
}

export function fetchOverlappingBookingsForDate(date) {
  return api.get(`/bookings?date=${encodeURIComponent(date)}&status=approved,awaiting_manager_final`);
}
