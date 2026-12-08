import { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { api, subscribeResource } from '../services/api';
import { usePopup } from '../contexts/PopupContext';

const ACTION_META = {
  REQUEST_BOOKING: {
    label: 'طلب حجز قاعة',
    category: 'bookings',
    icon: 'bookmark_added',
    badgeBg: 'bg-blue-100 text-blue-800 border-blue-200',
    dotBg: 'bg-blue-500',
    iconBg: 'bg-blue-50 text-blue-600',
    borderAccent: 'border-r-blue-500',
    severity: 'normal',
  },
  INSTANT_BOOKING: {
    label: 'حجز فوري مباشر',
    category: 'bookings',
    icon: 'bolt',
    badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotBg: 'bg-emerald-500',
    iconBg: 'bg-emerald-50 text-emerald-600',
    borderAccent: 'border-r-emerald-500',
    severity: 'normal',
  },
  MANAGER_REJECT_BOOKING: {
    label: 'رفض طلب حجز',
    category: 'bookings',
    icon: 'cancel',
    badgeBg: 'bg-red-100 text-red-700 border-red-200',
    dotBg: 'bg-red-500',
    iconBg: 'bg-red-50 text-red-600',
    borderAccent: 'border-r-red-500',
    severity: 'critical',
  },
  ADD_ROOM: {
    label: 'إضافة قاعة جديدة',
    category: 'rooms',
    icon: 'add_business',
    badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotBg: 'bg-emerald-500',
    iconBg: 'bg-emerald-50 text-emerald-600',
    borderAccent: 'border-r-emerald-500',
    severity: 'normal',
  },
  EDIT_ROOM: {
    label: 'تعديل بيانات قاعة',
    category: 'rooms',
    icon: 'edit_square',
    badgeBg: 'bg-amber-100 text-amber-800 border-amber-200',
    dotBg: 'bg-amber-500',
    iconBg: 'bg-amber-50 text-amber-600',
    borderAccent: 'border-r-amber-500',
    severity: 'warning',
  },
  DELETE_ROOM: {
    label: 'إزالة قاعة',
    category: 'rooms',
    icon: 'delete_forever',
    badgeBg: 'bg-red-100 text-red-700 border-red-200',
    dotBg: 'bg-red-500',
    iconBg: 'bg-red-50 text-red-600',
    borderAccent: 'border-r-red-500',
    severity: 'critical',
  },
  DELEGATE_ADMIN: {
    label: 'منح تفويض أدمن مؤقت',
    category: 'permissions',
    icon: 'admin_panel_settings',
    badgeBg: 'bg-purple-100 text-purple-800 border-purple-200',
    dotBg: 'bg-purple-500',
    iconBg: 'bg-purple-50 text-purple-600',
    borderAccent: 'border-r-purple-500',
    severity: 'warning',
  },
  ASSIGN_SECRETARY: {
    label: 'تعيين سكرتير كلية',
    category: 'permissions',
    icon: 'manage_accounts',
    badgeBg: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    dotBg: 'bg-indigo-500',
    iconBg: 'bg-indigo-50 text-indigo-600',
    borderAccent: 'border-r-indigo-500',
    severity: 'normal',
  },
  EXCEL_SCHEDULE_IMPORT: {
    label: 'استيراد جدول محاضرات (Excel)',
    category: 'schedules',
    icon: 'calendar_month',
    badgeBg: 'bg-teal-100 text-teal-800 border-teal-200',
    dotBg: 'bg-teal-500',
    iconBg: 'bg-teal-50 text-teal-600',
    borderAccent: 'border-r-teal-500',
    severity: 'normal',
  },
  CLEAR_WEEKLY_LECTURES: {
    label: 'إلغاء جميع المحاضرات المجدولة',
    category: 'schedules',
    icon: 'delete_sweep',
    badgeBg: 'bg-red-100 text-red-700 border-red-200',
    dotBg: 'bg-red-500',
    iconBg: 'bg-red-50 text-red-600',
    borderAccent: 'border-r-red-500',
    severity: 'critical',
  },
  SYSTEM_INIT: {
    label: 'تهيئة النظام',
    category: 'system',
    icon: 'settings_suggest',
    badgeBg: 'bg-slate-100 text-slate-700 border-slate-200',
    dotBg: 'bg-slate-500',
    iconBg: 'bg-slate-100 text-slate-600',
    borderAccent: 'border-r-slate-400',
    severity: 'normal',
  },
  ADD_USER: {
    label: 'إضافة موظف جديد',
    category: 'permissions',
    icon: 'person_add',
    badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotBg: 'bg-emerald-500',
    iconBg: 'bg-emerald-50 text-emerald-600',
    borderAccent: 'border-r-emerald-500',
    severity: 'normal',
  },
  EDIT_USER: {
    label: 'تعديل بيانات موظف',
    category: 'permissions',
    icon: 'manage_accounts',
    badgeBg: 'bg-amber-100 text-amber-800 border-amber-200',
    dotBg: 'bg-amber-500',
    iconBg: 'bg-amber-50 text-amber-600',
    borderAccent: 'border-r-amber-500',
    severity: 'warning',
  },
  DELETE_USER: {
    label: 'حذف حساب موظف',
    category: 'permissions',
    icon: 'person_remove',
    badgeBg: 'bg-red-100 text-red-700 border-red-200',
    dotBg: 'bg-red-500',
    iconBg: 'bg-red-50 text-red-600',
    borderAccent: 'border-r-red-500',
    severity: 'critical',
  },
};

const DEFAULT_META = {
  label: 'إجراء إداري',
  category: 'system',
  icon: 'history_edu',
  badgeBg: 'bg-slate-100 text-slate-700 border-slate-200',
  dotBg: 'bg-slate-400',
  iconBg: 'bg-slate-100 text-slate-600',
  borderAccent: 'border-r-slate-400',
  severity: 'normal',
};

const ROLE_LABELS = {
  admin: { text: 'المسؤول العام', cls: 'bg-primary/10 text-primary' },
  temp_admin: { text: 'أدمن مؤقت', cls: 'bg-purple-100 text-purple-800' },
  branch_manager: { text: 'مدير الفرع', cls: 'bg-secondary/15 text-[#7a5a18]' },
  secretary: { text: 'سكرتير الكلية', cls: 'bg-blue-100 text-blue-800' },
  employee: { text: 'موظف', cls: 'bg-slate-100 text-slate-700' },
};

const CATEGORY_TABS = [
  { id: 'all', label: 'الكل', icon: 'apps' },
  { id: 'bookings', label: 'الحجوزات', icon: 'bookmark_added' },
  { id: 'rooms', label: 'القاعات', icon: 'meeting_room' },
  { id: 'permissions', label: 'الصلاحيات والتفويض', icon: 'admin_panel_settings' },
  { id: 'schedules', label: 'الجداول', icon: 'calendar_month' },
];

function getRelativeTimeAr(isoStr) {
  if (!isoStr) return 'الآن';
  const diffSec = Math.floor((Date.now() - new Date(isoStr).getTime()) / 1000);
  if (isNaN(diffSec) || diffSec < 60) return 'الآن';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `منذ ${hrs} ساعة`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'منذ يوم';
  if (days < 30) return `منذ ${days} أيام`;
  return new Date(isoStr).toLocaleDateString('ar-EG');
}

function getDayGroupLabel(isoStr) {
  if (!isoStr) return 'غير محدد';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return 'غير محدد';
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  const key = d.toISOString().split('T')[0];
  if (key === today.toISOString().split('T')[0]) return 'اليوم';
  if (key === yesterday.toISOString().split('T')[0]) return 'أمس';
  return d.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export default function BranchManagerLogs() {
  const { showAlert } = usePopup();
  const [auditLogs, setAuditLogs] = useState([]);
  const [selectedLogId, setSelectedLogId] = useState(null);
  const [userMap, setUserMap] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const usersList = await api.get('/users');
        const mapping = {};
        usersList.forEach((data) => {
          if (data.employeeId) {
            mapping[data.employeeId.toString().toLowerCase()] = data;
            mapping[`${data.employeeId}@aast.edu`.toLowerCase()] = data;
          }
          if (data.email) mapping[data.email.toLowerCase()] = data;
          mapping[data.id] = data;
        });
        setUserMap(mapping);
      } catch (error) {
        console.error('Error fetching users for logs:', error);
      }
    };
    fetchUsers();

    const auditUnsubscribe = subscribeResource(
      'audit_logs',
      () => api.get('/audit-logs'),
      (logs) => setAuditLogs(logs),
      10000
    );
    return () => auditUnsubscribe();
  }, []);

  // Normalize each log (handles both newer actionType/actionBy and legacy action/userId/userName)
  const enrichedLogs = useMemo(() => {
    return auditLogs.map((log) => {
      const actionKey = log.actionType || log.action || 'UNKNOWN';
      const meta = ACTION_META[actionKey] || DEFAULT_META;
      const actorLookup = (log.actionBy || log.userId || '').toString().toLowerCase();
      const userDetails =
        userMap[actorLookup] ||
        userMap[actorLookup.split('@')[0]] ||
        userMap[log.userId] ||
        null;

      const rawName = log.actionByName || log.userName || '';
      const isGeneric = !rawName || rawName === 'Admin' || rawName === 'مستخدم';
      const displayName = userDetails?.displayName || (!isGeneric ? rawName : 'مدير النظام');
      const actorIdentifier = log.actionBy || userDetails?.email || userDetails?.employeeId || 'النظام';
      const dateIso = log.timestamp ? new Date(log.timestamp).toISOString().split('T')[0] : '';

      return {
        ...log,
        actionKey,
        meta,
        userDetails,
        displayName,
        actorIdentifier,
        dateIso,
      };
    });
  }, [auditLogs, userMap]);

  // Quick KPIs
  const kpis = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    return {
      total: enrichedLogs.length,
      today: enrichedLogs.filter((l) => l.dateIso === todayIso).length,
      critical: enrichedLogs.filter((l) => l.meta.severity === 'critical').length,
      permissions: enrichedLogs.filter((l) => l.meta.category === 'permissions').length,
    };
  }, [enrichedLogs]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    return enrichedLogs.filter((log) => {
      if (categoryFilter !== 'all' && log.meta.category !== categoryFilter) return false;
      if (dateFilter && log.dateIso !== dateFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${log.displayName} ${log.actorIdentifier} ${log.meta.label} ${log.details || ''} ${log.actionKey}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedLogs, categoryFilter, dateFilter, searchQuery]);

  // Group filtered logs by day for the Timeline
  const groupedByDay = useMemo(() => {
    const groups = [];
    const map = new Map();
    filteredLogs.forEach((log) => {
      const label = getDayGroupLabel(log.timestamp);
      if (!map.has(label)) {
        const grp = { label, items: [] };
        map.set(label, grp);
        groups.push(grp);
      }
      map.get(label).items.push(log);
    });
    return groups;
  }, [filteredLogs]);

  const handleExportExcel = () => {
    if (filteredLogs.length === 0) {
      showAlert('لا توجد سجلات لتصديرها', 'warning');
      return;
    }
    const rows = filteredLogs.map((l) => ({
      'التاريخ': l.timestamp ? new Date(l.timestamp).toLocaleDateString('ar-EG') : '',
      'الوقت': l.timestamp ? new Date(l.timestamp).toLocaleTimeString('ar-EG') : '',
      'الإجراء': l.meta.label,
      'المستخدم': l.displayName,
      'المعرف': l.actorIdentifier,
      'الدور': ROLE_LABELS[l.userDetails?.role]?.text || '—',
      'التفاصيل': l.details || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 15 }, { wch: 12 }, { wch: 26 }, { wch: 22 }, { wch: 24 }, { wch: 16 }, { wch: 50 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'AuditLogs');
    XLSX.writeFile(wb, `Audit_Logs_${new Date().toISOString().split('T')[0]}.xlsx`);
    showAlert('تم تصدير سجل النشاط إلى ملف Excel بنجاح', 'success');
  };

  const handleCopyId = (e, id) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(id);
    showAlert('تم نسخ معرّف العملية', 'info');
  };

  return (
    <div className="rtl animate-in fade-in duration-500 pb-16" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-primary-container text-white flex items-center justify-center shadow-md">
            <span className="material-symbols-outlined text-2xl">history_edu</span>
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-headline font-black text-primary tracking-tight">
              سجل النشاط والصلاحيات
            </h1>
            <p className="text-on-surface-variant mt-1 text-base">
              متابعة فورية ودقيقة لجميع القرارات الإدارية وتعديلات القاعات والتفويضات
            </p>
          </div>
        </div>

        <button
          onClick={handleExportExcel}
          disabled={filteredLogs.length === 0}
          className="px-5 py-2.5 rounded-xl bg-white border-2 border-emerald-600/30 text-emerald-700 font-bold hover:bg-emerald-50 transition-all flex items-center gap-2 shadow-sm disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-xl">download</span>
          تصدير السجل (Excel)
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-primary shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">إجمالي السجلات</div>
            <div className="text-3xl font-headline font-black text-primary mt-1">{kpis.total}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <span className="material-symbols-outlined">receipt_long</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-emerald-500 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">عمليات اليوم</div>
            <div className="text-3xl font-headline font-black text-emerald-600 mt-1">{kpis.today}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <span className="material-symbols-outlined">today</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-red-500 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">حذف / رفض حساس</div>
            <div className="text-3xl font-headline font-black text-red-600 mt-1">{kpis.critical}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <span className="material-symbols-outlined">gpp_maybe</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high border-b-4 border-b-purple-500 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-on-surface-variant">تفويضات وصلاحيات</div>
            <div className="text-3xl font-headline font-black text-purple-700 mt-1">{kpis.permissions}</div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <span className="material-symbols-outlined">admin_panel_settings</span>
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-surface-container-lowest rounded-3xl p-5 shadow-sm border border-surface-container-high mb-8 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
            <input
              type="text"
              placeholder="ابحث بالاسم، البريد، نوع الإجراء، أو التفاصيل..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-surface-container-high border-none rounded-xl py-3 pr-12 pl-4 text-sm text-on-surface focus:ring-2 focus:ring-primary outline-none"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="bg-surface-container-high border-none rounded-xl px-4 py-3 text-sm font-bold text-primary focus:ring-2 focus:ring-primary"
          />
          {(searchQuery || dateFilter || categoryFilter !== 'all') && (
            <button
              onClick={() => { setSearchQuery(''); setDateFilter(''); setCategoryFilter('all'); }}
              className="px-4 py-3 rounded-xl bg-surface-container-highest text-xs font-bold hover:bg-error/10 hover:text-error transition-colors shrink-0"
            >
              إعادة ضبط
            </button>
          )}
        </div>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap gap-2">
          {CATEGORY_TABS.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-primary text-white shadow-sm'
                    : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-base">{tab.icon}</span>
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Vertical Timeline */}
      <div className="bg-surface-container-lowest rounded-3xl p-6 md:p-8 shadow-sm border border-surface-container-high min-h-[420px]">
        {groupedByDay.length > 0 ? (
          <div className="space-y-8">
            {groupedByDay.map((group) => (
              <div key={group.label}>
                {/* Day Header */}
                <div className="flex items-center gap-3 mb-5">
                  <span className="px-4 py-1.5 rounded-full bg-primary/10 text-primary font-headline font-black text-sm">
                    {group.label}
                  </span>
                  <div className="flex-1 h-px bg-surface-container-high"></div>
                  <span className="text-xs font-bold text-on-surface-variant">{group.items.length} عملية</span>
                </div>

                {/* Timeline Items */}
                <div className="relative pr-6 space-y-4 before:content-[''] before:absolute before:right-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface-container-high">
                  {group.items.map((log) => {
                    const isOpen = selectedLogId === log.id;
                    const roleInfo = ROLE_LABELS[log.userDetails?.role];

                    return (
                      <div key={log.id} className="relative">
                        {/* Timeline Dot */}
                        <span
                          className={`absolute -right-[22px] top-6 w-3.5 h-3.5 rounded-full ring-4 ring-white ${log.meta.dotBg}`}
                        ></span>

                        {/* Log Card */}
                        <div
                          onClick={() => setSelectedLogId(isOpen ? null : log.id)}
                          className={`bg-white rounded-2xl p-5 border border-surface-container-high border-r-4 ${log.meta.borderAccent} shadow-sm hover:shadow-md transition-all cursor-pointer group`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3.5">
                              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${log.meta.iconBg}`}>
                                <span className="material-symbols-outlined text-[22px]">{log.meta.icon}</span>
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${log.meta.badgeBg}`}>
                                    {log.meta.label}
                                  </span>
                                  <span className="font-bold text-primary text-sm">{log.displayName}</span>
                                  {roleInfo && (
                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${roleInfo.cls}`}>
                                      {roleInfo.text}
                                    </span>
                                  )}
                                </div>
                                {!isOpen && (
                                  <p className="text-on-surface-variant text-sm mt-1.5 line-clamp-1">
                                    {log.details || 'لا توجد تفاصيل إضافية.'}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <div className="text-left">
                                <div className="text-xs font-black text-primary">
                                  {getRelativeTimeAr(log.timestamp)}
                                </div>
                                <div className="text-[11px] font-medium text-on-surface-variant mt-0.5">
                                  {log.timestamp ? new Date(log.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : ''}
                                </div>
                              </div>
                              <div className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                                <span
                                  className="material-symbols-outlined text-lg transition-transform duration-200"
                                  style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                                >
                                  keyboard_arrow_down
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Expandable Details */}
                          {isOpen && (
                            <div className="mt-4 pt-4 border-t border-surface-container-high space-y-4 animate-in fade-in slide-in-from-top-2">
                              <div className="bg-surface-container-low/70 p-4 rounded-xl text-sm text-on-surface font-medium leading-relaxed">
                                <div className="text-[11px] font-black text-on-surface-variant mb-1">تفاصيل العملية:</div>
                                {log.details || 'لا توجد تفاصيل إضافية لهذا الإجراء.'}
                              </div>

                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                                <div className="bg-surface-container-low/50 p-3 rounded-xl">
                                  <span className="text-on-surface-variant block mb-0.5">منفّذ الإجراء</span>
                                  <span className="font-black text-primary">{log.displayName}</span>
                                </div>
                                <div className="bg-surface-container-low/50 p-3 rounded-xl">
                                  <span className="text-on-surface-variant block mb-0.5">المعرّف / البريد</span>
                                  <span className="font-bold text-on-surface break-all">{log.actorIdentifier}</span>
                                </div>
                                <div className="bg-surface-container-low/50 p-3 rounded-xl">
                                  <span className="text-on-surface-variant block mb-0.5">التوقيت الكامل</span>
                                  <span className="font-bold text-on-surface">
                                    {log.timestamp ? new Date(log.timestamp).toLocaleString('ar-EG') : '—'}
                                  </span>
                                </div>
                                <div className="bg-surface-container-low/50 p-3 rounded-xl flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className="text-on-surface-variant block mb-0.5">معرّف السجل</span>
                                    <span className="font-mono text-[11px] text-on-surface truncate block">{log.id}</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => handleCopyId(e, log.id)}
                                    title="نسخ المعرّف"
                                    className="p-1.5 rounded-lg hover:bg-primary/10 text-primary shrink-0"
                                  >
                                    <span className="material-symbols-outlined text-base">content_copy</span>
                                  </button>
                                </div>
                              </div>

                              {log.targetUserId && (
                                <div className="text-xs bg-purple-50 text-purple-800 px-4 py-2.5 rounded-xl font-bold inline-flex items-center gap-2">
                                  <span className="material-symbols-outlined text-base">person_pin</span>
                                  المستخدم المستهدف: {log.targetUserId}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-24 flex flex-col items-center gap-3 opacity-60">
            <span className="material-symbols-outlined text-6xl text-primary/40">history</span>
            <p className="text-xl font-headline font-bold text-primary">لا توجد سجلات مطابقة</p>
            <p className="text-sm text-on-surface-variant">جرب تغيير الفلاتر أو كلمة البحث.</p>
          </div>
        )}
      </div>
    </div>
  );
}
