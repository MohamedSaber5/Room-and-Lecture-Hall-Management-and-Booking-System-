export function saveBookingDraft(draftKey, payload) {
  localStorage.setItem(draftKey, JSON.stringify({ ...payload, savedAt: new Date().toISOString() }));
}

export function loadBookingDraft(draftKey) {
  const raw = localStorage.getItem(draftKey);
  return raw ? JSON.parse(raw) : null;
}

export function hasBookingDraft(draftKey) {
  return !!localStorage.getItem(draftKey);
}

export function clearBookingDraft(draftKey) {
  localStorage.removeItem(draftKey);
}
