import { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { api } from '../services/api';
import { formatTime } from '../utils/timeUtils';
import { usePopup } from '../contexts/PopupContext';

const COLLEGE_DEPTS = {
  'كلية حاسبات ومعلومات': ['هندسة البرمجيات', 'علوم حاسب'],
  'كلية الهندسة والتكنولوجيا': [
    'هندسة الإلكترونيات والاتصالات',
    'الهندسة المعمارية والتصميم البيئي',
    'هندسة التشييد والبناء',
    'الهندسة الميكانيكية (قوى - ميكاترونيات)',
  ],
  'كلية الإدارة والتكنولوجيا': [
    'إدارة الأعمال',
    'نظم معلومات الأعمال',
    'إدارة الإعلام',
    'التسويق والتمويل',
  ],
  'كلية النقل الدولي واللوجستيات': [
    'إدارة اللوجستيات وسلاسل الإمداد',
    'إدارة النقل',
  ],
  'كلية الآثار والتراث الحضاري': [
    'إدارة التراث والمتاحف',
    'الآثار المصرية',
    'الإرشاد السياحي',
  ],
};

const DAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const JS_DAY_TO_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const PERIOD_BLOCKS = [
  { id: 1, label: 'الفترة 1-2', slots: [1, 2], defaultTime: '08:30 - 10:10' },
  { id: 2, label: 'الفترة 3-4', slots: [3, 4], defaultTime: '10:30 - 12:10' },
  { id: 3, label: 'الفترة 5-6', slots: [5, 6], defaultTime: '12:30 - 14:10' },
  { id: 4, label: 'الفترة 7-8', slots: [7, 8], defaultTime: '14:30 - 16:10' },
  { id: 5, label: 'الفترة 9-10', slots: [9, 10], defaultTime: '16:30 - 18:10' },
  { id: 6, label: 'الفترة 11-12', slots: [11, 12], defaultTime: '18:30 - 20:10' },
];

const GROUPS = Array.from({ length: 14 }, (_, i) => String.fromCharCode(65 + i)); // A - N
const SEMESTERS = ['1', '2', '3', '4', '5', '6', '7', '8'];

function normalizeCollege(str) {
  return String(str || '').replace(/^كلية\s+/i, '').trim();
}

function getDayFromDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d.getTime())) return null;
  return JS_DAY_TO_AR[d.getDay()];
}

