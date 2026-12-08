import { useState, useEffect, useMemo } from 'react';
import { api, emitDataChange, subscribeResource } from '../../SharedModule/Data/api';
import { useNavigate } from 'react-router-dom';
import { usePopup } from '../../SharedModule/UI/PopupContext';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';

const COLORS = ['#1e3a5f', '#b58b4b', '#e2c58a', '#5a7698', '#94a3b8', '#cbd5e1'];
const STATUS_COLORS = {
  approved: '#22c55e',
  pending: '#eab308',
  awaiting_manager_final: '#f59e0b',
  rejected: '#ef4444',
  cancelled: '#64748b'
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [roomsList, setRoomsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRamadanMode, setIsRamadanMode] = useState(false);
  const [isSettingsLoading, setIsSettingsLoading] = useState(true);
  const { showAlert } = usePopup();

  useEffect(() => {
    const unsubBookings = subscribeResource(
      'bookings',
      () => api.get('/bookings'),
      (data) => {
        setBookings(data);
        setLoading(false);
      },
      10000
    );
    const unsubRooms = subscribeResource(
      'rooms',
      () => api.get('/rooms'),
      (data) => setRoomsList(data),
      15000
    );
    const unsubSettings = subscribeResource(
      'settings:system',
      () => api.get('/settings/system'),
      (data) => {
        if (data) setIsRamadanMode(!!data.isRamadanMode);
        setIsSettingsLoading(false);
      },
      15000
    );
    return () => { unsubBookings(); unsubRooms(); unsubSettings(); };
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

  const handlePrintMorningReport = () => {
    window.print();
  };

  const todayDateStr = new Date().toISOString().split('T')[0];

  const morningReportEvents = useMemo(() => bookings.filter(b =>
    b.date === todayDateStr &&
    (b.status === 'approved' || b.status === 'approved_by_branch') &&
    (!b.is16WeekFixed || b.roomType === 'multi')
  ).sort((a, b) => (a.timeFrom || '').localeCompare(b.timeFrom || '')), [bookings, todayDateStr]);

  const pendingCount = useMemo(
    () => bookings.filter(b => b.status === 'pending' || b.status === 'awaiting_manager_final').length,
    [bookings]
  );
  const acceptedCount = useMemo(
    () => bookings.filter(b => b.status === 'approved' || b.status === 'approved_by_branch').length,
    [bookings]
  );

  // --- Analytics Data Processing ---
  const statusData = useMemo(() => {
    const counts = bookings.reduce((acc, b) => {
      acc[b.status] = (acc[b.status] || 0) + 1;
      return acc;
    }, {});
    return [
      { name: 'مقبول', value: counts.approved || 0, color: STATUS_COLORS.approved },
      { name: 'معلق للأدمن', value: counts.pending || 0, color: STATUS_COLORS.pending },
      { name: 'انتظار المدير', value: counts.awaiting_manager_final || 0, color: STATUS_COLORS.awaiting_manager_final },
      { name: 'مرفوض', value: counts.rejected || 0, color: STATUS_COLORS.rejected },
    ].filter(item => item.value > 0);
  }, [bookings]);

  const topRoomsData = useMemo(() => {
    const counts = bookings.reduce((acc, b) => {
      if (b.roomId) acc[b.roomId] = (acc[b.roomId] || 0) + 1;
      return acc;
    }, {});
    return Object.entries(counts)
      .map(([roomId, count]) => ({ roomId, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [bookings]);

  const peakHoursData = useMemo(() => {
    const hours = {};
    bookings.forEach(b => {
      if (b.timeFrom && b.status !== 'rejected' && b.status !== 'cancelled') {
        const hour = parseInt(b.timeFrom.split(':')[0], 10);
        if (!isNaN(hour)) {
          const ampm = hour >= 12 ? 'PM' : 'AM';
          const displayHour = hour > 12 ? hour - 12 : (hour === 0 ? 12 : hour);
          const label = `${displayHour} ${ampm}`;
          hours[label] = (hours[label] || 0) + 1;
        }
      }
    });
    const hourOrder = ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM', '6 PM', '7 PM', '8 PM'];
    return hourOrder.map(h => ({ hour: h, bookings: hours[h] || 0 }));
  }, [bookings]);

  const leadTimeData = useMemo(() => {
    let emergency = 0;
    let normal = 0;
    bookings.forEach(b => {
      if (b.createdAt && b.date) {
        const createdDate = new Date(b.createdAt);
        const eventDate = new Date(b.date);
        const diffDays = Math.ceil(Math.abs(eventDate - createdDate) / (1000 * 60 * 60 * 24));
        if (diffDays <= 2) emergency++;
        else normal++;
      }
    });
    return [
      { name: 'طلب مبكر (طبيعي)', value: normal },
      { name: 'طلب طارئ (< 48 ساعة)', value: emergency }
    ];
  }, [bookings]);

  const categoryData = useMemo(() => {
    let multi = 0;
    let lecture = 0;
    bookings.forEach(b => {
      if (b.hallCategory === 'multi' || b.roomType === 'multi') multi++;
      else lecture++;
    });
    return [
      { name: 'متعددة الأغراض', value: multi },
      { name: 'قاعات محاضرات', value: lecture }
    ];
  }, [bookings]);

  const busiestDaysData = useMemo(() => {
    const daysCount = { 'الأحد': 0, 'الإثنين': 0, 'الثلاثاء': 0, 'الأربعاء': 0, 'الخميس': 0, 'الجمعة': 0, 'السبت': 0 };
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    bookings.forEach(b => {
      if (b.date && b.status !== 'rejected' && b.status !== 'cancelled') {
        const dayName = days[new Date(b.date).getDay()];
        if (dayName) daysCount[dayName]++;
      }
    });
    return ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'].map(name => ({
      name,
      count: daysCount[name]
    }));
  }, [bookings]);

  const buildingData = useMemo(() => {
    const counts = {};
    bookings.forEach(b => {
      const room = roomsList.find(r => r.id === b.roomId);
      if (room && room.building) {
        counts[room.building] = (counts[room.building] || 0) + 1;
      }
    });
    return Object.entries(counts)
      .map(([name, value]) => ({ name: `مبنى ${name}`, value }))
      .sort((a, b) => b.value - a.value);
  }, [bookings, roomsList]);

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white p-3 border border-gray-100 shadow-xl rounded-xl rtl">
          <p className="font-bold text-[#001e40]">{label || payload[0].name}</p>
          <p className="text-[#5a7698]">{`العدد: ${payload[0].value}`}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <>
      <div className="print-hidden w-full h-full pb-20">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 rtl pt-8 px-4" dir="rtl">
          <div>
            <h1 className="text-4xl font-headline font-bold text-[#001e40] tracking-tight">لوحة تحكم المسؤول والإحصائيات</h1>
            <p className="text-[#5a7698] mt-2 text-lg">تحليل شامل لاستخدام القاعات، الطلبات المعلقة، والتقرير الصباحي</p>
          </div>
          <div className="flex flex-wrap gap-3 mt-4 md:mt-0 justify-end">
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
            <button
              onClick={() => navigate('/admin/requests')}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-400 to-orange-600 text-white font-bold shadow-lg hover:shadow-xl transition-all hover:-translate-y-1 flex items-center gap-2 relative"
            >
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
              إدارة الطلبات المعلقة
              {pendingCount > 0 && (
                <span className="absolute -top-2 -right-2 bg-red-500 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs animate-bounce shadow-md">
                  {pendingCount}
                </span>
              )}
            </button>
            <button
              onClick={handlePrintMorningReport}
              className="px-5 py-2.5 rounded-xl bg-[#001e40] text-white font-bold shadow-lg hover:shadow-xl transition-all hover:-translate-y-1 flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">summarize</span>
              التقرير الصباحي
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-32 text-primary">
            <span className="material-symbols-outlined animate-spin text-6xl">sync</span>
          </div>
        ) : (
          <>
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 px-4 mb-8 rtl" dir="rtl">
              <div className="bg-white rounded-[2rem] p-6 shadow-sm border border-gray-100 relative overflow-hidden group hover:shadow-md transition-shadow">
                <div className="absolute -left-6 -bottom-6 w-24 h-24 bg-blue-50 rounded-full opacity-50 group-hover:scale-110 transition-transform"></div>
                <div className="flex justify-between items-start relative z-10">
                  <div>
                    <p className="text-[#5a7698] font-bold text-sm mb-1">إجمالي الحجوزات</p>
                    <h3 className="text-4xl font-black text-[#001e40]">{bookings.length}</h3>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                    <span className="material-symbols-outlined">analytics</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-[2rem] p-6 shadow-sm border border-gray-100 relative overflow-hidden group hover:shadow-md transition-shadow">
                <div className="absolute -left-6 -bottom-6 w-24 h-24 bg-green-50 rounded-full opacity-50 group-hover:scale-110 transition-transform"></div>
                <div className="flex justify-between items-start relative z-10">
                  <div>
                    <p className="text-[#5a7698] font-bold text-sm mb-1">الطلبات المقبولة</p>
                    <h3 className="text-4xl font-black text-[#001e40]">{acceptedCount}</h3>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-green-600">
                    <span className="material-symbols-outlined">check_circle</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-[2rem] p-6 shadow-sm border border-gray-100 relative overflow-hidden group hover:shadow-md transition-shadow">
                <div className="absolute -left-6 -bottom-6 w-24 h-24 bg-amber-50 rounded-full opacity-50 group-hover:scale-110 transition-transform"></div>
                <div className="flex justify-between items-start relative z-10">
                  <div>
                    <p className="text-[#5a7698] font-bold text-sm mb-1">طلبات قيد الانتظار</p>
                    <h3 className="text-4xl font-black text-[#001e40]">{pendingCount}</h3>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
                    <span className="material-symbols-outlined">pending_actions</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-[2rem] p-6 shadow-sm border border-gray-100 relative overflow-hidden group hover:shadow-md transition-shadow">
                <div className="absolute -left-6 -bottom-6 w-24 h-24 bg-purple-50 rounded-full opacity-50 group-hover:scale-110 transition-transform"></div>
                <div className="flex justify-between items-start relative z-10">
                  <div>
                    <p className="text-[#5a7698] font-bold text-sm mb-1">القاعة الأكثر طلباً</p>
                    <h3 className="text-2xl font-black text-[#001e40] mt-2">{topRoomsData[0]?.roomId || 'لا يوجد'}</h3>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
                    <span className="material-symbols-outlined">meeting_room</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 px-4 rtl" dir="rtl">
              {/* Peak Hours */}
              <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100">
                <h2 className="text-xl font-headline font-black text-[#001e40] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#b58b4b]">schedule</span>
                  ساعات الذروة
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={peakHoursData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorBookings" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#1e3a5f" stopOpacity={0.8} />
                          <stop offset="95%" stopColor="#1e3a5f" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="hour" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <RechartsTooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="bookings" stroke="#1e3a5f" strokeWidth={3} fillOpacity={1} fill="url(#colorBookings)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Status Breakdown */}
              <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100">
                <h2 className="text-xl font-headline font-black text-[#001e40] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#b58b4b]">donut_large</span>
                  توزيع حالة الطلبات
                </h2>
                <div className="h-72 w-full flex items-center justify-center relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                      >
                        {statusData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip content={<CustomTooltip />} />
                      <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 'bold', paddingTop: '20px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[calc(50%+18px)] text-center pointer-events-none">
                    <span className="block text-3xl font-black text-[#001e40]">{bookings.length}</span>
                    <span className="block text-[10px] text-[#5a7698] uppercase">طلب</span>
                  </div>
                </div>
              </div>

              {/* Busiest Days */}
              <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100 lg:col-span-2">
                <h2 className="text-xl font-headline font-black text-[#001e40] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#b58b4b]">calendar_month</span>
                  الأيام الأكثر ازدحاماً (مدار الأسبوع)
                </h2>
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={busiestDaysData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#5a7698', fontSize: 14, fontWeight: 'bold' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
                      <Bar dataKey="count" fill="#1e3a5f" radius={[8, 8, 0, 0]} barSize={50} label={{ position: 'top', fill: '#001e40', fontWeight: 'bold' }}>
                        {busiestDaysData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={index === 4 || index === 5 ? '#e2c58a' : '#1e3a5f'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Most Requested Rooms */}
              <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100">
                <h2 className="text-xl font-headline font-black text-[#001e40] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#b58b4b]">domain</span>
                  القاعات الأكثر طلباً
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topRoomsData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis type="number" hide />
                      <YAxis dataKey="roomId" type="category" axisLine={false} tickLine={false} tick={{ fill: '#5a7698', fontSize: 12, fontWeight: 'bold' }} width={80} />
                      <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
                      <Bar dataKey="count" fill="#b58b4b" radius={[0, 4, 4, 0]} barSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Bookings by Building */}
              <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100">
                <h2 className="text-xl font-headline font-black text-[#001e40] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#b58b4b]">apartment</span>
                  الضغط على المباني
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={buildingData} margin={{ top: 10, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#5a7698', fontSize: 14, fontWeight: 'bold' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
                      <Bar dataKey="value" fill="#5a7698" radius={[8, 8, 0, 0]} barSize={60} label={{ position: 'top', fill: '#001e40', fontWeight: 'bold' }}>
                        {buildingData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Late vs Normal Requests */}
              <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100">
                <h2 className="text-xl font-headline font-black text-[#001e40] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#b58b4b]">timer</span>
                  الطلبات الطارئة مقابل الطبيعية
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={leadTimeData} cx="50%" cy="50%" outerRadius={100} dataKey="value" stroke="#fff" strokeWidth={2}>
                        <Cell fill="#1e3a5f" />
                        <Cell fill="#ef4444" />
                      </Pie>
                      <RechartsTooltip content={<CustomTooltip />} />
                      <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category breakdown */}
              <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100">
                <h2 className="text-xl font-headline font-black text-[#001e40] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#b58b4b]">category</span>
                  نوع القاعات المطلوبة
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#5a7698', fontSize: 12, fontWeight: 'bold' }} />
                      <YAxis hide />
                      <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
                      <Bar dataKey="value" fill="#e2c58a" radius={[8, 8, 0, 0]} barSize={60} label={{ position: 'top', fill: '#001e40', fontWeight: 'bold' }}>
                        <Cell fill="#b58b4b" />
                        <Cell fill="#1e3a5f" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* PRINT ONLY: DAILY MORNING REPORT */}
      <div className="hidden print-block w-full min-h-screen bg-white p-12 rtl" dir="rtl">
        <div className="flex justify-between items-center border-b-4 border-[#001e40] pb-6 mb-8">
          <div className="text-right">
            <h1 className="text-4xl font-headline font-black text-[#001e40]">التقرير الصباحي اليومي</h1>
            <h2 className="text-xl font-bold text-gray-500 tracking-wide">Daily Morning Report</h2>
          </div>
          <div className="text-left bg-gray-50 p-4 rounded-xl border border-gray-200">
            <p className="text-gray-500 font-bold mb-1">تاريخ اليوم:</p>
            <div className="text-2xl font-black text-[#001e40]">{todayDateStr}</div>
          </div>
        </div>

        <div className="mb-8 bg-[#fdfdfd] p-6 border-l-8 border-[#b58b4b] rounded shadow-sm">
          <h3 className="font-black text-xl mb-3 text-[#001e40] flex items-center gap-2">
            <span className="material-symbols-outlined text-[#b58b4b]">library_books</span>
            محتوى التقرير الشامل:
          </h3>
          <p className="font-bold text-gray-700 leading-relaxed max-w-3xl mb-4">
            يحتوي هذا التقرير على قائمة بكافة الأحداث خارج الجدول الثابت لهذا اليوم لتوجيه المختصين لتجهيزها، وتشمل:
          </p>
          <ul className="list-disc pr-8 text-gray-600 font-medium space-y-2">
            <li>التعديلات أو المحاضرات الاستثنائية / المتغيرة.</li>
            <li>حجوزات القاعات متعددة الأغراض والمؤتمرات المعتمدة.</li>
          </ul>
        </div>

        <table className="w-full border-collapse rounded-lg overflow-hidden shadow-sm border border-gray-300 text-right mt-10">
          <thead>
            <tr className="bg-[#001e40] text-white">
              <th className="py-4 px-6 text-sm font-bold border-b border-[#001e40] w-1/5 whitespace-nowrap">اسم القاعة</th>
              <th className="py-4 px-6 text-sm font-bold border-b border-[#001e40] w-1/5">نوع الحدث</th>
              <th className="py-4 px-6 text-sm font-bold border-b border-[#001e40] w-1/5">الأستاذ / المستخدم</th>
              <th className="py-4 px-6 text-sm font-bold border-b border-[#001e40] w-[15%] text-center">وقت الاستخدام</th>
              <th className="py-4 px-6 text-sm font-bold border-b border-[#001e40]">التجهيزات المطلوبة</th>
            </tr>
          </thead>
          <tbody className="bg-white">
            {morningReportEvents.map((evt, index) => (
              <tr key={index} className="border-b border-gray-200 hover:bg-gray-50 transition-colors">
                <td className="py-5 px-6 font-black text-lg text-[#001e40] border-l border-gray-100">{evt.roomId}</td>
                <td className="py-5 px-6 border-l border-gray-100">
                  <span className={`inline-block px-3 py-1 rounded-lg text-xs font-bold ${evt.roomType === 'multi' ? 'bg-[#b58b4b]/10 text-[#8b6a37]' : 'bg-blue-100 text-blue-800'}`}>
                    {evt.roomType === 'multi' ? 'قاعة متعددة الأغراض' : 'استثنائية / متغيرة'}
                  </span>
                </td>
                <td className="py-5 px-6 font-bold text-gray-800 border-l border-gray-100">{evt.responsibleName}</td>
                <td className="py-5 px-6 text-center font-black text-gray-700 bg-gray-50/50 ltr border-l border-gray-100" dir="ltr">{evt.timeFrom}</td>
                <td className="py-5 px-6 text-sm leading-relaxed text-gray-700 font-semibold space-y-1">
                  {evt.reqLaptop && <div className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-gray-400">laptop_mac</span> حاسب آلي</div>}
                  {evt.reqVideoConf && <div className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-gray-400">video_camera_front</span> فيديو كونفرنس</div>}
                  {evt.reqMic && <div className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-gray-400">mic</span> ميكروفونات (عدد: {evt.reqMicQty || 1})</div>}
                  {evt.reqProjector && <div className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-gray-400">videocam</span> بروجيكتور</div>}
                  {evt.reqCatering && <div className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-gray-400">restaurant</span> ضيافة</div>}
                  {!evt.reqLaptop && !evt.reqVideoConf && !evt.reqMic && !evt.reqProjector && !evt.reqCatering && <span className="text-gray-400 italic">بدون تجهيزات إضافية</span>}
                </td>
              </tr>
            ))}
            {morningReportEvents.length === 0 && (
              <tr>
                <td colSpan="5" className="py-16 text-center text-gray-400 font-bold bg-gray-50">
                  <span className="material-symbols-outlined text-4xl block mb-2 opacity-50">event_available</span>
                  لا توجد حجوزات استثنائية ضمن نطاق التقرير لهذا اليوم.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="mt-24 grid grid-cols-2 gap-20 px-16 text-sm font-bold text-[#001e40]">
          <div className="text-center bg-gray-50 p-6 rounded-2xl border border-gray-200">
            <p className="text-lg">توقيع مدير الشؤون الأكاديمية</p>
            <div className="border-b-2 border-dashed border-[#001e40] mt-16 mx-auto w-3/4"></div>
          </div>
          <div className="text-center bg-gray-50 p-6 rounded-2xl border border-gray-200">
            <p className="text-lg">توقيع الإدارة الهندسيـة</p>
            <div className="border-b-2 border-dashed border-[#001e40] mt-16 mx-auto w-3/4"></div>
          </div>
        </div>

        <div className="mt-12 text-center text-gray-400 text-xs font-bold w-full uppercase tracking-widest">
          -- نظام إدارة القاعات الأكاديمية | التقرير مطبوع إلكترونيا في {new Date().toLocaleTimeString()} --
        </div>
      </div>
    </>
  );
}
