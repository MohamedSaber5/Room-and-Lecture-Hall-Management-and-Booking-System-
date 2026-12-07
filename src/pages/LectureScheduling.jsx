import { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { api, emitDataChange, subscribeResource } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { usePopup } from '../contexts/PopupContext';
import { formatTime } from '../utils/timeUtils';

const NORMAL_SLOT_TIMES = [
  ['08:30', '09:20'], ['09:20', '10:10'],
  ['10:30', '11:20'], ['11:20', '12:10'],
  ['12:30', '13:20'], ['13:20', '14:10'],
  ['14:30', '15:20'], ['15:20', '16:10'],
  ['16:30', '17:20'], ['17:20', '18:10'],
  ['18:30', '19:20'], ['19:20', '20:10'],
  ['20:30', '21:20'], ['21:20', '22:10'],
  ['22:30', '23:20'], ['23:20', '00:10'],
];

const RAMADAN_SLOT_TIMES = [
  ['09:30', '09:57'], ['09:58', '10:25'],
  ['10:30', '10:57'], ['10:58', '11:25'],
  ['11:30', '11:57'], ['11:58', '12:25'],
  ['12:30', '12:57'], ['12:58', '13:25'],
  ['13:30', '13:57'], ['13:58', '14:25'],
  ['14:30', '15:00'], ['15:00', '15:30'],
];

const DAY_NAME_TO_JS = {
  'الأحد': 0, 'الاحد': 0, 'sunday': 0,
  'الإثنين': 1, 'الاثنين': 1, 'monday': 1,
  'الثلاثاء': 2, 'tuesday': 2,
  'الأربعاء': 3, 'الاربعاء': 3, 'wednesday': 3,
  'الخميس': 4, 'thursday': 4,
  'الجمعة': 5, 'friday': 5,
  'السبت': 6, 'saturday': 6,
};

function parseSlotRange(slotStr, isRamadan) {
  const cleaned = String(slotStr || '1-2').trim();
  const parts = cleaned.split(/[-–—:]/).map((n) => parseInt(n.trim(), 10)).filter((n) => !isNaN(n));
  const table = isRamadan ? RAMADAN_SLOT_TIMES : NORMAL_SLOT_TIMES;
  const maxSlot = table.length;
  const startSlot = Math.max(1, Math.min(parts[0] || 1, maxSlot));
  const endSlot = Math.max(startSlot, Math.min(parts[1] || startSlot, maxSlot));
  return {
    startSlot,
    endSlot,
    timeFrom: table[startSlot - 1][0],
    timeTo: table[endSlot - 1][1],
  };
}

function parseExcelDate(val) {
  if (!val) return new Date().toISOString().split('T')[0];
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const str = String(val).trim();
  const dt = new Date(str);
  if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
  return new Date().toISOString().split('T')[0];
}

function generateWeeklyDates(startDateStr, dayName, isBiWeekly, totalWeeks = 16) {
  const base = new Date(startDateStr + 'T00:00:00');
  const targetDay = DAY_NAME_TO_JS[String(dayName || '').trim().toLowerCase()];
  if (targetDay !== undefined) {
    const diff = (targetDay - base.getDay() + 7) % 7;
    base.setDate(base.getDate() + diff);
  }
  const step = isBiWeekly ? 2 : 1;
  const dates = [];
  for (let w = 0; w < totalWeeks; w += step) {
    const d = new Date(base.getTime() + w * 7 * 24 * 60 * 60 * 1000);
    dates.push(d.toISOString().split('T')[0]);
  }
  return dates;
}

function timesOverlap(aFrom, aTo, bFrom, bTo) {
  if (!aFrom || !aTo || !bFrom || !bTo) return false;
  return aFrom < bTo && aTo > bFrom;
}

export default function LectureScheduling() {
  const { currentUser } = useAuth();
  const { showAlert, showConfirm } = usePopup();
  const fileInputRef = useRef(null);

  const [rooms, setRooms] = useState([]);
  const [existingBookings, setExistingBookings] = useState([]);
  const [isRamadanMode, setIsRamadanMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [fileName, setFileName] = useState('');
  const [previewRows, setPreviewRows] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const unsubRooms = subscribeResource('rooms', () => api.get('/rooms'), setRooms, 15000);
    const unsubBookings = subscribeResource('bookings', () => api.get('/bookings'), setExistingBookings, 15000);
    const unsubSettings = subscribeResource(
      'settings:system',
      () => api.get('/settings/system'),
      (data) => { if (data) setIsRamadanMode(!!data.isRamadanMode); },
      15000
    );
    return () => { unsubRooms(); unsubBookings(); unsubSettings(); };
  }, []);

  const weeklyLectureCount = existingBookings.filter(
    (b) => b.source === 'weekly_lecture' || b.is16WeekFixed
  ).length;

  const handleDownloadTemplate = () => {
    const headers = [
      'الكلية', 'القسم', 'المادة', 'كود المادة', 'اسم المحاضر',
      'نوع المحاضرة', 'السعة', 'الفترة', 'الفترات اليومية', 'اليوم',
      'تاريخ البداية', 'الجروب', 'كل أسبوعين (0/1)',
    ];
    const sampleRows = [
      ['حاسبات ومعلومات', 'هندسة البرمجيات', 'Designing Human Centered Software', 'CSE3201', 'د. وليد محمد ربيع', 'lecture', 30, 6, '1-2', 'الأحد', '2027-01-10', 'F', 0],
      ['حاسبات ومعلومات', 'هندسة البرمجيات', 'Designing Human Centered Software', 'CSE3201', 'م. سارة أحمد', 'section', 25, 6, '3-4', 'الأحد', '2027-01-10', 'F', 0],
      ['حاسبات ومعلومات', 'هندسة البرمجيات', 'Software Component Design', 'CSE3202', 'د. شادي عبد القادر', 'lecture', 45, 6, '5-6', 'السبت', '2027-01-09', 'F', 1],
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
    ws['!cols'] = headers.map(() => ({ wch: 22 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Schedule');
    XLSX.writeFile(wb, 'schedule_template.xlsx');
    showAlert('تم تحميل قالب الإكسل الجاهز بنجاح', 'success');
  };

  // Best-Fit Room Selection Strategy
  const planRowsWithBestFit = (rawRows) => {
    const fixedRooms = rooms
      .filter((r) => r.type === 'fixed' && r.status !== 'unavailable')
      .sort((a, b) => Number(a.capacity) - Number(b.capacity));

    // Active bookings map by roomId + date
    const activeStatuses = new Set(['approved', 'approved_by_branch', 'pending', 'awaiting_manager_final']);
    const occupied = existingBookings
      .filter((b) => activeStatuses.has(b.status))
      .map((b) => ({ roomId: b.roomId, date: b.date, timeFrom: b.timeFrom, timeTo: b.timeTo }));

    return rawRows.map((row, idx) => {
      const college = String(row['الكلية'] || row.college || '').trim();
      const department = String(row['القسم'] || row.department || '').trim();
      const courseName = String(row['المادة'] || row.courseName || '').trim();
      const courseCode = String(row['كود المادة'] || row.courseCode || '').trim();
      const lecturerName = String(row['اسم المحاضر'] || row.lecturerName || '').trim();
      const lectureType = String(row['نوع المحاضرة'] || row.lectureType || 'lecture').trim().toLowerCase();
      const requiredCapacity = Number(row['السعة'] || row.capacity || 20);
      const period = String(row['الفترة'] || row.period || '6').trim();
      const dailySlotsRaw = String(row['الفترات اليومية'] || row.slots || '1-2').trim();
      const dayName = String(row['اليوم'] || row.day || 'السبت').trim();
      const startDate = parseExcelDate(row['تاريخ البداية'] || row.startDate);
      const group = String(row['الجروب'] || row.group || 'A').trim().toUpperCase();
      const biWeeklyVal = row['كل أسبوعين (0/1)'] ?? row.biWeekly ?? 0;
      const isBiWeekly = biWeeklyVal === 1 || biWeeklyVal === '1' || biWeeklyVal === true;

      const { startSlot, endSlot, timeFrom, timeTo } = parseSlotRange(dailySlotsRaw, isRamadanMode);
      const dates = generateWeeklyDates(startDate, dayName, isBiWeekly, 16);

      // Find smallest available fixed room fitting requiredCapacity across all generated dates
      let assignedRoom = null;
      for (const room of fixedRooms) {
        if (Number(room.capacity) < requiredCapacity) continue;
        const hasConflict = dates.some((date) =>
          occupied.some(
            (occ) =>
              occ.roomId === room.id &&
              occ.date === date &&
              timesOverlap(timeFrom, timeTo, occ.timeFrom, occ.timeTo)
          )
        );
        if (!hasConflict) {
          assignedRoom = room;
          break;
        }
      }

      if (assignedRoom) {
        dates.forEach((date) => {
          occupied.push({ roomId: assignedRoom.id, date, timeFrom, timeTo });
        });
      }

      return {
        rowIndex: idx + 1,
        college,
        department,
        courseName,
        courseCode,
        lecturerName,
        lectureType,
        requiredCapacity,
        period,
        dailySlotsRaw,
        startSlot,
        endSlot,
        timeFrom,
        timeTo,
        dayName,
        startDate,
        group,
        isBiWeekly,
        dates,
        assignedRoom,
        status: assignedRoom ? 'ready' : 'conflict',
      };
    });
  };

  const processFile = async (file) => {
    if (!file) return;
    if (!file.name.match(/\.(xlsx|xls)$/i)) {
      showAlert('يرجى اختيار ملف إكسل بصيغة .xlsx أو .xls', 'warning');
      return;
    }
    try {
      setFileName(file.name);
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

      if (!rows.length) {
        showAlert('الملف فارغ ولا يحتوي على صفوف بيانات.', 'warning');
        return;
      }

      const planned = planRowsWithBestFit(rows);
      setPreviewRows(planned);
      const readyCount = planned.filter((r) => r.status === 'ready').length;
      showAlert(`تم تحليل ${planned.length} صف: ${readyCount} جاهز للجدولة و ${planned.length - readyCount} تعارض`, readyCount > 0 ? 'info' : 'warning');
    } catch (err) {
      console.error('Excel parse error:', err);
      showAlert('تعذر قراءة ملف الإكسل، تأكد من مطابقة الأعمدة للقالب.', 'error');
    }
  };

  const handleCommitSchedule = async () => {
    const validRows = previewRows.filter((r) => r.status === 'ready' && r.assignedRoom);
    if (!validRows.length) {
      showAlert('لا توجد محاضرات صالحة للجدولة.', 'warning');
      return;
    }

    const totalBookings = validRows.reduce((sum, r) => sum + r.dates.length, 0);
    showConfirm(
      `سيتم إنشاء ${totalBookings} حجزاً لـ ${validRows.length} مادة دراسية بتوزيع Best-Fit التلقائي. هل تريد المتابعة؟`,
      async () => {
        setIsProcessing(true);
        setProgress(15);
        try {
          const batchId = crypto.randomUUID ? crypto.randomUUID() : `batch_${Date.now()}`;
          const payload = [];

          validRows.forEach((row) => {
            row.dates.forEach((date, weekIdx) => {
              payload.push({
                roomId: row.assignedRoom.id,
                roomType: 'fixed',
                hallCategory: 'lecture',
                source: 'weekly_lecture',
                batchId,
                college: row.college,
                department: row.department,
                courseName: row.courseName,
                courseCode: row.courseCode,
                lecturerName: row.lecturerName,
                responsibleName: row.lecturerName,
                lectureType: row.lectureType,
                requiredCapacity: row.requiredCapacity,
                period: row.period,
                group: row.group,
                startSlot: row.startSlot,
                endSlot: row.endSlot,
                timeFrom: row.timeFrom,
                timeTo: row.timeTo,
                date,
                isBiWeekly: row.isBiWeekly,
                biWeekly: row.isBiWeekly,
                is16WeekFixed: true,
                weekNumber: weekIdx + 1,
                purpose: `محاضرة دورية: ${row.courseName}`,
                userId: currentUser?.uid || 'admin',
                status: 'approved',
              });
            });
          });

          setProgress(55);
          await api.post('/bookings/batch', { bookings: payload });
          setProgress(85);

          await api.post('/audit-logs', {
            actionBy: currentUser?.email || 'admin@aast.edu',
            actionByName: currentUser?.displayName || 'المسؤول العام',
            actionType: 'EXCEL_SCHEDULE_IMPORT',
            details: `تم جدولة ${validRows.length} مادة (${payload.length} حجزاً) من ملف ${fileName} باستخدام Best-Fit`,
          });

          setProgress(100);
          emitDataChange('bookings');
          emitDataChange('audit_logs');
          setPreviewRows([]);
          setFileName('');
          showAlert(`تمت جدولة ${payload.length} محاضرة بنجاح في قاعدة البيانات!`, 'success');
        } catch (err) {
          console.error(err);
          showAlert('حدث خطأ أثناء حفظ الجدول في قاعدة البيانات.', 'error');
        } finally {
          setIsProcessing(false);
          setTimeout(() => setProgress(0), 600);
        }
      }
    );
  };

  const handleCancelAllLectures = () => {
    showConfirm(
      `تحذير: سيتم حذف جميع المحاضرات الأسبوعية المجدولة (${weeklyLectureCount} حجزاً) نهائياً. هل أنت متأكد؟`,
      async () => {
        setIsCancelling(true);
        try {
          const res = await api.delete('/bookings/weekly-lectures');
          await api.post('/audit-logs', {
            actionBy: currentUser?.email || 'admin@aast.edu',
            actionByName: currentUser?.displayName || 'المسؤول العام',
            actionType: 'CLEAR_WEEKLY_LECTURES',
            details: `تم إلغاء جميع المحاضرات الأسبوعية المجدولة (${res.deletedCount} حجزاً)`,
          });
          emitDataChange('bookings');
          emitDataChange('audit_logs');
          showAlert(`تم حذف ${res.deletedCount} محاضرة مجدولة بنجاح`, 'success');
        } catch (err) {
          console.error(err);
          showAlert('حدث خطأ أثناء إلغاء المحاضرات.', 'error');
        } finally {
          setIsCancelling(false);
        }
      }
    );
  };

  const readyRowsCount = previewRows.filter((r) => r.status === 'ready').length;
  const conflictRowsCount = previewRows.filter((r) => r.status === 'conflict').length;

  return (
    <div className="rtl animate-in fade-in duration-500 pb-16" dir="rtl">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-primary-container text-white flex items-center justify-center shadow-md">
              <span className="material-symbols-outlined text-2xl">calendar_month</span>
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-headline font-black text-primary">
                جدولة المحاضرات الأسبوعية (Excel)
              </h1>
              <p className="text-on-surface-variant text-base mt-1">
                استيراد جدول الكلية وتوزيع القاعات تلقائياً بخوارزمية <span className="font-bold text-primary">Best-Fit</span> طوال الفصل الدراسي
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isRamadanMode && (
            <span className="px-4 py-2 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">dark_mode</span>
              وضع رمضان نشط (مواعيد رمضان)
            </span>
          )}
          <button
            onClick={handleDownloadTemplate}
            className="px-5 py-2.5 rounded-xl bg-white border-2 border-primary/20 text-primary font-bold hover:bg-primary/5 transition-all flex items-center gap-2 shadow-sm"
          >
            <span className="material-symbols-outlined text-xl">download</span>
            تحميل قالب Excel
          </button>
          <button
            onClick={handleCancelAllLectures}
            disabled={isCancelling || weeklyLectureCount === 0}
            className="px-5 py-2.5 rounded-xl bg-error/10 text-error border border-error/20 font-bold hover:bg-error hover:text-white transition-all flex items-center gap-2 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-xl">delete_sweep</span>
            إلغاء كل المحاضرات ({weeklyLectureCount})
          </button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high flex items-center justify-between shadow-sm">
          <div>
            <p className="text-sm text-on-surface-variant font-bold">قاعات المحاضرات المتاحة</p>
            <p className="text-3xl font-headline font-black text-primary mt-1">
              {rooms.filter((r) => r.type === 'fixed' && r.status !== 'unavailable').length}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">meeting_room</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high flex items-center justify-between shadow-sm">
          <div>
            <p className="text-sm text-on-surface-variant font-bold">محاضرات أسبوعية مجدولة حالياً</p>
            <p className="text-3xl font-headline font-black text-secondary mt-1">{weeklyLectureCount}</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">event_repeat</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high flex items-center justify-between shadow-sm">
          <div>
            <p className="text-sm text-on-surface-variant font-bold">خوارزمية التوزيع</p>
            <p className="text-xl font-headline font-black text-emerald-700 mt-1">Best-Fit تلقائي</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">auto_awesome</span>
          </div>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) processFile(f);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-3xl border-2 border-dashed p-10 text-center cursor-pointer transition-all duration-300 mb-8 ${
          isDragging
            ? 'border-primary bg-primary/5 scale-[1.01]'
            : 'border-outline-variant/50 bg-surface-container-lowest hover:border-primary/60 hover:bg-surface-container/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) processFile(f);
            e.target.value = '';
          }}
        />
        <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-4xl">upload_file</span>
        </div>
        <h3 className="text-xl font-headline font-bold text-primary mb-2">
          {fileName ? `الملف المختار: ${fileName}` : 'اسحب ملف الإكسل هنا أو اضغط للاختيار'}
        </h3>
        <p className="text-on-surface-variant text-sm max-w-xl mx-auto">
          يدعم صيغة <code className="bg-surface-container-high px-2 py-0.5 rounded font-bold">.xlsx</code> — سيتم تحليل الصفوف واختيار أصغر قاعة مناسبة للسعة بدون أي تعارض قبل الحفظ.
        </p>
      </div>

      {/* Progress Bar */}
      {isProcessing && (
        <div className="mb-8 bg-surface-container-lowest rounded-2xl p-5 border border-primary/20 shadow-sm">
          <div className="flex justify-between text-sm font-bold text-primary mb-2">
            <span>جاري حفظ المحاضرات في قاعدة البيانات...</span>
            <span>{progress}%</span>
          </div>
          <div className="w-full h-3 bg-surface-container-high rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-l from-primary to-secondary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Preview Table */}
      {previewRows.length > 0 && (
        <div className="bg-surface-container-lowest rounded-3xl border border-surface-container-high shadow-sm overflow-hidden">
          <div className="p-6 border-b border-surface-container-high flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-xl font-headline font-bold text-primary">معاينة التوزيع التلقائي (Best-Fit)</h2>
              <div className="flex flex-wrap gap-3 mt-2 text-xs font-bold">
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                  جاهز للجدولة: {readyRowsCount}
                </span>
                {conflictRowsCount > 0 && (
                  <span className="px-3 py-1 rounded-full bg-error-container text-on-error-container">
                    تعارض / لا توجد قاعة: {conflictRowsCount}
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setPreviewRows([]); setFileName(''); }}
                className="px-4 py-2.5 rounded-xl bg-surface-container-high text-on-surface font-bold hover:bg-surface-container-highest transition-colors"
              >
                مسح المعاينة
              </button>
              <button
                onClick={handleCommitSchedule}
                disabled={isProcessing || readyRowsCount === 0}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-br from-primary to-primary-container text-white font-bold shadow-md hover:scale-[1.02] transition-transform flex items-center gap-2 disabled:opacity-50"
              >
                <span className="material-symbols-outlined">check_circle</span>
                تأكيد وجدولة ({readyRowsCount} مادة)
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-surface-container text-primary font-bold">
                <tr>
                  <th className="p-4">#</th>
                  <th className="p-4">المادة / الكود</th>
                  <th className="p-4">المحاضر</th>
                  <th className="p-4">الجروب / الفترة</th>
                  <th className="p-4">اليوم والوقت</th>
                  <th className="p-4">التكرار</th>
                  <th className="p-4">السعة</th>
                  <th className="p-4">القاعة المقترحة (Best-Fit)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high">
                {previewRows.map((row) => (
                  <tr key={row.rowIndex} className={row.status === 'conflict' ? 'bg-error-container/10' : 'hover:bg-surface-container/30'}>
                    <td className="p-4 font-bold text-on-surface-variant">{row.rowIndex}</td>
                    <td className="p-4">
                      <div className="font-bold text-primary">{row.courseName || '—'}</div>
                      <div className="text-xs text-on-surface-variant">{row.courseCode} • {row.lectureType === 'section' ? 'سكشن' : 'محاضرة'}</div>
                    </td>
                    <td className="p-4 text-on-surface">{row.lecturerName || '—'}</td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-bold text-xs">
                        جروب {row.group} • ف{row.period}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-on-surface">{row.dayName}</div>
                      <div className="text-xs text-on-surface-variant">
                        {formatTime(row.timeFrom)} - {formatTime(row.timeTo)} (فترات {row.dailySlotsRaw})
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${row.isBiWeekly ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
                        {row.isBiWeekly ? `كل أسبوعين (${row.dates.length})` : `أسبوعياً (${row.dates.length})`}
                      </span>
                    </td>
                    <td className="p-4 font-bold">{row.requiredCapacity}</td>
                    <td className="p-4">
                      {row.assignedRoom ? (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
                          <span className="material-symbols-outlined text-sm">check_circle</span>
                          قاعة {row.assignedRoom.roomNumber} (سعة {row.assignedRoom.capacity})
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-error-container text-on-error-container font-bold text-xs">
                          <span className="material-symbols-outlined text-sm">error</span>
                          لا توجد قاعة متاحة
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
