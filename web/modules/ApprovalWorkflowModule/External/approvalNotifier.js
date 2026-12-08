import { api, emitDataChange } from '../../SharedModule/Data/api';

export async function notifyBranchManagers({ title, message, type, bookingId }) {
  const managers = await api.get('/users?role=branch_manager');
  await Promise.all(
    managers.map((m) =>
      api.post('/notifications', {
        userId: m.id,
        title,
        message,
        type,
        bookingId,
        isRead: false,
      })
    )
  );
  emitDataChange('notifications');
}

export async function notifyAdmins({ title, message, type, bookingId }) {
  const admins = await api.get('/users?roles=admin,super_admin');
  await Promise.all(
    admins.map((a) =>
      api.post('/notifications', {
        userId: a.id,
        title,
        message,
        type,
        bookingId,
        isRead: false,
      })
    )
  );
  emitDataChange('notifications');
}

export async function notifyUser({ userId, title, message, type, bookingId }) {
  if (!userId) return;
  await api.post('/notifications', {
    userId,
    title,
    message,
    type,
    bookingId,
    isRead: false,
  });
  emitDataChange('notifications');
}

export async function logApprovalAudit({ actionBy, actionByName, actionType, details }) {
  await api.post('/audit-logs', {
    actionBy,
    actionByName,
    actionType,
    details,
  });
  emitDataChange('audit_logs');
}
