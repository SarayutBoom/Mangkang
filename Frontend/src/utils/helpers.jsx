import React from 'react';
import {
  CheckCircle,
  AlertCircle,
  XCircle,
  Clock,
  Truck,
  FileQuestion,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export const getStatusColor = (status) => {
  switch (status) {
    case 'เสร็จสิ้น':
    case 'สำเร็จ':
    case 'ใช้งานปกติ':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
    case 'รอการตัดสินใจ':
      return 'bg-indigo-50 text-indigo-700 ring-indigo-600/20';
    case 'รอจัดส่ง':
    case 'รอจัดส่ง (เครดิตส่งของก่อน)':
    case 'รอชำระเงิน (ก่อนส่งของ)':
      return 'bg-amber-50 text-amber-700 ring-amber-600/20';
    case 'ชำระเงินแล้ว / รอคลังจัดส่ง':
    case 'จัดส่งแล้ว / รอชำระเงิน':
      return 'bg-blue-50 text-blue-700 ring-blue-600/20';
    case 'ยกเลิก':
    case 'ระงับการใช้งาน':
      return 'bg-slate-100 text-slate-600 ring-slate-500/20';
    case 'ปกติ':
      return 'bg-blue-50 text-blue-700 ring-blue-600/20';
    case 'ใกล้หมด':
      return 'bg-rose-50 text-rose-700 ring-rose-600/20';
    case 'หมดสต็อก':
      return 'bg-red-100 text-red-800 ring-red-700/30';
    default:
      return 'bg-slate-100 text-slate-700 ring-slate-500/20';
  }
};

export const getStatusIcon = (status) => {
  switch (status) {
    case 'เสร็จสิ้น':
    case 'สำเร็จ':
    case 'ใช้งานปกติ':
      return <CheckCircle className="w-3.5 h-3.5 mr-1.5" />;
    case 'รอการตัดสินใจ':
      return <FileQuestion className="w-3.5 h-3.5 mr-1.5" />;
    case 'รอจัดส่ง':
    case 'รอจัดส่ง (เครดิตส่งของก่อน)':
    case 'รอชำระเงิน (ก่อนส่งของ)':
      return <Clock className="w-3.5 h-3.5 mr-1.5" />;
    case 'ชำระเงินแล้ว / รอคลังจัดส่ง':
    case 'จัดส่งแล้ว / รอชำระเงิน':
      return <Truck className="w-3.5 h-3.5 mr-1.5" />;
    case 'ยกเลิก':
    case 'ระงับการใช้งาน':
      return <XCircle className="w-3.5 h-3.5 mr-1.5" />;
    case 'ใกล้หมด':
    case 'หมดสต็อก':
      return <AlertCircle className="w-3.5 h-3.5 mr-1.5" />;
    default:
      return null;
  }
};

export const getInventoryStatus = (stock, min) => {
  if (stock <= 0) return 'หมดสต็อก';
  if (stock <= min) return 'ใกล้หมด';
  return 'ปกติ';
};

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

// แปลงวันที่ ISO (YYYY-MM-DD จาก <input type="date">) เป็นรูปแบบแสดงผล เช่น "15 พ.ย. 2026"
export const formatIsoToThaiShortDate = (isoDateStr) => {
  if (!isoDateStr || !isoDateStr.includes('-')) return '15 พ.ย. 2026';
  const [yr, mo, dy] = isoDateStr.split('-');
  const mIdx = parseInt(mo, 10) - 1;
  const dNum = parseInt(dy, 10);
  if (isNaN(mIdx) || mIdx < 0 || mIdx > 11 || isNaN(dNum)) return '15 พ.ย. 2026';
  return `${dNum} ${THAI_SHORT_MONTHS[mIdx]} ${yr}`;
};

export const formatCurrency = (num) => {
  const value = Number(num) || 0;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
};

export const roleAccessMap = {
  Admin: ['dashboard', 'reports', 'sales', 'customers', 'warehouse', 'admin'],
  Executive: ['dashboard', 'reports', 'sales', 'warehouse'],
  Sales: ['sales', 'customers'],
  Warehouse: ['warehouse', 'sales'],
};

export const getRoleBadgeStyle = (role) => {
  switch (role) {
    case 'Admin':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'Executive':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Sales':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Warehouse':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

export const getVatConditionLabel = (vatCondition) => {
  switch (vatCondition) {
    case 'vat_out':
    case 'have_vat':
      return 'VAT นอก (7%)';
    case 'vat_in':
      return 'VAT ใน (7%)';
    case 'no_vat':
      return 'ไม่มี VAT';
    default:
      return 'VAT นอก (7%)';
  }
};

export const getVatConditionStyle = (vatCondition) => {
  switch (vatCondition) {
    case 'vat_out':
    case 'have_vat':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'vat_in':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'no_vat':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
};

export const calculateVatBreakdown = (rawTotal, vatCondition) => {
  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const total = round2(Number(rawTotal) || 0);
  if (vatCondition === 'vat_in') {
    const subtotal = round2(total / 1.07);
    const vatAmount = round2(total - subtotal);
    return { subtotal, vatAmount, grandTotal: total };
  }
  if (vatCondition === 'no_vat') {
    return { subtotal: total, vatAmount: 0, grandTotal: total };
  }
  // Default: vat_out (VAT นอก 7%)
  const vatAmount = round2(total * 0.07);
  return { subtotal: total, vatAmount, grandTotal: round2(total + vatAmount) };
};

// แปลงตัวเลขจำนวนเงินเป็นคำอ่านภาษาไทย (บาทถ้วน / สตางค์) สำหรับเอกสารใบกำกับ/ใบเสนอราคา A4
export const thaiBahtText = (num) => {
  const value = Number(num);
  if (isNaN(value) || value <= 0) return 'ศูนย์บาทถ้วน';

  const txtNum = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const txtWeight = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];

  const convertInteger = (nStr) => {
    let result = '';
    const len = nStr.length;
    for (let i = 0; i < len; i++) {
      const digit = parseInt(nStr.charAt(i), 10);
      const pos = len - i - 1;
      const modPos = pos % 6;

      if (digit !== 0) {
        if (modPos === 1 && digit === 1) {
          result += '';
        } else if (modPos === 1 && digit === 2) {
          result += 'ยี่';
        } else if (modPos === 0 && digit === 1 && i > 0 && nStr.charAt(i - 1) !== '0') {
          result += 'เอ็ด';
        } else {
          result += txtNum[digit];
        }
        result += txtWeight[modPos];
      }
      if (pos > 0 && modPos === 0) {
        result += 'ล้าน';
      }
    }
    return result;
  };

  const [intPart, decPart] = value.toFixed(2).split('.');
  const bahtStr = parseInt(intPart, 10) > 0 ? convertInteger(intPart) + 'บาท' : '';
  const satangVal = parseInt(decPart, 10);

  if (satangVal === 0) {
    return bahtStr + 'ถ้วน';
  }
  return bahtStr + convertInteger(String(satangVal)) + 'สตางค์';
};

// ส่งออกข้อมูลเป็นไฟล์ CSV ที่เปิดด้วย Microsoft Excel ได้ทันที (รองรับภาษาไทย UTF-8 BOM)
export const exportToExcelCSV = (filename, headers, rows) => {
  const escapeCell = (val) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// คอมโพเนนต์แถบแบ่งหน้ามาตรฐาน (Pagination Bar) สำหรับทุกตารางในระบบ
export function PaginationBar({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [15, 30, 50],
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 select-none">
      <div className="flex items-center gap-3">
        <span>
          แสดง <b className="text-slate-900">{startIdx}</b> - <b className="text-slate-900">{endIdx}</b> จากทั้งหมด{' '}
          <b className="text-indigo-600">{totalItems}</b> รายการ
        </span>
        {onPageSizeChange && (
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">|</span>
            <span>หน้าละ:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              className="px-2 py-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-700 focus:outline-none cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} แถว
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
        </button>

        <div className="flex items-center gap-1">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              className={`w-7 h-7 rounded-lg font-bold transition-all ${
                page === safePage
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {page}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          ถัดไป <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

