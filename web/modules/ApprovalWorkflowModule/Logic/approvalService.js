import { emitDataChange } from '../../SharedModule/Data/api';
import { patchBookingApproval, postInstantBooking } from '../Data/approvalApi';
import { notifyBranchManagers, notifyAdmins, notifyUser, logApprovalAudit } from '../External/approvalNotifier';

export async function approveRequestByAdmin(request, approveRoomId, approvePriority) {
  const isMulti = request.roomType === 'multi';
  const targetStatus = isMulti ? 'awaiting_manager_final' : 'approved';

  await patchBookingApproval(request.id, {
    status: targetStatus,
    roomId: approveRoomId,
    priority: approvePriority,
    adminApprovedAt: new Date().toISOString(),
  });

  if (isMulti) {
    await notifyBranchManagers({
      title: 'اعتماد نهائي مطلوب',
      message: `هناك طلب حجز قاعة متعددة الأغراض (${approveRoomId}) بانتظار اعتمادك النهائي`,
      type: 'manager_action',
      bookingId: request.id,
    });
  }

  emitDataChange('bookings');
  return isMulti;
}

export async function rejectRequestByAdmin(request, rejectReason, suggestedDate) {
  await patchBookingApproval(request.id, {
    status: 'rejected',
    rejectReason,
    suggestedDate,
  });

  const suggestionText = suggestedDate ? ` التاريخ البديل المقترح: ${suggestedDate}` : '';
  await notifyUser({
    userId: request.userId,
    title: 'تم رفض طلبك / يتطلب تعديل',
    message: `تم رفض الحجز لأن القاعة أو الوقت غير متاح. السبب: ${rejectReason || 'غير محدد'}.${suggestionText}`,
    type: 'rejection_alert',
    bookingId: request.id,
  });

  emitDataChange('bookings');
}

export async function approveRequestByBranchManager(bookingInfo) {
  await patchBookingApproval(bookingInfo.id, {
    status: 'approved',
    branchApprovedAt: new Date().toISOString(),
  });

  await Promise.all([
    notifyAdmins({
      title: 'تأكيد حجز متعدد الأغراض',
      message: `قام مدير الفرع بالموافقة النهائية على حجز القاعة (${bookingInfo.roomId || bookingInfo.id}) الخاص بـ ${bookingInfo.responsibleName || ''}`,
      type: 'vip_alert',
      bookingId: bookingInfo.id,
    }),
    notifyUser({
      userId: bookingInfo.userId,
      title: 'تم اعتماد حجزك نهائياً',
      message: `تمت الموافقة النهائية من مدير الفرع على حجز القاعة (${bookingInfo.roomId}) بتاريخ ${bookingInfo.date}.`,
      type: 'approval_alert',
      bookingId: bookingInfo.id,
    }),
  ]);

  emitDataChange('bookings');
}

export async function rejectRequestByBranchManager(rejectTarget, reason, currentUser) {
  const cleanReason = reason.trim() || 'تم الرفض من قبل مدير الفرع';
  await patchBookingApproval(rejectTarget.id, {
    status: 'rejected',
    rejectReason: cleanReason,
    rejectedBy: 'branch_manager',
    rejectedAt: new Date().toISOString(),
  });

  await Promise.all([
    notifyUser({
      userId: rejectTarget.userId,
      title: 'تم رفض طلب الحجز من مدير الفرع',
      message: `تم رفض حجز القاعة (${rejectTarget.roomId}) بتاريخ ${rejectTarget.date}. السبب: ${reason.trim() || 'غير محدد'}`,
      type: 'rejection_alert',
      bookingId: rejectTarget.id,
    }),
    notifyAdmins({
      title: 'رفض حجز متعدد الأغراض',
      message: `قام مدير الفرع برفض حجز القاعة (${rejectTarget.roomId}) الخاص بـ ${rejectTarget.responsibleName || ''}. السبب: ${reason.trim() || 'غير محدد'}`,
      type: 'rejection_alert',
      bookingId: rejectTarget.id,
    }),
    logApprovalAudit({
      actionBy: currentUser?.email || 'manager@aast.edu',
      actionByName: currentUser?.displayName || 'مدير الفرع',
      actionType: 'MANAGER_REJECT_BOOKING',
      details: `رفض طلب حجز القاعة (${rejectTarget.roomId}) بتاريخ ${rejectTarget.date} — السبب: ${reason.trim() || 'غير محدد'}`,
    }),
  ]);

  emitDataChange('bookings');
}

export async function createManagerInstantBooking(instantForm, currentUser) {
  await postInstantBooking({
    roomId: instantForm.roomId,
    roomType: 'multi',
    hallCategory: 'multi',
    date: instantForm.date,
    timeFrom: instantForm.timeFrom,
    timeTo: instantForm.timeTo,
    purpose: instantForm.purpose.trim(),
    responsibleName: instantForm.responsibleName.trim() || currentUser?.displayName || 'مدير الفرع',
    userId: currentUser?.uid || 'manager',
    userName: currentUser?.displayName || 'مدير الفرع',
    userRole: 'branch_manager',
    status: 'approved',
    priority: instantForm.isUrgent ? 'urgent' : 'normal',
    isUrgent: instantForm.isUrgent,
    isInstantBooking: true,
    branchApprovedAt: new Date().toISOString(),
  });

  await logApprovalAudit({
    actionBy: currentUser?.email || 'manager@aast.edu',
    actionByName: currentUser?.displayName || 'مدير الفرع',
    actionType: 'INSTANT_BOOKING',
    details: `حجز فوري مباشر للقاعة (${instantForm.roomId}) بتاريخ ${instantForm.date} (${instantForm.timeFrom} - ${instantForm.timeTo})`,
  });

  emitDataChange('bookings');
}
