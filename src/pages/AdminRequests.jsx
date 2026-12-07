import { useState, useEffect } from 'react';
import { api, emitDataChange, subscribeResource } from '../services/api';
import { useNavigate } from 'react-router-dom';
import { usePopup } from '../contexts/PopupContext';
import { REGULAR_SLOTS, RAMADAN_SLOTS } from '../hooks/useBookingForm';
import { formatTime } from '../utils/timeUtils';

export default function AdminRequests() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [roomsList, setRoomsList] = useState([]);
  const [availableRooms, setAvailableRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isCheckingRooms, setIsCheckingRooms] = useState(false);
  const [isRamadanMode, setIsRamadanMode] = useState(false);
  const { showAlert } = usePopup();
  
  // Rejection State
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [suggestedRoomId, setSuggestedRoomId] = useState('');
  const [suggestedDate, setSuggestedDate] = useState('');
  const [suggestedSlotIndex, setSuggestedSlotIndex] = useState('');

  // Approval State
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [approveSelectedRequest, setApproveSelectedRequest] = useState(null);
  const [approveRoomId, setApproveRoomId] = useState('');
  const [approvePriority, setApprovePriority] = useState('normal');

  // Details View State
  const [viewSelectedRequest, setViewSelectedRequest] = useState(null);

  useEffect(() => {
    // Only fetch pending and awaiting manager final
    const unsubBookings = subscribeResource(
      'bookings',
      () => api.get('/bookings?status=pending,awaiting_manager_final'),
      (data) => {
        const toMs = (v) => (v ? new Date(v).getTime() || 0 : 0);
        const sorted = [...data].sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setRequests(sorted);
        setLoading(false);
      },
      8000
    );

    const unsubRooms = subscribeResource(
      'rooms',
      () => api.get('/rooms'),
      (r_data) => setRoomsList(r_data),
      15000
    );

    const settingsUnsub = subscribeResource(
      'settings:system',
      () => api.get('/settings/system'),
      (data) => {
        if (data) setIsRamadanMode(!!data.isRamadanMode);
      },
      15000
    );

    return () => { unsubBookings(); unsubRooms(); settingsUnsub(); };
  }, []);

  // Safe date formatter — handles Firestore Timestamp, JS Date, string, or null
  const safeDate = (v) => {
    if (!v) return '';
    try {
      const d = typeof v.toDate === 'function' ? v.toDate() : new Date(v);
      return isNaN(d) ? '' : d.toLocaleDateString('ar-EG');
    } catch { return ''; }
  };

  const currentSlots = isRamadanMode ? RAMADAN_SLOTS : REGULAR_SLOTS;

  const handleApproveClick = async (req) => {
    setApproveSelectedRequest(req);
    setApprovePriority('normal');
    setIsCheckingRooms(true);
    setIsApproveModalOpen(true);
    
    try {
      const dateBookings = await api.get(
        `/bookings?date=${encodeURIComponent(req.date)}&status=approved,awaiting_manager_final`
      );
      const occupiedRoomIds = dateBookings
        .filter((d) => d.timeFrom === req.timeFrom)
        .map((d) => d.roomId);
      
      // Filter out occupied rooms and globally unavailable rooms
      let freeRooms = roomsList.filter(r => !occupiedRoomIds.includes(r.id) && r.status !== 'unavailable');
      
      // Filter by requested room type (lecture vs multi) and capacity
      const requiredCap = Number(req.requiredCapacity) || 0;
      if (req.hallCategory === 'lecture' || req.roomType === 'fixed') {
        freeRooms = freeRooms.filter(r => r.type === 'fixed' && Number(r.capacity) >= requiredCap);
      } else if (req.hallCategory === 'multi' || req.roomType === 'multi') {
        freeRooms = freeRooms.filter(r => r.type === 'multi' && Number(r.capacity) >= requiredCap);
      }
      
      setAvailableRooms(freeRooms);
      
      // Select the requested one if it's free, otherwise default to first available
      if (freeRooms.some(r => r.id === req.roomId)) {
         setApproveRoomId(req.roomId);
      } else {
         setApproveRoomId(freeRooms[0]?.id || '');
      }
    } catch(err) {
      console.error("Error fetching overlapping rooms:", err);
    } finally {
      setIsCheckingRooms(false);
    }
  };

  const submitApprove = async () => {
    if (!approveSelectedRequest || !approveRoomId) return;

    try {
      const isMulti = approveSelectedRequest.roomType === 'multi';
      const targetStatus = isMulti ? 'awaiting_manager_final' : 'approved';

      await api.patch(`/bookings/${encodeURIComponent(approveSelectedRequest.id)}`, {
        status: targetStatus,
        roomId: approveRoomId,
        priority: approvePriority,
        adminApprovedAt: new Date().toISOString()
      });

      if (isMulti) {
        const managers = await api.get('/users?role=branch_manager');
        
        const notifyTasks = managers.map(mDoc => 
          api.post('/notifications', {
            userId: mDoc.id,
            title: 'اعتماد نهائي مطلوب',
            message: `هناك طلب حجز قاعة متعددة الأغراض (${approveRoomId}) بانتظار اعتمادك النهائي`,
            type: 'manager_action',
            bookingId: approveSelectedRequest.id,
            isRead: false
          })
        );
        
        await Promise.all(notifyTasks);
        emitDataChange('notifications');
        showAlert('تمت الموافقة وتخصيص القاعة وتوجيه الطلب لمدير الفرع للاعتماد النهائي', 'success');
      } else {
        showAlert('تم قبول الحجز وتخصيص القاعة بنجاح', 'success');
      }
      
      emitDataChange('bookings');
      setIsApproveModalOpen(false);
      setApproveSelectedRequest(null);
    } catch (e) {
      console.error(e);
      showAlert('حدث خطأ أثناء معالجة الطلب', 'error');
    }
  };

  const handleRejectClick = (req) => {
    setSelectedRequest(req);
    setIsRejectModalOpen(true);
  };

  const submitReject = async () => {
    if (!selectedRequest) return;
    try {
      const suggestedSlot = suggestedSlotIndex !== '' ? currentSlots[suggestedSlotIndex] : null;
      
      const updateData = {
        status: 'rejected',
        rejectReason,
        suggestedRoomId,
        suggestedDate,
        suggestedTimeFrom: suggestedSlot?.from || '',
        suggestedTimeTo: suggestedSlot?.to || '',
        suggestedSlotLabel: suggestedSlot?.label || ''
      };
      
      await api.patch(`/bookings/${encodeURIComponent(selectedRequest.id)}`, updateData);

      let suggestionText = '';
      if (suggestedRoomId || suggestedDate || suggestedSlot) {
        suggestionText = ' البديل المقترح: ';
        suggestionText += suggestedRoomId ? `القاعة ${suggestedRoomId}` : '';
        suggestionText += suggestedDate ? ` يوم ${suggestedDate}` : '';
        suggestionText += suggestedSlot ? ` من ${suggestedSlot.from} إلى ${suggestedSlot.to}` : '';
      }

      // Employee VIP Notification for Rejection
      await api.post('/notifications', {
        userId: selectedRequest.userId,
        title: 'تم رفض طلبك / يتطلب تعديل',
        message: `تم رفض الحجز لأن القاعة أو الوقت غير متاح. السبب: ${rejectReason || 'غير محدد'}.${suggestionText}`,
        type: 'rejection_alert',
        bookingId: selectedRequest.id,
        isRead: false
      });

      emitDataChange('bookings');
      emitDataChange('notifications');

      setIsRejectModalOpen(false);
      setSelectedRequest(null);
      setRejectReason('');
      setSuggestedRoomId('');
      setSuggestedDate('');
      setSuggestedSlotIndex('');
      showAlert('تم إرسال الرفض وإشعار مقدم الطلب بالبدائل المقترحة', 'success');
    } catch (e) {
      console.error(e);
      showAlert('حدث خطأ أثناء إغلاق الطلب', 'error');
    }
  };

  return (
    <div className="rtl" dir="rtl">
      <div className="flex items-center gap-4 mb-8 pt-8 px-4">
        <button onClick={() => navigate('/admin')} className="w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm border border-gray-100 hover:bg-gray-50 transition-colors">
            <span className="material-symbols-outlined text-[#1e3a5f]">arrow_forward</span>
        </button>
        <div>
          <h1 className="text-4xl font-headline font-bold text-[#001e40] tracking-tight">إدارة الطلبات</h1>
          <p className="text-[#5a7698] mt-2 text-lg">معالجة الحجوزات الطارئة والموافقة المبدئية</p>
        </div>
      </div>

      <div className="bg-white rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 p-8 m-4 min-h-[500px]">
        {loading ? (
           <div className="flex justify-center py-20 text-blue-500">
             <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
           </div>
        ) : (
          <div className="space-y-6">
            {requests.map(req => (
              <div key={req.id} className="bg-[#fcfdff] rounded-2xl border border-gray-200 hover:border-[#1e3a5f]/30 hover:shadow-md transition-all relative overflow-hidden">
                {/* Priority stripe */}
                <div className={`absolute top-0 right-0 w-[5px] h-full rounded-l-full ${req.priority === 'urgent' ? 'bg-red-500' : 'bg-[#1e3a5f]'}`}></div>
                
                <div className="p-6 pr-8">
                  {/* Top row: Room ID + Status badges */}
                  <div className="flex justify-between items-start mb-5 flex-wrap gap-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-headline font-black text-[#001e40] text-2xl">قاعة {req.roomId}</span>
                      <span className={`text-[10px] px-3 py-1 rounded-full font-bold ${req.status === 'awaiting_manager_final' ? 'bg-[#b58b4b] text-white' : 'bg-[#eef2f6] text-[#5a7698]'}`}>
                        {req.status === 'awaiting_manager_final' ? 'انتظار المدير' : 'طلب جديد'}
                      </span>
                      <span className={`text-[10px] px-3 py-1 rounded-full font-bold ${req.roomType === 'multi' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                        {req.roomType === 'multi' ? 'متعددة الأغراض' : 'محاضرات'}
                      </span>
                      {req.priority === 'urgent' && (
                        <span className="bg-red-100 text-red-600 border border-red-200 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">local_fire_department</span>
                          عاجل جداً
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 font-bold">
                      {safeDate(req.createdAt)}
                    </span>
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-5">
                    
                    {/* Date & Time */}
                    <div className="bg-blue-50/60 rounded-xl p-4 border border-blue-100">
                      <div className="text-[10px] font-bold text-blue-500 uppercase mb-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">event</span>
                        التاريخ والوقت
                      </div>
                      <div className="font-black text-[#001e40] text-sm">{req.date}</div>
                      <div className="font-bold text-blue-600 text-sm ltr" dir="ltr">{formatTime(req.timeFrom)} — {formatTime(req.timeTo)}</div>
                    </div>

                    {/* Responsible Person */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                      <div className="text-[10px] font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">person</span>
                        المسؤول عن الحدث
                      </div>
                      <div className="font-black text-[#001e40] text-sm">{req.responsibleName}</div>
                      <div className="font-bold text-[#5a7698] text-xs mt-0.5">{req.responsibleJob || 'لا توجد صفة'}</div>
                      <div className="font-bold text-gray-500 text-xs mt-0.5 ltr" dir="ltr">{req.responsibleMobile || '—'}</div>
                    </div>

                    {/* Capacity */}
                    <div className="bg-orange-50/60 rounded-xl p-4 border border-orange-100">
                      <div className="text-[10px] font-bold text-orange-500 uppercase mb-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">groups</span>
                        السعة والنوع
                      </div>
                      <div className="font-black text-[#001e40] text-sm">
                        {req.requiredCapacity ? `${req.requiredCapacity} شخص مطلوب` : 'لم تحدد السعة'}
                      </div>
                      <div className="font-bold text-orange-600 text-xs mt-0.5">
                        {req.hallCategory === 'multi' ? 'قاعة متعددة الأغراض' : 'قاعة محاضرات'}
                      </div>
                    </div>

                    {/* Purpose */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 md:col-span-2 lg:col-span-2">
                      <div className="text-[10px] font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">edit_note</span>
                        الغرض من الاستخدام
                      </div>
                      <div className="font-bold text-[#001e40] italic text-sm leading-relaxed">"{req.purpose || 'لم يحدد غرض'}"</div>
                    </div>

                    {/* Submitter */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                      <div className="text-[10px] font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">badge</span>
                        مقدم الطلب
                      </div>
                      <div className="font-black text-[#001e40] text-sm">{req.userName}</div>
                      <div className="font-bold text-[#5a7698] text-xs mt-0.5">{req.college || '—'}</div>
                      <div className="font-bold text-gray-400 text-xs">{req.userRole}</div>
                    </div>
                  </div>

                  {/* Equipment Row */}
                  <div className="flex flex-wrap gap-2 mb-5">
                    {req.reqMic && (
                      <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-lg flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">mic</span>
                        مايكروفون ({req.reqMicQty})
                      </span>
                    )}
                    {req.reqLaptop && (
                      <span className="px-3 py-1 bg-blue-100 text-blue-700 text-xs font-bold rounded-lg flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">laptop_mac</span>
                        لابتوب / جهاز عرض
                      </span>
                    )}
                    {req.reqVideoConf && (
                      <span className="px-3 py-1 bg-purple-100 text-purple-700 text-xs font-bold rounded-lg flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">video_camera_front</span>
                        فيديو كونفرانس
                      </span>
                    )}
                    {req.reqOther && (
                      <span className="px-3 py-1 bg-gray-200 text-gray-700 text-xs font-bold rounded-lg">
                        أخرى: {req.reqOtherDetails}
                      </span>
                    )}
                    {req.isHolidayEvent && (
                      <span className="px-3 py-1 bg-purple-100 text-purple-700 text-xs font-bold rounded-lg flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">celebration</span>
                        عطلة رسمية
                      </span>
                    )}
                    {req.isOfficialOccasion && (
                      <span className="px-3 py-1 bg-yellow-100 text-yellow-700 text-xs font-bold rounded-lg flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">stars</span>
                        مناسبة رسمية
                      </span>
                    )}
                    {!req.reqMic && !req.reqLaptop && !req.reqVideoConf && !req.reqOther && !req.isHolidayEvent && !req.isOfficialOccasion && (
                      <span className="text-xs text-gray-400 font-bold italic">لا توجد متطلبات إضافية</span>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-4 border-t border-gray-100">
                    {req.status === 'pending' ? (
                      <>
                        <button onClick={() => handleApproveClick(req)} className="flex-1 bg-[#1e3a5f] text-white rounded-xl py-3 text-sm font-black shadow-md hover:-translate-y-[2px] transition-transform flex items-center justify-center gap-2">
                          <span className="material-symbols-outlined text-sm">task_alt</span>
                          اعتماد وتخصيص قاعة
                        </button>
                        <button onClick={() => handleRejectClick(req)} className="flex-1 bg-white text-[#001e40] border border-gray-200 rounded-xl py-3 text-sm font-black hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors flex items-center justify-center gap-2">
                          <span className="material-symbols-outlined text-sm">cancel</span>
                          رفض الطلب
                        </button>
                      </>
                    ) : (
                      <div className="flex-1 text-center py-3 bg-[#fbf0dd]/50 text-[#b58b4b] text-sm font-black rounded-xl border border-[rgba(181,139,75,0.2)] flex items-center justify-center gap-2">
                        <span className="material-symbols-outlined text-sm">forward</span>
                        تم التوجيه لمدير الفرع للاعتماد النهائي
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {requests.length === 0 && (
               <div className="col-span-full text-center py-24 opacity-30 flex flex-col items-center">
                 <span className="material-symbols-outlined text-6xl mb-4 text-[#001e40]">task_alt</span>
                 <p className="font-bold text-[#001e40] text-xl">لا توجد طلبات معلقة حالياً</p>
               </div>
            )}
          </div>
        )}
      </div>

      
      {/* Approve & Allocate Modal */}
      {isApproveModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm rtl" dir="rtl">
          <div className="bg-white rounded-[2rem] p-8 w-full max-w-lg shadow-2xl relative border-t-4 border-[#1e3a5f]">
            <button onClick={() => setIsApproveModalOpen(false)} className="absolute top-4 left-4 text-gray-400 hover:text-red-500 bg-gray-50 rounded-full w-8 h-8 flex items-center justify-center">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
            <h2 className="text-2xl font-headline font-black text-[#001e40] mb-2 flex items-center gap-2">
              <span className="material-symbols-outlined text-blue-500">task_alt</span>
              اعتماد تخصيص القاعة
            </h2>
            <p className="text-xs text-gray-500 font-bold mb-6">مراجعة واختيار القاعة المتاحة لهذا الطلب</p>

            <div className="space-y-4">
               
              <div className="bg-gray-50 p-4 rounded-xl mb-4 border border-gray-100 flex gap-4 text-sm font-bold text-[#5a7698]">
                 <div className="flex-1">
                    <span className="block text-[10px] uppercase opacity-60">التاريخ والوقت</span>
                    <span className="text-[#001e40]">{approveSelectedRequest?.date} | {approveSelectedRequest?.timeFrom}</span>
                 </div>
                 <div className="flex-1">
                    <span className="block text-[10px] uppercase opacity-60">المقدم</span>
                    <span className="text-[#001e40]">{approveSelectedRequest?.responsibleName}</span>
                 </div>
                 <div className="flex-1">
                    <span className="block text-[10px] uppercase opacity-60">السعة المطلوبة</span>
                    <span className="text-[#001e40]">{approveSelectedRequest?.requiredCapacity || 'غير محدد'}</span>
                 </div>
              </div>

              {(approveSelectedRequest?.roomType === 'multi' || approveSelectedRequest?.hallCategory === 'multi') && (
                <div className="space-y-2 mt-4">
                  <label className="block text-xs font-bold text-[#5a7698]">مستوى الأولوية عند التوجيه للإدارة</label>
                  <label className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${approvePriority === 'urgent' ? 'border-red-500 bg-red-50 text-red-600' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                    <input 
                      type="checkbox" 
                      checked={approvePriority === 'urgent'} 
                      onChange={(e) => setApprovePriority(e.target.checked ? 'urgent' : 'normal')} 
                      className="w-5 h-5 accent-red-500 cursor-pointer" 
                    />
                    <span className="material-symbols-outlined text-xl">local_fire_department</span>
                    <span className="font-bold text-sm">تحديد الطلب كعاجل جداً (أولوية قصوى)</span>
                  </label>
                </div>
              )}

              <div className="space-y-2 mt-4">
                <label className="block text-xs font-bold text-[#5a7698]">القاعة النهائية المخصصة</label>
                <select 
                   value={approveRoomId}
                   onChange={e => setApproveRoomId(e.target.value)}
                   className="w-full bg-[#f8fafc] border border-gray-200 rounded-xl px-4 py-3 text-[#001e40] focus:ring-2 focus:ring-[#1e3a5f] font-bold outline-none"
                   disabled={isCheckingRooms || availableRooms.length === 0}
                >
                   {isCheckingRooms ? (
                      <option value="">جاري فحص التوافر...</option>
                   ) : availableRooms.length === 0 ? (
                      <option value="">لا توجد قاعات متاحة تسع هذا العدد في هذا التوقيت</option>
                   ) : (
                      availableRooms.map(r => (
                         <option key={r.id} value={r.id}>
                            {r.roomNumber} ({r.type === 'multi' ? 'متعددة' : 'عادية'}) - سعة: {r.capacity}
                         </option>
                      ))
                   )}
                </select>
                <p className="text-[10px] text-gray-400 mt-1">* القائمة تظهر القاعات المجانية فقط وتستوعب العدد المطلوب.</p>
              </div>

              <div className="flex gap-4 mt-8 pt-6 border-t border-gray-100">
                <button 
                  onClick={submitApprove}
                  className="px-6 py-3 bg-[#1e3a5f] text-white rounded-xl font-bold hover:bg-[#152e4d] transition-all flex-1 shadow-md hover:-translate-y-1"
                >
                  تأكيد واعتماد الحجز
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm rtl" dir="rtl">
          <div className="bg-white rounded-[2rem] p-8 w-full max-w-lg shadow-2xl relative border-t-4 border-red-500">
            <button onClick={() => setIsRejectModalOpen(false)} className="absolute top-4 left-4 text-gray-400 hover:text-red-500 bg-gray-50 rounded-full w-8 h-8 flex items-center justify-center">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
            <h2 className="text-2xl font-headline font-black text-[#001e40] mb-2">رفض الطلب</h2>
            <p className="text-xs text-gray-500 font-bold mb-6">إلغاء حجز القاعة: <span className="text-red-500">{selectedRequest?.roomId}</span></p>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#5a7698]">سبب الإلغاء (اختياري)</label>
                <textarea 
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-red-500 resize-none outline-none font-bold text-sm" 
                  placeholder="الوقت غير متاح لتزامن محاضرة أخرى..." 
                  rows={3}
                ></textarea>
              </div>
              
              <div className="space-y-4 pt-4 border-t border-gray-100">
                <h3 className="text-sm font-bold text-[#001e40]">غرفة أو موعد بديل مقترح (اختياري)</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                   <div className="space-y-2">
                     <label className="block text-xs font-bold text-[#5a7698]">القاعة المقترحة</label>
                     <select 
                       value={suggestedRoomId}
                       onChange={e => setSuggestedRoomId(e.target.value)}
                       className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 font-bold text-sm outline-none focus:ring-2 focus:ring-red-500 appearance-none"
                     >
                       <option value="">لا يوجد تغيير</option>
                       {roomsList.filter(r => r.status !== 'unavailable').map(r => (
                         <option key={r.id} value={r.id}>{r.roomNumber}</option>
                       ))}
                     </select>
                   </div>
                   
                   <div className="space-y-2">
                     <label className="block text-xs font-bold text-[#5a7698]">التاريخ المقترح</label>
                     <input 
                        type="date"
                        value={suggestedDate}
                        onChange={e => setSuggestedDate(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 text-right font-bold text-sm outline-none focus:ring-2 focus:ring-red-500"
                     />
                   </div>
                   
                   <div className="col-span-1 md:col-span-2 space-y-2">
                     <label className="block text-xs font-bold text-[#5a7698]">الفترة الزمنية المقترحة</label>
                     <select 
                        value={suggestedSlotIndex}
                        onChange={e => setSuggestedSlotIndex(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 font-bold text-sm outline-none focus:ring-2 focus:ring-red-500 appearance-none"
                     >
                        <option value="">لا يوجد تغيير</option>
                        {currentSlots.map((s, idx) => (
                          <option key={idx} value={idx}>{s.label}</option>
                        ))}
                     </select>
                   </div>
                </div>
              </div>

              <div className="flex gap-4 mt-8 pt-6 border-t border-gray-100">
                <button 
                  onClick={submitReject}
                  className="px-6 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-colors flex-1"
                >
                  إرسال الرفض وإشعار الموظف
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Details View Modal */}
      {viewSelectedRequest && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-sm rtl" dir="rtl" onClick={() => setViewSelectedRequest(null)}>
          <div className="bg-white rounded-[2rem] p-8 w-full max-w-2xl shadow-2xl relative max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <button onClick={() => setViewSelectedRequest(null)} className="absolute top-6 left-6 text-gray-400 hover:text-red-500 bg-gray-50 rounded-full w-8 h-8 flex items-center justify-center">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
            <h2 className="text-2xl font-headline font-black text-[#001e40] mb-6 border-b pb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-blue-600">info</span>
              التفاصيل الكاملة لطلب الحجز
            </h2>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                 <div className="text-xs text-gray-500 font-bold mb-1">تاريخ ووقت الفعالية</div>
                 <div className="font-black text-[#001e40]">{viewSelectedRequest.date}</div>
                 <div className="text-sm font-bold text-blue-600 ltr text-right" dir="ltr">{viewSelectedRequest.timeFrom} - {viewSelectedRequest.timeTo}</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                 <div className="text-xs text-gray-500 font-bold mb-1">المسؤول عن الحدث</div>
                 <div className="font-black text-[#001e40]">{viewSelectedRequest.responsibleName}</div>
                 <div className="text-sm font-bold text-[#5a7698]">{viewSelectedRequest.responsibleJob}</div>
                 <div className="text-xs font-bold text-gray-400 mt-1" dir="ltr">{viewSelectedRequest.responsibleMobile}</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                 <div className="text-xs text-gray-500 font-bold mb-1">القاعة المستهدفة / السعة</div>
                 <div className="font-black text-[#001e40]">{viewSelectedRequest.roomId} ({viewSelectedRequest.roomType === 'multi' ? 'متعددة' : 'محاضرات'})</div>
                 <div className="text-sm font-bold text-orange-600">السعة المطلوبة: {viewSelectedRequest.requiredCapacity || 'غير محدد'} شخص</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                 <div className="text-xs text-gray-500 font-bold mb-1">مقدم الطلب</div>
                 <div className="font-black text-[#001e40]">{viewSelectedRequest.userName}</div>
                 <div className="text-sm font-bold text-[#5a7698]">{viewSelectedRequest.userRole}</div>
                 <div className="text-xs font-bold text-gray-400">{viewSelectedRequest.college}</div>
              </div>
              <div className="col-span-2 bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                 <div className="text-xs text-blue-500 font-bold mb-1">الغرض من الاستخدام</div>
                 <div className="font-bold text-[#001e40] italic">"{viewSelectedRequest.purpose}"</div>
              </div>
              <div className="col-span-2 bg-gray-50 p-4 rounded-xl border border-gray-100">
                 <div className="text-xs text-gray-500 font-bold mb-2">التجهيزات الفنية المطلوبة</div>
                 <div className="flex flex-wrap gap-2">
                    {viewSelectedRequest.reqMic && <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-lg flex items-center gap-1"><span className="material-symbols-outlined text-[14px]">mic</span> مايكروفون ({viewSelectedRequest.reqMicQty})</span>}
                    {viewSelectedRequest.reqLaptop && <span className="px-3 py-1 bg-blue-100 text-blue-700 text-xs font-bold rounded-lg flex items-center gap-1"><span className="material-symbols-outlined text-[14px]">laptop_mac</span> لابتوب / جهاز عرض</span>}
                    {viewSelectedRequest.reqVideoConf && <span className="px-3 py-1 bg-purple-100 text-purple-700 text-xs font-bold rounded-lg flex items-center gap-1"><span className="material-symbols-outlined text-[14px]">video_camera_front</span> فيديو كونفرانس</span>}
                    {viewSelectedRequest.reqOther && <span className="px-3 py-1 bg-gray-200 text-gray-700 text-xs font-bold rounded-lg">أخرى: {viewSelectedRequest.reqOtherDetails}</span>}
                    {!viewSelectedRequest.reqMic && !viewSelectedRequest.reqLaptop && !viewSelectedRequest.reqVideoConf && !viewSelectedRequest.reqOther && <span className="text-sm font-bold text-gray-400">لا توجد تجهيزات خاصة مطلوبة.</span>}
                 </div>
              </div>
            </div>
            
            <div className="mt-8 text-center">
              <button onClick={() => setViewSelectedRequest(null)} className="px-8 py-3 bg-[#001e40] text-white rounded-xl font-bold hover:bg-[#1e3a5f] transition-all">إغلاق التفاصيل</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
