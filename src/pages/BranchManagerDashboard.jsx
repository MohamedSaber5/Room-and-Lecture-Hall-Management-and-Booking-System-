import { useState, useEffect } from 'react';
import { api, emitDataChange, subscribeResource } from '../services/api';
import { useNavigate } from 'react-router-dom';
import EditBookingModal from '../components/bookings/EditBookingModal';
import { usePopup } from '../contexts/PopupContext';
import { formatTime } from '../utils/timeUtils';

export default function BranchManagerDashboard() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [rooms, setRooms] = useState({});
  const [isRamadanMode, setIsRamadanMode] = useState(false);
  const [isSettingsLoading, setIsSettingsLoading] = useState(true);
  const [auditLogs, setAuditLogs] = useState([]);
  const { showAlert, showConfirm } = usePopup();

  useEffect(() => {
    // 1. Fetch multi-purpose rooms metadata once
    const fetchRooms = async () => {
      try {
        const list = await api.get('/rooms?type=multi');
        const roomsMap = {};
        list.forEach(d => {
          roomsMap[d.id] = d;
        });
        setRooms(roomsMap);
      } catch (e) {
        console.error(e);
      }
    };
    fetchRooms();

    // 2. Listen to pending multi-purpose bookings
    const unsubscribe = subscribeResource(
      'bookings',
      () => api.get('/bookings?roomType=multi&status=awaiting_manager_final'),
      (data) => {
        const sorted = [...data].sort((a, b) => {
          const aIsUrgent = a.priority === 'urgent' || a.isUrgent === true;
          const bIsUrgent = b.priority === 'urgent' || b.isUrgent === true;
          if (aIsUrgent && !bIsUrgent) return -1;
          if (!aIsUrgent && bIsUrgent) return 1;
          const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return tB - tA;
        });
        setRequests(sorted);
        setLoading(false);
      },
      8000
    );

    // 3. Listen to system settings (Ramadan Mode)
    const settingsUnsubscribe = subscribeResource(
      'settings:system',
      () => api.get('/settings/system'),
      (data) => {
        if (data) setIsRamadanMode(!!data.isRamadanMode);
        setIsSettingsLoading(false);
      },
      15000
    );

    // 4. Fetch Audit Logs for activity tracking
    const auditUnsubscribe = subscribeResource(
      'audit_logs',
      () => api.get('/audit-logs'),
      (logs) => setAuditLogs(logs),
      10000
    );

    return () => {
      unsubscribe();
      settingsUnsubscribe();
      auditUnsubscribe();
    };
  }, []);

  const toggleRamadanMode = async () => {
    try {
      const newMode = !isRamadanMode;
      await api.patch('/settings/system', { isRamadanMode: newMode });
      emitDataChange('settings:system');
      showAlert(newMode ? 'تم تفعيل وضع رمضان للنظام بالكامل' : 'تم العودة للمواعيد العادية', 'success');
    } catch (e) {
      console.error(e);
      showAlert('حدث خطأ أثناء تحديث الإعدادات', 'error');
    }
  };

  const handleApprove = async (id) => {
    showConfirm('هل أنت متأكد من اعتماد هذا الحجز؟', async () => {
      try {
        await api.patch(`/bookings/${encodeURIComponent(id)}`, {
          status: 'approved',
          branchApprovedAt: new Date().toISOString()
        });

        // VIP Admin Notification
        const admins = await api.get('/users?roles=admin,super_admin');
        const bookingInfo = requests.find(r => r.id === id);
        const notifyTasks = admins.map(aDoc => api.post('/notifications', {
             userId: aDoc.id,
             title: 'تأكيد حجز متعدد الأغراض',
             message: `قام مدير الفرع بالموافقة النهائية على حجز القاعة (${bookingInfo?.roomId || id}) الخاص بـ ${bookingInfo?.responsibleName || ''}`,
             type: 'vip_alert',
             bookingId: id,
             isRead: false
        }));
        await Promise.all(notifyTasks);

        emitDataChange('bookings');
        emitDataChange('notifications');

        showAlert('تم منح الاعتماد النهائي للطلب بنجاح', 'success');
      } catch (e) {
        console.error(e);
        showAlert('حدث خطأ أثناء الاعتماد', 'error');
      }
    });
  };

  const handleEdit = (booking) => {
    setSelectedBooking(booking);
    setIsEditModalOpen(true);
  };

  return (
    <div className="animate-in fade-in duration-700">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-10 gap-4">
        <div>
          <h1 className="text-4xl font-headline font-bold text-primary tracking-tight">اعتمادات مدير الفرع</h1>
          <p className="text-on-surface-variant mt-2 text-lg">مراجعة واعتماد طلبات القاعات متعددة الأغراض</p>
        </div>
        <div className="flex flex-col md:flex-row gap-3">
          {/* Ramadan Mode Toggle */}
          {isRamadanMode ? (
            <button 
              onClick={toggleRamadanMode}
              disabled={isSettingsLoading}
              className="ramadan-ornate-badge pulse-emerald-glow px-6 py-2.5 rounded-full flex items-center gap-2.5 font-bold transition-all duration-300 text-white hover:scale-[1.03]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="#fbbf24" className="shrink-0 drop-shadow-[0_0_5px_rgba(251,191,36,0.8)] animate-pulse">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c1.23 0 2.4-.22 3.48-.62a10.007 10.007 0 0 1-7.1-12.87C10.05 4.3 11.02 3.01 12 2zm1 4l1.24 2.51L17 8.89l-1.81 1.76.43 2.5L13 11.97l-2.62 1.38.5-2.91-2.11-2.05 2.92-.42L13 6z" />
              </svg>
              <span>وضع رمضان: نشط</span>
            </button>
          ) : (
            <button 
              onClick={toggleRamadanMode}
              disabled={isSettingsLoading}
              className="px-5 py-2.5 rounded-xl bg-white text-[#5d4201] border-2 border-[#ebd9bf] shadow-sm hover:border-[#cda250] hover:bg-[#faf6ee] transition-all duration-300 flex items-center gap-2 font-bold hover:-translate-y-0.5"
            >
              <span className="material-symbols-outlined text-[#8b6a37] text-[18px]">schedule</span>
              <span>تفعيل وضع رمضان</span>
            </button>
          )}
          <div className="bg-secondary/10 px-4 py-2 rounded-2xl flex items-center gap-2 border border-secondary/20 shadow-sm">
            <span className="material-symbols-outlined text-secondary">verified_user</span>
            <span className="text-secondary font-bold">صلاحية الاعتماد النهائي</span>
          </div>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-3xl p-8 shadow-sm border border-surface-container-high flex flex-col min-h-[500px] relative overflow-hidden">
        <div className="absolute top-0 right-0 w-full h-1 bg-gradient-to-l from-primary via-secondary to-primary"></div>
        
        <div className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-2xl font-headline font-bold text-primary flex items-center gap-3">
              الطلبات المعلقة 
              <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-bold">{requests.length}</span>
            </h2>
            <p className="text-sm text-on-surface-variant mt-1 italic">يظهر هنا فقط حجوزات القاعات متعددة الأغراض</p>
          </div>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-2 gap-8">
          {requests.map(req => {
            const roomInfo = rooms[req.roomId];
            return (
              <div key={req.id} className="bg-surface-container-lowest rounded-2xl p-6 border-2 border-surface-container-high hover:border-secondary/40 transition-all shadow-sm hover:shadow-xl group relative overflow-hidden">
                <div className="absolute top-0 left-0 w-2 h-full bg-secondary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                
                {/* Header: Room Name & Details */}
                <div className="flex justify-between items-start mb-6">
                  <div className="space-y-1">
                    <div className="font-black text-primary text-2xl font-headline">
                      {roomInfo?.roomNumber || req.roomId}
                    </div>
                    {roomInfo && (
                      <div className="flex items-center gap-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        <span className="bg-surface-container-highest px-2 py-1 rounded">مبنى {roomInfo.building}</span>
                        <span className="bg-surface-container-highest px-2 py-1 rounded">الدور {roomInfo.floor}</span>
                        <span className="bg-secondary/20 text-secondary px-2 py-1 rounded">سعة {roomInfo.capacity} فرداً</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {(req.priority === 'urgent' || req.isUrgent === true) && (
                      <span className="bg-red-100 text-red-600 border border-red-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter flex items-center gap-1 shadow-sm">
                        <span className="material-symbols-outlined text-[12px]">local_fire_department</span>
                        عاجل جداً
                      </span>
                    )}
                    <span className="bg-primary/5 text-primary border border-primary/20 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter">بانتظار الاعتماد النهائي</span>
                  </div>
                </div>

                {/* Body: Date & Person */}
                <div className="grid grid-cols-2 gap-4 mb-8">
                  <div className="bg-surface-container-low p-3 rounded-xl flex items-center gap-3">
                    <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-lg flex items-center justify-center shadow-sm text-primary">
                      <span className="material-symbols-outlined">event</span>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold opacity-50 uppercase">التاريخ</div>
                      <div className="text-sm font-black">{req.date}</div>
                    </div>
                  </div>
                  <div className="bg-surface-container-low p-3 rounded-xl flex items-center gap-3">
                    <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-lg flex items-center justify-center shadow-sm text-secondary">
                      <span className="material-symbols-outlined">schedule</span>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold opacity-50 uppercase">الوقت</div>
                      <div className="text-sm font-black ltr" dir="ltr">{formatTime(req.timeFrom)} - {formatTime(req.timeTo)}</div>
                    </div>
                  </div>
                  <div className="col-span-2 bg-surface-container-low p-3 rounded-xl flex items-center gap-3">
                    <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-lg flex items-center justify-center shadow-sm text-green-600">
                      <span className="material-symbols-outlined">account_circle</span>
                    </div>
                    <div className="flex-1">
                      <div className="text-[10px] font-bold opacity-50 uppercase">مقدم الطلب</div>
                      <div className="text-sm font-black">{req.responsibleName} <span className="text-xs font-medium opacity-60">({req.userName})</span></div>
                    </div>
                  </div>
                </div>

                {/* Purpose Snippet */}
                <div className="mb-8 space-y-3">
                  <div className="border-r-4 border-primary/20 pr-4 py-2 bg-primary/5 rounded-l-xl">
                      <div className="text-[10px] font-black text-primary uppercase mb-1">الغرض من الاستخدام:</div>
                      <p className="text-sm leading-relaxed text-on-surface font-medium italic">"{req.purpose}"</p>
                  </div>
                  
                  {(req.isHolidayEvent || req.isOfficialOccasion) && (
                    <div className="flex flex-wrap gap-2 animate-in fade-in slide-in-from-right-4">
                      {req.isHolidayEvent && (
                        <div className="bg-secondary/10 text-secondary border border-secondary/20 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm">
                           <span className="material-symbols-outlined text-[16px]">celebration</span>
                           عطلة / نهاية الأسبوع
                        </div>
                      )}
                      {req.isOfficialOccasion && (
                        <div className="bg-[#b58b4b]/10 text-[#8b6a37] border border-[#b58b4b]/20 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm">
                           <span className="material-symbols-outlined text-[16px]">stars</span>
                           مناسبة رسمية ذات أولوية
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-4">
                  <button 
                    onClick={() => handleApprove(req.id)} 
                    className="flex-1 bg-primary text-white rounded-2xl py-3.5 text-sm font-black hover:bg-primary-container hover:scale-[1.02] transition-all shadow-[0_8px_20px_-8px_rgba(0,30,64,0.4)] flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined">verified</span>
                    اعتماد الطلب
                  </button>
                  <button 
                    onClick={() => handleEdit(req)} 
                    className="bg-surface-container-highest text-on-surface rounded-2xl px-6 py-3.5 text-sm font-black hover:bg-secondary/10 hover:text-secondary transition-all flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined">edit_note</span>
                    تعديل
                  </button>
                </div>
              </div>
            );
          })}

          {!loading && requests.length === 0 && (
            <div className="col-span-full py-32 text-center flex flex-col items-center gap-6 animate-in fade-in slide-in-from-bottom-8 duration-500">
               <div className="w-24 h-24 bg-surface-container-high rounded-full flex items-center justify-center">
                  <span className="material-symbols-outlined text-5xl text-on-surface-variant/40">assignment_turned_in</span>
               </div>
               <div>
                 <p className="text-2xl font-headline font-bold text-on-surface-variant">جميع المهمات مكتملة!</p>
                 <p className="text-on-surface-variant/60 mt-1">لا توجد طلبات قاعات متعددة الأغراض بانتظارك حالياً.</p>
               </div>
            </div>
          )}
        </div>
      </div>

      <EditBookingModal 
        booking={selectedBooking} 
        isOpen={isEditModalOpen} 
        onClose={() => setIsEditModalOpen(false)} 
        onUpdate={() => {/* Re-fetch handled by onSnapshot */}} 
      />


    </div>
  );
}

 