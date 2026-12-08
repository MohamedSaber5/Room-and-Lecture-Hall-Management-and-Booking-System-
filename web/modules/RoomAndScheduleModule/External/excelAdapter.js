import * as XLSX from 'xlsx';

export async function parseExcelFile(file) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
}

export function parseExcelSerialDate(val) {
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

export function downloadScheduleTemplate() {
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
}

export function createExcelWorkbook() {
  return XLSX.utils.book_new();
}

export function appendJsonSheetToWorkbook(wb, sheetName, rows, colWidths) {
  const ws = XLSX.utils.json_to_sheet(rows);
  if (colWidths) ws['!cols'] = colWidths;
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
}

export function saveExcelWorkbook(wb, filename) {
  XLSX.writeFile(wb, filename);
}
