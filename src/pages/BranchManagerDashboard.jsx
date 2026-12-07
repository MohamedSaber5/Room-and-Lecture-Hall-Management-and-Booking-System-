import { useState, useEffect, useMemo } from 'react';
import { api, emitDataChange, subscribeResource } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import EditBookingModal from '../components/bookings/EditBookingModal';
import { usePopup } from '../contexts/PopupContext';
import { formatTime } from '../utils/timeUtils';
import { getHourOptions } from '../hooks/useBookingForm';

export default function BranchManagerDashboard() {
  const { currentUser } = useAuth();
  const [allMultiBookings, setAllMultiBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'instant' | 'history'

  const [selectedBooking, setSelectedBooking] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Reject Modal State
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  // Instant Booking State
  const [instantForm, setInstantForm] = useState({
    roomId: '',
    date: new Date().toISOString().split('T')[0],
    timeFrom: '10:00',
    timeTo: '12:00',
    purpose: '',
    responsibleName: '',
    isUrgent: true,
  });
  const [isSubmittingInstant, setIsSubmittingInstant] = useState(false);

  // History Filters
  const [historyStatus, setHistoryStatus] = useState('all');
  const [historyDate, setHistoryDate] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  const [rooms, setRooms] = useState({});
  const [roomsList, setRoomsList] = useState([]);
  const [isRamadanMode, setIsRamadanMode] = useState(false);
  const [isSettingsLoading, setIsSettingsLoading] = useState(true);
  const { showAlert, showConfirm } = usePopup();

  useEffect(() => {
    const fetchRooms = async () => {
      try {
        const list = await api.get('/rooms?type=multi');
        setRoomsList(list);
        const roomsMap = {};
        list.forEach((d) => { roomsMap[d.id] = d; });
        setRooms(roomsMap);
        if (list.length > 0) {
          setInstantForm((prev) => ({ ...prev, roomId: prev.roomId || list[0].id }));
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchRooms();

    const unsubscribe = subscribeResource(
      'bookings',
      () => api.get('/bookings?roomType=multi'),
      (data) => {
        setAllMultiBookings(data);
        setLoading(false);
      },
      8000
    );

    const settingsUnsubscribe = subscribeResource(
      'settings:system',
      () => api.get('/settings/system'),
      (data) => {
        if (data) setIsRamadanMode(!!data.isRamadanMode);
        setIsSettingsLoading(false);
      },
      15000
    );

    return () => {
      unsubscribe();
      settingsUnsubscribe();
    };
  }, []);

  // Pending requests sorted: urgent first, then newest
  const requests = useMemo(() => {
    return allMultiBookings
      .filter((b) => b.status === 'awaiting_manager_final')
      .sort((a, b) => {
        const aIsUrgent = a.priority === 'urgent' || a.isUrgent === true;
        const bIsUrgent = b.priority === 'urgent' || b.isUrgent === true;
        if (aIsUrgent && !bIsUrgent) return -1;
        if (!aIsUrgent && bIsUrgent) return 1;
        const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tB - tA;
      });
  }, [allMultiBookings]);

  // Stats KPIs
  const stats = useMemo(() => {
    const pending = allMultiBookings.filter((b) => b.status === 'awaiting_manager_final').length;
    const approved = allMultiBookings.filter((b) => b.status === 'approved' || b.status === 'approved_by_branch').length;
    const rejected = allMultiBookings.filter((b) => b.status === 'rejected').length;
    const urgent = allMultiBookings.filter((b) => b.priority === 'urgent' || b.isUrgent === true).length;
    return { pending, approved, rejected, total: allMultiBookings.length, urgent };
  }, [allMultiBookings]);

  // Filtered History
  const historyItems = useMemo(() => {
    return allMultiBookings
      .filter((b) => {
        if (historyStatus !== 'all' && b.status !== historyStatus) return false;
        if (historyDate && b.date !== historyDate) return false;
        if (historySearch.trim()) {
          const q = historySearch.toLowerCase();
          const text = `${b.roomId || ''} ${b.purpose || ''} ${b.responsibleName || ''} ${b.userName || ''}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tB - tA;
      });
  }, [allMultiBookings, historyStatus, historyDate, historySearch]);

  const hourOptions = getHourOptions(isRamadanMode);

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
          branchApprovedAt: new Date().toISOString(),
        });

        const bookingInfo = requests.find((r) => r.id === id);
        const admins = await api.get('/users?roles=admin,super_admin');
        const notifyTasks = admins.map((aDoc) =>
          api.post('/notifications', {
            userId: aDoc.id,
            title: 'تأكيد حجز متعدد الأغراض',
            message: `قام مدير الفرع بالموافقة النهائية على حجز القاعة (${bookingInfo?.roomId || id}) الخاص بـ ${bookingInfo?.responsibleName || ''}`,
            type: 'vip_alert',
            bookingId: id,
            isRead: false,
          })
        );
        if (bookingInfo?.userId) {
          notifyTasks.push(
            api.post('/notifications', {
              userId: bookingInfo.userId,
              title: 'تم اعتماد حجزك نهائياً',
              message: `تمت الموافقة النهائية من مدير الفرع على حجز القاعة (${bookingInfo.roomId}) بتاريخ ${bookingInfo.date}.`,
              type: 'approval_alert',
              bookingId: id,
              isRead: false,
            })
          );
        }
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

  const handleSubmitReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setIsRejecting(true);
    try {
      await api.patch(`/bookings/${encodeURIComponent(rejectTarget.id)}`, {
        status: 'rejected',
        rejectReason: rejectReason.trim() || 'تم الرفض من قبل مدير الفرع',
        rejectedBy: 'branch_manager',
        rejectedAt: new Date().toISOString(),
      });

      const notifyTasks = [];
      if (rejectTarget.userId) {
        notifyTasks.push(
          api.post('/notifications', {
            userId: rejectTarget.userId,
            title: 'تم رفض طلب الحجز من مدير الفرع',
            message: `تم رفض حجز القاعة (${rejectTarget.roomId}) بتاريخ ${rejectTarget.date}. السبب: ${rejectReason.trim() || 'غير محدد'}`,
            type: 'rejection_alert',
            bookingId: rejectTarget.id,
            isRead: false,
          })
        );
      }
      const admins = await api.get('/users?roles=admin,super_admin');
      admins.forEach((aDoc) => {
        notifyTasks.push(
          api.post('/notifications', {
            userId: aDoc.id,
            title: 'رفض حجز متعدد الأغراض',
            message: `قام مدير الفرع برفض حجز القاعة (${rejectTarget.roomId}) الخاص بـ ${rejectTarget.responsibleName || ''}. السبب: ${rejectReason.trim() || 'غير محدد'}`,
            type: 'rejection_alert',
            bookingId: rejectTarget.id,
            isRead: false,
          })
        );
      });
      await Promise.all(notifyTasks);

      await api.post('/audit-logs', {
        actionBy: currentUser?.email || 'manager@aast.edu',
        actionByName: currentUser?.displayName || 'مدير الفرع',
        actionType: 'MANAGER_REJECT_BOOKING',
        details: `رفض طلب حجز القاعة (${rejectTarget.roomId}) بتاريخ ${rejectTarget.date} — السبب: ${rejectReason.trim() || 'غير محدد'}`,
      });

      emitDataChange('bookings');
      emitDataChange('notifications');
      emitDataChange('audit_logs');
      setRejectTarget(null);
      setRejectReason('');
      showAlert('تم رفض الطلب وإشعار مقدم الطلب والإدارة', 'info');
    } catch (err) {
      console.error(err);
      showAlert('حدث خطأ أثناء رفض الطلب', 'error');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleInstantSubmit = async (e) => {
    e.preventDefault();
    if (!instantForm.roomId || !instantForm.date || !instantForm.purpose.trim()) {
      showAlert('يرجى تعبئة جميع الحقول المطلوبة', 'warning');
      return;
    }
    if (instantForm.timeTo <= instantForm.timeFrom) {
      showAlert('وقت النهاية يجب أن يكون بعد وقت البداية', 'warning');
      return;
    }
    const [iy, im, id] = instantForm.date.split('-').map(Number);
    const [ih, imin] = instantForm.timeFrom.split(':').map(Number);
    const selectedStart = new Date(iy, im - 1, id, ih, imin || 0, 0);
    if (selectedStart.getTime() <= Date.now()) {
      showAlert('عفواً، لا يمكن الحجز في تاريخ أو وقت قد مضى بالفعل.', 'warning');
      return;
    }
    if (isRamadanMode && instantForm.timeTo > '16:00') {
      showAlert('أقصى وقت للحجز في وضع رمضان هو الساعة 4:00 مساءً', 'warning');
      return;
    }

    setIsSubmittingInstant(true);
    try {
      await api.post('/bookings', {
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

      await api.post('/audit-logs', {
        actionBy: currentUser?.email || 'manager@aast.edu',
        actionByName: currentUser?.displayName || 'مدير الفرع',
        actionType: 'INSTANT_BOOKING',
        details: `حجز فوري مباشر للقاعة (${instantForm.roomId}) بتاريخ ${instantForm.date} (${instantForm.timeFrom} - ${instantForm.timeTo})`,
      });

      emitDataChange('bookings');
      emitDataChange('audit_logs');
      setInstantForm((prev) => ({ ...prev, purpose: '', responsibleName: '' }));
      showAlert('تم تنفيذ الحجز الفوري واعتماده مباشرة!', 'success');
      setActiveTab('history');
    } catch (err) {
      console.error(err);
      showAlert('حدث خطأ أثناء تنفيذ الحجز الفوري', 'error');
    } finally {
      setIsSubmittingInstant(false);
    }
  };

  const handleEdit = (booking) => {
    setSelectedBooking(booking);
    setIsEditModalOpen(true);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'approved':
      case 'approved_by_branch':
        return <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">معتمد</span>;
      case 'rejected':
        return <span className="px-3 py-1 rounded-full bg-error-container text-on-error-container text-xs font-bold">مرفوض</span>;
      case 'awaiting_manager_final':
        return <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">بانتظار الاعتماد</span>;
      default:
        return <span className="px-3 py-1 rounded-full bg-surface-container-highest text-on-surface-variant text-xs font-bold">قيد المراجعة</span>;
    }
  };

  return (
    <div className="animate-in fade-in duration-700 pb-16 rtl" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div>
          <h1 className="text-4xl font-headline font-bold text-primary tracking-tight">لوحة تحكم مدير الفرع</h1>
          <p className="text-on-surface-variant mt-2 text-lg">اعتماد القاعات متعددة الأغراض، الحجز الفوري الطارئ، وسجل القرارات</p>
        </div>
        <div className="flex flex-wrap gap-3">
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

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-amber-500 shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">بانتظار الاعتماد</div>
          <div className="text-3xl font-headline font-black text-amber-600 mt-1">{stats.pending}</div>
        </div>
        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-emerald-500 shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">مقبولة</div>
          <div className="text-3xl font-headline font-black text-emerald-600 mt-1">{stats.approved}</div>
        </div>
        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-error shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">مرفوضة</div>
          <div className="text-3xl font-headline font-black text-error mt-1">{stats.rejected}</div>
        </div>
        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-red-500 shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">حالات عاجلة</div>
          <div className="text-3xl font-headline font-black text-red-600 mt-1">{stats.urgent}</div>
        </div>
        <div className="col-span-2 md:col-span-1 bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-primary shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">إجمالي الطلبات</div>
          <div className="text-3xl font-headline font-black text-primary mt-1">{stats.total}</div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex flex-wrap gap-2 mb-6 bg-surface-container-low p-2 rounded-2xl border border-surface-container-high w-fit">
        <button
          onClick={() => setActiveTab('pending')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
            activeTab === 'pending'
              ? 'bg-primary text-white shadow-md'
              : 'text-on-surface-variant hover:bg-surface-container-high'
          }`}
        >
          <span className="material-symbols-outlined text-lg">pending_actions</span>
          الطلبات المعلقة
          <span className={`px-2 py-0.5 rounded-full text-xs ${activeTab === 'pending' ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'}`}>
            {requests.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('instant')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
            activeTab === 'instant'
              ? 'bg-gradient-to-br from-secondary to-[#876a20] text-white shadow-md'
              : 'text-on-surface-variant hover:bg-surface-container-high'
          }`}
        >
          <span className="material-symbols-outlined text-lg">bolt</span>
          حجز فوري / طارئ
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
            activeTab === 'history'
              ? 'bg-primary text-white shadow-md'
              : 'text-on-surface-variant hover:bg-surface-container-high'
          }`}
        >
          <span className="material-symbols-outlined text-lg">history</span>
          سجل الحجوزات ({allMultiBookings.length})
        </button>
      </div>

      {/* Main Content Container */}
      <div className="bg-surface-container-lowest rounded-3xl p-6 md:p-8 shadow-sm border border-surface-container-high flex flex-col min-h-[480px] relative overflow-hidden">
        <div className="absolute top-0 right-0 w-full h-1 bg-gradient-to-l from-primary via-secondary to-primary"></div>

        {/* TAB 1: PENDING REQUESTS */}
        {activeTab === 'pending' && (
          <>
            <div className="flex justify-between items-center mb-8">
              <div>
                <h2 className="text-2xl font-headline font-bold text-primary flex items-center gap-3">
                  الطلبات المعلقة للاعتماد النهائي
                  <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-bold">{requests.length}</span>
                </h2>
                <p className="text-sm text-on-surface-variant mt-1">حجوزات القاعات متعددة الأغراض المحوّلة من إدارة النظام</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {requests.map((req) => {
                const roomInfo = rooms[req.roomId];
                return (
                  <div key={req.id} className="bg-surface-container-lowest rounded-2xl p-6 border-2 border-surface-container-high hover:border-secondary/40 transition-all shadow-sm hover:shadow-xl group relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-2 h-full bg-secondary opacity-0 group-hover:opacity-100 transition-opacity"></div>

                    <div className="flex justify-between items-start mb-6">
                      <div className="space-y-1">
                        <div className="font-black text-primary text-2xl font-headline">
                          {roomInfo?.roomNumber || req.roomId}
                        </div>
                        {roomInfo && (
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-on-surface-variant">
                            <span className="bg-surface-container-highest px-2 py-1 rounded">مبنى {roomInfo.building}</span>
                            <span className="bg-surface-container-highest px-2 py-1 rounded">الدور {roomInfo.floor}</span>
                            <span className="bg-secondary/20 text-secondary px-2 py-1 rounded">سعة {roomInfo.capacity} فرداً</span>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        {(req.priority === 'urgent' || req.isUrgent === true) && (
                          <span className="bg-red-100 text-red-600 border border-red-200 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shadow-sm">
                            <span className="material-symbols-outlined text-[12px]">local_fire_department</span>
                            عاجل جداً
                          </span>
                        )}
                        <span className="bg-primary/5 text-primary border border-primary/20 px-3 py-1 rounded-full text-[10px] font-black">بانتظار الاعتماد النهائي</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-6">
                      <div className="bg-surface-container-low p-3 rounded-xl flex items-center gap-3">
                        <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center shadow-sm text-primary">
                          <span className="material-symbols-outlined">event</span>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold opacity-50">التاريخ</div>
                          <div className="text-sm font-black">{req.date}</div>
                        </div>
                      </div>
                      <div className="bg-surface-container-low p-3 rounded-xl flex items-center gap-3">
                        <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center shadow-sm text-secondary">
                          <span className="material-symbols-outlined">schedule</span>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold opacity-50">الوقت</div>
                          <div className="text-sm font-black ltr" dir="ltr">{formatTime(req.timeFrom)} - {formatTime(req.timeTo)}</div>
                        </div>
                      </div>
                      <div className="col-span-2 bg-surface-container-low p-3 rounded-xl flex items-center gap-3">
                        <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center shadow-sm text-green-600">
                          <span className="material-symbols-outlined">account_circle</span>
                        </div>
                        <div className="flex-1">
                          <div className="text-[10px] font-bold opacity-50">مقدم الطلب</div>
                          <div className="text-sm font-black">{req.responsibleName} <span className="text-xs font-medium opacity-60">({req.userName})</span></div>
                        </div>
                      </div>
                    </div>

                    <div className="mb-6 space-y-3">
                      <div className="border-r-4 border-primary/20 pr-4 py-2 bg-primary/5 rounded-l-xl">
                        <div className="text-[10px] font-black text-primary mb-1">الغرض من الاستخدام:</div>
                        <p className="text-sm leading-relaxed text-on-surface font-medium italic">"{req.purpose}"</p>
                      </div>
                      {(req.isHolidayEvent || req.isOfficialOccasion) && (
                        <div className="flex flex-wrap gap-2">
                          {req.isHolidayEvent && (
                            <div className="bg-secondary/10 text-secondary border border-secondary/20 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[16px]">celebration</span>
                              عطلة / نهاية الأسبوع
                            </div>
                          )}
                          {req.isOfficialOccasion && (
                            <div className="bg-[#b58b4b]/10 text-[#8b6a37] border border-[#b58b4b]/20 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[16px]">stars</span>
                              مناسبة رسمية ذات أولوية
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions: Approve + Edit + Reject */}
                    <div className="flex flex-wrap gap-3">
                      <button
                        onClick={() => handleApprove(req.id)}
                        className="flex-1 bg-primary text-white rounded-2xl py-3 text-sm font-black hover:bg-primary-container hover:scale-[1.02] transition-all shadow-md flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-lg">verified</span>
                        اعتماد
                      </button>
                      <button
                        onClick={() => handleEdit(req)}
                        className="bg-surface-container-highest text-on-surface rounded-2xl px-4 py-3 text-sm font-black hover:bg-secondary/10 hover:text-secondary transition-all flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-lg">edit_note</span>
                        تعديل
                      </button>
                      <button
                        onClick={() => { setRejectTarget(req); setRejectReason(''); }}
                        className="bg-error-container/40 text-error rounded-2xl px-4 py-3 text-sm font-black hover:bg-error hover:text-white transition-all flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-lg">cancel</span>
                        رفض
                      </button>
                    </div>
                  </div>
                );
              })}

              {!loading && requests.length === 0 && (
                <div className="col-span-full py-24 text-center flex flex-col items-center gap-4">
                  <div className="w-20 h-20 bg-surface-container-high rounded-full flex items-center justify-center">
                    <span className="material-symbols-outlined text-4xl text-on-surface-variant/40">assignment_turned_in</span>
                  </div>
                  <div>
                    <p className="text-2xl font-headline font-bold text-on-surface-variant">جميع المهمات مكتملة!</p>
                    <p className="text-on-surface-variant/60 mt-1">لا توجد طلبات قاعات متعددة الأغراض بانتظارك حالياً.</p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: INSTANT / EMERGENCY BOOKING */}
        {activeTab === 'instant' && (
          <div className="max-w-2xl mx-auto w-full animate-in fade-in">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-surface-container-high">
              <div className="w-12 h-12 rounded-2xl bg-secondary/15 text-secondary flex items-center justify-center">
                <span className="material-symbols-outlined text-2xl">bolt</span>
              </div>
              <div>
                <h2 className="text-2xl font-headline font-bold text-primary">حجز فوري مباشر لمدير الفرع</h2>
                <p className="text-sm text-on-surface-variant">يتم اعتماد الحجز فوراً دون انتظار موافقات إضافية</p>
              </div>
            </div>

            <form onSubmit={handleInstantSubmit} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-primary">القاعة متعددة الأغراض</label>
                  <select
                    value={instantForm.roomId}
                    onChange={(e) => setInstantForm({ ...instantForm, roomId: e.target.value })}
                    className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-on-surface focus:ring-2 focus:ring-primary"
                    required
                  >
                    <option value="">اختر القاعة...</option>
                    {roomsList.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.roomNumber} — مبنى {r.building} (سعة {r.capacity})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-primary">التاريخ</label>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={instantForm.date}
                    onChange={(e) => setInstantForm({ ...instantForm, date: e.target.value })}
                    className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-on-surface focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-primary">من الساعة</label>
                  <select
                    value={instantForm.timeFrom}
                    onChange={(e) => setInstantForm({ ...instantForm, timeFrom: e.target.value })}
                    className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-on-surface focus:ring-2 focus:ring-primary"
                    required
                  >
                    {hourOptions.slice(0, -1).map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-primary">إلى الساعة</label>
                  <select
                    value={instantForm.timeTo}
                    onChange={(e) => setInstantForm({ ...instantForm, timeTo: e.target.value })}
                    className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-on-surface focus:ring-2 focus:ring-primary"
                    required
                  >
                    {hourOptions.slice(1).map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-bold text-primary">اسم المسؤول عن الفعالية</label>
                <input
                  type="text"
                  value={instantForm.responsibleName}
                  onChange={(e) => setInstantForm({ ...instantForm, responsibleName: e.target.value })}
                  placeholder="مثال: مكتب مدير الفرع / د. فلان..."
                  className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 text-on-surface focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-bold text-primary">الغرض من الحجز</label>
                <textarea
                  rows={3}
                  value={instantForm.purpose}
                  onChange={(e) => setInstantForm({ ...instantForm, purpose: e.target.value })}
                  placeholder="اكتب تفاصيل الاجتماع أو الفعالية الطارئة..."
                  className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 text-on-surface focus:ring-2 focus:ring-primary resize-none"
                  required
                />
              </div>

              <label className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={instantForm.isUrgent}
                  onChange={(e) => setInstantForm({ ...instantForm, isUrgent: e.target.checked })}
                  className="w-5 h-5 text-red-600 rounded focus:ring-red-500"
                />
                <div>
                  <div className="font-bold text-red-700 text-sm">تصنيف كحجز طارئ / عاجل (VIP)</div>
                  <div className="text-xs text-red-600/80">يظهر بعلامة طارئ في التقارير وسجل النشاط</div>
                </div>
              </label>

              <button
                type="submit"
                disabled={isSubmittingInstant}
                className="w-full py-4 rounded-2xl bg-gradient-to-br from-secondary to-[#876a20] text-white font-headline font-bold text-lg shadow-lg hover:scale-[1.01] transition-transform flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span className="material-symbols-outlined">bolt</span>
                {isSubmittingInstant ? 'جاري تنفيذ الحجز...' : 'تأكيد واعتماد الحجز الفوري'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: HISTORY VIEW */}
        {activeTab === 'history' && (
          <div className="animate-in fade-in">
            <div className="flex flex-col md:flex-row gap-3 mb-6">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute right-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="ابحث بالقاعة، الغرض، أو اسم المسؤول..."
                  className="w-full bg-surface-container-high border-none rounded-xl py-3 pr-11 pl-4 text-sm focus:ring-2 focus:ring-primary"
                />
              </div>
              <select
                value={historyStatus}
                onChange={(e) => setHistoryStatus(e.target.value)}
                className="bg-surface-container-high border-none rounded-xl px-4 py-3 text-sm font-bold text-primary focus:ring-2 focus:ring-primary"
              >
                <option value="all">جميع الحالات</option>
                <option value="approved">معتمد</option>
                <option value="awaiting_manager_final">بانتظار الاعتماد</option>
                <option value="rejected">مرفوض</option>
                <option value="pending">قيد مراجعة الأدمن</option>
              </select>
              <input
                type="date"
                value={historyDate}
                onChange={(e) => setHistoryDate(e.target.value)}
                className="bg-surface-container-high border-none rounded-xl px-4 py-3 text-sm font-bold text-primary focus:ring-2 focus:ring-primary"
              />
              {(historyDate || historyStatus !== 'all' || historySearch) && (
                <button
                  onClick={() => { setHistoryDate(''); setHistoryStatus('all'); setHistorySearch(''); }}
                  className="px-4 py-3 rounded-xl bg-surface-container-highest text-xs font-bold hover:bg-error/10 hover:text-error transition-colors"
                >
                  إعادة ضبط
                </button>
              )}
            </div>

            <div className="space-y-3">
              {historyItems.map((item) => (
                <div key={item.id} className="p-4 rounded-2xl border border-surface-container-high hover:bg-surface-container/30 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined">meeting_room</span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-black text-primary text-lg">{rooms[item.roomId]?.roomNumber || item.roomId}</span>
                        {getStatusBadge(item.status)}
                        {(item.priority === 'urgent' || item.isUrgent) && (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">عاجل</span>
                        )}
                        {item.isInstantBooking && (
                          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-[#7a5a18] text-[10px] font-bold">حجز فوري</span>
                        )}
                      </div>
                      <p className="text-sm text-on-surface font-medium">{item.purpose}</p>
                      <div className="flex flex-wrap gap-4 text-xs text-on-surface-variant mt-1.5">
                        <span>📅 {item.date}</span>
                        <span>⏰ {formatTime(item.timeFrom)} - {formatTime(item.timeTo)}</span>
                        <span>👤 {item.responsibleName || item.userName || '—'}</span>
                      </div>
                      {item.status === 'rejected' && item.rejectReason && (
                        <p className="text-xs text-error font-bold mt-1.5">سبب الرفض: {item.rejectReason}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {historyItems.length === 0 && (
                <div className="py-16 text-center text-on-surface-variant opacity-60 font-bold">
                  لا توجد سجلات مطابقة لمعايير البحث.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 rtl" dir="rtl">
          <div className="bg-surface-container-lowest rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 border border-surface-container-high">
            <div className="bg-error text-white p-5 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined">cancel</span>
                <h3 className="text-xl font-headline font-bold">رفض طلب الحجز</h3>
              </div>
              <button onClick={() => setRejectTarget(null)} className="p-1.5 hover:bg-white/20 rounded-full">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSubmitReject} className="p-6 space-y-4">
              <p className="text-sm text-on-surface-variant">
                سيتم رفض طلب حجز القاعة <span className="font-bold text-primary">{rejectTarget.roomId}</span> بتاريخ <span className="font-bold">{rejectTarget.date}</span> وإشعار مقدم الطلب والإدارة.
              </p>
              <div className="space-y-1.5">
                <label className="text-sm font-bold text-primary">سبب الرفض</label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="اكتب سبب الرفض بوضوح..."
                  className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 text-on-surface focus:ring-2 focus:ring-error resize-none"
                  required
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isRejecting}
                  className="flex-1 bg-error text-white rounded-xl py-3 font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {isRejecting ? 'جاري الرفض...' : 'تأكيد الرفض'}
                </button>
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-6 bg-surface-container-high rounded-xl py-3 font-bold"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EditBookingModal
        booking={selectedBooking}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onUpdate={() => {}}
      />
    </div>
  );
}