export default function GroupSchedule() {
  const { showAlert } = usePopup();
  const [college, setCollege] = useState('كلية حاسبات ومعلومات');
  const [department, setDepartment] = useState('هندسة البرمجيات');
  const [period, setPeriod] = useState('6');
  const [group, setGroup] = useState('F');

  const [allBookings, setAllBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasSearched, setHasSearched] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const pdfTemplateRef = useRef(null);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const data = await api.get('/bookings');
        setAllBookings(data);
      } catch (err) {
        console.error('Error loading schedule:', err);
        showAlert('تعذر تحميل بيانات الجدول', 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, [showAlert]);

  const handleCollegeChange = (newCollege) => {
    setCollege(newCollege);
    const depts = COLLEGE_DEPTS[newCollege] || [];
    setDepartment(depts[0] || '');
  };

  const buildSessionsForGroup = (targetGroup) => {
    const normTargetCollege = normalizeCollege(college);
    const filtered = allBookings.filter((b) => {
      if (b.status === 'rejected' || b.status === 'cancelled') return false;
      const matchCollege = !b.college || normalizeCollege(b.college) === normTargetCollege;
      const matchDept = !b.department || b.department.trim() === department.trim();
      const matchPeriod = String(b.period || '') === String(period);
      const matchGroup = String(b.group || '').toUpperCase() === String(targetGroup).toUpperCase();
      return matchCollege && matchDept && matchPeriod && matchGroup && (b.courseName || b.purpose);
    });

    const map = new Map();
    filtered.forEach((b) => {
      const dayAr = getDayFromDate(b.date);
      if (!dayAr) return;
      const key = `${dayAr}|${b.startSlot || b.timeFrom}|${b.endSlot || b.timeTo}|${b.courseCode || b.courseName}|${b.roomId}`;
      if (!map.has(key)) {
        map.set(key, { ...b, dayAr });
      }
    });
    return Array.from(map.values());
  };

  // Deduplicate recurring weekly instances into unique weekly schedule sessions
  const matchedSessions = useMemo(
    () => buildSessionsForGroup(group),
    [allBookings, college, department, period, group]
  );

  const getCellSessions = (dayAr, block) => {
    return matchedSessions.filter((s) => {
      if (s.dayAr !== dayAr) return false;
      if (s.startSlot && s.endSlot) {
        return s.startSlot <= block.slots[1] && s.endSlot >= block.slots[0];
      }
      // Fallback by timeFrom if startSlot not present
      const [bFrom] = block.defaultTime.split(' - ');
      return s.timeFrom === bFrom;
    });
  };

  const handleExportPdf = async () => {
    if (matchedSessions.length === 0) {
      showAlert('لا توجد محاضرات لتصديرها في هذا الجروب.', 'warning');
      return;
    }
    if (!pdfTemplateRef.current) return;

    setIsExportingPdf(true);
    try {
      const canvas = await html2canvas(pdfTemplateRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;

      const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
      const drawW = canvas.width * ratio;
      const drawH = canvas.height * ratio;
      const offsetX = (pageW - drawW) / 2;
      const offsetY = (pageH - drawH) / 2;

      pdf.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH);
      pdf.save(`Schedule_${department}_P${period}_Group_${group}.pdf`);
      showAlert('تم تحميل ملف PDF بنجاح!', 'success');
    } catch (err) {
      console.error('PDF export error:', err);
      showAlert('حدث خطأ أثناء إنشاء ملف PDF', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const sessionsToSheet = (sessions) => {
    const rows = sessions.map((s) => ({
      'اليوم': s.dayAr,
      'من': formatTime(s.timeFrom),
      'إلى': formatTime(s.timeTo),
      'المادة': s.courseName || s.purpose,
      'كود المادة': s.courseCode || '',
      'النوع': s.lectureType === 'section' ? 'سكشن' : 'محاضرة',
      'القاعة': s.roomId,
      'المحاضر': s.lecturerName && !['lecture', 'section'].includes(s.lecturerName.trim().toLowerCase()) ? s.lecturerName : (s.responsibleName && !['lecture', 'section'].includes(s.responsibleName.trim().toLowerCase()) ? s.responsibleName : ''),
      'كل أسبوعين': s.isBiWeekly || s.biWeekly ? 'نعم' : 'لا',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 38 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 24 }, { wch: 12 }];
    return ws;
  };

  const handleExportExcel = () => {
    if (matchedSessions.length === 0) {
      showAlert('لا توجد محاضرات لتصديرها.', 'warning');
      return;
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sessionsToSheet(matchedSessions), `Group_${group}`);
    XLSX.writeFile(wb, `Schedule_${department}_P${period}_Group_${group}.xlsx`);
    showAlert('تم تصدير جدول الجروب إلى ملف Excel بنجاح', 'success');
  };

  const handleExportAllGroupsExcel = () => {
    const wb = XLSX.utils.book_new();
    let exportedCount = 0;

    GROUPS.forEach((g) => {
      const sessions = buildSessionsForGroup(g);
      if (sessions.length > 0) {
        XLSX.utils.book_append_sheet(wb, sessionsToSheet(sessions), `Group_${g}`);
        exportedCount++;
      }
    });

    if (exportedCount === 0) {
      showAlert('لا توجد محاضرات مجدولة لأي جروب في هذه الفترة.', 'warning');
      return;
    }

    XLSX.writeFile(wb, `Schedule_${department}_P${period}_All_Groups.xlsx`);
    showAlert(`تم تصدير ${exportedCount} شيت (شيت لكل جروب) في ملف Excel واحد بنجاح!`, 'success');
  };

  return (
    <div className="rtl animate-in fade-in duration-500 pb-16" dir="rtl">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 mb-8 print-hidden">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-primary-container text-white flex items-center justify-center shadow-md">
            <span className="material-symbols-outlined text-2xl">view_week</span>
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-headline font-black text-primary">
              جدول المجموعات الدراسية
            </h1>
            <p className="text-on-surface-variant text-base mt-1">
              استعراض وتصدير الجدول الأسبوعي حسب الكلية والقسم والفترة والجروب
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleExportExcel}
            disabled={matchedSessions.length === 0}
            className="px-4 py-2.5 rounded-xl bg-white border-2 border-emerald-600/30 text-emerald-700 font-bold hover:bg-emerald-50 transition-all flex items-center gap-2 shadow-sm disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-xl">table_view</span>
            تصدير Excel (الجروب)
          </button>
          <button
            onClick={handleExportAllGroupsExcel}
            disabled={loading || allBookings.length === 0}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-sm disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-xl">library_books</span>
            تصدير كل الجروبات (Excel)
          </button>
          <button
            onClick={handleExportPdf}
            disabled={matchedSessions.length === 0 || isExportingPdf}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-br from-primary to-primary-container text-white font-bold shadow-md hover:scale-[1.02] transition-transform flex items-center gap-2 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-xl">{isExportingPdf ? 'hourglass_top' : 'picture_as_pdf'}</span>
            {isExportingPdf ? 'جاري إنشاء PDF...' : 'تصدير PDF'}
          </button>
        </div>
      </div>

      {/* Filter Card */}
      <div className="bg-surface-container-lowest rounded-3xl p-6 border border-surface-container-high shadow-sm mb-8 print-hidden">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant">الكلية</label>
            <select
              value={college}
              onChange={(e) => handleCollegeChange(e.target.value)}
              className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-primary focus:ring-2 focus:ring-primary"
            >
              {Object.keys(COLLEGE_DEPTS).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant">القسم</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-primary focus:ring-2 focus:ring-primary"
            >
              {(COLLEGE_DEPTS[college] || []).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant">الفترة الدراسية (الترم)</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-primary focus:ring-2 focus:ring-primary"
            >
              {SEMESTERS.map((p) => (
                <option key={p} value={p}>الفترة {p}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant">الجروب</label>
            <select
              value={group}
              onChange={(e) => { setGroup(e.target.value); setHasSearched(true); }}
              className="w-full bg-surface-container-high border-none rounded-xl px-4 py-3 font-bold text-primary focus:ring-2 focus:ring-primary"
            >
              {GROUPS.map((g) => (
                <option key={g} value={g}>جروب {g}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Printable Section */}
      <div className="print-block w-full">
        {/* Printable Header */}
        <div className="hidden print:block text-center mb-3 border-b-2 border-primary pb-2">
          <h2 className="text-lg font-black text-primary">الأكاديمية العربية للعلوم والتكنولوجيا والنقل البحري</h2>
          <p className="text-xs font-bold mt-0.5">
            جدول {college} — قسم {department} — الفترة {period} — جروب {group}
          </p>
        </div>

        {/* Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4 print:mb-2">
        <div className="flex items-center gap-3">
          <span className="px-4 py-1.5 rounded-full bg-primary/10 text-primary font-bold text-sm">
            {college} • {department}
          </span>
          <span className="px-4 py-1.5 rounded-full bg-secondary/15 text-[#7a5a18] font-bold text-sm">
            الفترة {period} — جروب {group}
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs font-bold">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#1e3a5f] inline-block"></span>
            محاضرة (Lecture)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#b58b4b] inline-block"></span>
            سكشن / معمل (Section)
          </span>
          <span className="text-on-surface-variant">الإجمالي: {matchedSessions.length} حصة أسبوعياً</span>
        </div>
      </div>

      {/* Timetable Grid */}
      <div className="bg-surface-container-lowest rounded-3xl border border-surface-container-high shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-24 text-center text-on-surface-variant font-bold">جاري تحميل الجدول...</div>
        ) : matchedSessions.length === 0 && hasSearched ? (
          <div className="py-24 text-center flex flex-col items-center gap-3 opacity-60">
            <span className="material-symbols-outlined text-6xl text-primary">event_busy</span>
            <p className="text-xl font-bold text-primary">لا توجد محاضرات مجدولة لهذا الجروب حالياً</p>
            <p className="text-sm text-on-surface-variant">جرب اختيار كلية/قسم/جروب آخر أو استورد جدول Excel من صفحة جدولة المحاضرات.</p>
          </div>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-right min-w-[900px] print:min-w-0 print:table-fixed">
              <thead>
                <tr className="bg-gradient-to-l from-primary to-primary-container text-white">
                  <th className="p-4 print:p-1.5 font-headline font-bold w-28 print:w-16 text-center border-l border-white/10 print:text-xs">اليوم</th>
                  {PERIOD_BLOCKS.map((block) => (
                    <th key={block.id} className="p-3 print:p-1.5 text-center border-l border-white/10">
                      <div className="font-headline font-bold text-sm print:text-[11px]">{block.label}</div>
                      <div className="text-[11px] print:text-[9px] opacity-80 font-normal mt-0.5">{block.defaultTime}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS_AR.map((dayAr) => (
                  <tr key={dayAr} className="border-t border-surface-container-high hover:bg-surface-container/20 print:break-inside-avoid">
                    <td className="p-4 print:p-1.5 font-headline font-black text-primary bg-surface-container/40 text-center border-l border-surface-container-high print:text-xs">
                      {dayAr}
                    </td>
                    {PERIOD_BLOCKS.map((block) => {
                      const items = getCellSessions(dayAr, block);
                      return (
                        <td key={block.id} className="p-2 print:p-1 align-top border-l border-surface-container-high min-w-[140px] print:min-w-0">
                          <div className="space-y-2 print:space-y-1">
                            {items.map((item) => {
                              const isSection = item.lectureType === 'section';
                              return (
                                <div
                                  key={item.id}
                                  className={`p-2.5 print:p-1.5 rounded-xl print:rounded-lg border-r-4 text-right shadow-sm print:shadow-none transition-transform hover:scale-[1.02] ${
                                    isSection
                                      ? 'bg-[#fbf0dd] border-[#b58b4b] text-[#4a3615]'
                                      : 'bg-[#eef2f6] border-[#1e3a5f] text-[#1e3a5f]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 mb-1 print:mb-0.5">
                                    <span className="text-[10px] print:text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white/80 whitespace-nowrap">
                                      {item.courseCode || (isSection ? 'سكشن' : 'محاضرة')}
                                    </span>
                                    <span className="text-[10px] print:text-[8px] font-black px-1.5 py-0.5 rounded bg-primary text-white whitespace-nowrap">
                                      قاعة {item.roomId}
                                    </span>
                                  </div>
                                  <div className="font-bold text-xs print:text-[9px] leading-snug line-clamp-2 print:line-clamp-none">
                                    {item.courseName || item.purpose}
                                  </div>
                                  <div className="text-[10px] print:text-[8px] opacity-80 mt-1 print:mt-0.5 flex items-center justify-between gap-1">
                                    <span className="truncate">{item.lecturerName || item.responsibleName || ''}</span>
                                    {(item.isBiWeekly || item.biWeekly) && (
                                      <span className="shrink-0 bg-amber-200 text-amber-900 px-1 rounded font-bold whitespace-nowrap">
                                        كل أسبوعين
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </div>
      {/* Off-screen Dedicated Landscape PDF Template */}
      <div
        ref={pdfTemplateRef}
        dir="rtl"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          width: '1400px',
          backgroundColor: '#ffffff',
          padding: '28px 32px',
          fontFamily: "'IBM Plex Sans Arabic', 'Tajawal', sans-serif",
          color: '#0f172a',
          overflow: 'hidden',
        }}
      >
        {/* Background Watermark Logo */}
        <img
          src="/logo_aast.jpg"
          alt=""
          style={{
            position: 'absolute',
            top: '54%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '440px',
            height: '440px',
            objectFit: 'cover',
            borderRadius: '9999px',
            opacity: 0.07,
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />

        <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '3px solid #001e40', paddingBottom: '14px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <img
              src="/logo_aast.jpg"
              alt="AAST Logo"
              style={{ width: '56px', height: '56px', borderRadius: '9999px', objectFit: 'cover', border: '2px solid #001e40' }}
            />
            <div>
              <div style={{ fontSize: '24px', fontWeight: 900, color: '#001e40', fontFamily: "'Tajawal', sans-serif" }}>
                الأكاديمية العربية للعلوم والتكنولوجيا والنقل البحري
              </div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#475569', marginTop: '4px' }}>
                {college} — قسم {department}
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'left', backgroundColor: 'rgba(248, 250, 252, 0.92)', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '10px 18px' }}>
            <div style={{ fontSize: '16px', fontWeight: 900, color: '#001e40' }}>
              الفترة {period} — جروب {group}
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', marginTop: '2px' }}>
              إجمالي الحصص الأسبوعية: {matchedSessions.length}
            </div>
          </div>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', direction: 'rtl' }}>
          <thead>
            <tr style={{ backgroundColor: '#001e40', color: '#ffffff' }}>
              <th style={{ width: '90px', padding: '12px 8px', textAlign: 'center', fontSize: '14px', fontWeight: 800, border: '1px solid #1e3a5f' }}>
                اليوم
              </th>
              {PERIOD_BLOCKS.map((block) => (
                <th key={block.id} style={{ padding: '10px 6px', textAlign: 'center', border: '1px solid #1e3a5f' }}>
                  <div style={{ fontSize: '13px', fontWeight: 800 }}>{block.label}</div>
                  <div style={{ fontSize: '11px', opacity: 0.85, marginTop: '2px', fontWeight: 500 }}>{block.defaultTime}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS_AR.map((dayAr, idx) => (
              <tr key={dayAr} style={{ backgroundColor: idx % 2 === 0 ? 'rgba(255, 255, 255, 0.82)' : 'rgba(248, 250, 252, 0.82)' }}>
                <td style={{ padding: '12px 8px', textAlign: 'center', fontWeight: 900, fontSize: '14px', color: '#001e40', backgroundColor: 'rgba(241, 245, 249, 0.88)', border: '1px solid #cbd5e1' }}>
                  {dayAr}
                </td>
                {PERIOD_BLOCKS.map((block) => {
                  const items = getCellSessions(dayAr, block);
                  return (
                    <td key={block.id} style={{ padding: '6px', verticalAlign: 'top', border: '1px solid #cbd5e1' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {items.map((item) => {
                          const isSection = item.lectureType === 'section';
                          return (
                            <div
                              key={item.id}
                              style={{
                                padding: '8px 10px',
                                borderRadius: '8px',
                                borderRight: `4px solid ${isSection ? '#b58b4b' : '#1e3a5f'}`,
                                backgroundColor: isSection ? '#fbf0dd' : '#eef2f6',
                                color: isSection ? '#4a3615' : '#1e3a5f',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                                <span style={{ display: 'inline-block', fontSize: '10px', fontWeight: 800, lineHeight: 1.2, backgroundColor: '#ffffff', padding: '1px 8px 6px 8px', borderRadius: '5px' }}>
                                  {item.courseCode || (isSection ? 'سكشن' : 'محاضرة')}
                                </span>
                                <span style={{ display: 'inline-block', fontSize: '10px', fontWeight: 800, lineHeight: 1.2, backgroundColor: '#001e40', color: '#ffffff', padding: '1px 8px 6px 8px', borderRadius: '5px', whiteSpace: 'nowrap' }}>
                                  قاعة {item.roomId}
                                </span>
                              </div>
                              <div style={{ fontSize: '12px', fontWeight: 800, lineHeight: 1.4, marginBottom: '6px' }}>
                                {item.courseName || item.purpose}
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', fontWeight: 700, opacity: 0.85 }}>
                                <span>
                                  {isSection ? 'سكشن' : 'محاضرة'}
                                  {item.lecturerName && !['lecture', 'section'].includes(item.lecturerName.trim().toLowerCase()) ? ` • ${item.lecturerName}` : ''}
                                </span>
                                {(item.isBiWeekly || item.biWeekly) && (
                                  <span style={{ display: 'inline-block', lineHeight: 1.2, backgroundColor: '#fde68a', color: '#78350f', padding: '1px 7px 5px 7px', borderRadius: '5px', fontWeight: 800 }}>
                                    كل أسبوعين
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
