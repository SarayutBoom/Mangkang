import React, { useState, useEffect } from 'react';
import {
  Plus,
  FileText,
  Receipt,
  Truck,
  FileCheck2,
  Eye,
  RotateCcw,
  Trash2,
  X,
  AlertCircle,
  CheckCircle2,
  Printer,
  ArrowRight,
  Search,
  Download,
  Calendar,
  Link2,
  Loader2,
} from 'lucide-react';
import {
  formatCurrency,
  getStatusColor,
  getStatusIcon,
  exportToExcelCSV,
  getVatConditionLabel,
  getVatConditionStyle,
  calculateVatBreakdown,
  thaiBahtText,
  PaginationBar,
} from '../utils/helpers';
import { fetchDocumentsPageApi } from '../services/api';

const getTodayIso = () => {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
};

export default function SalesView({
  documents,
  customers,
  inventory,
  activeUser,
  onCreateDocument,
  onAdvanceDocumentStep,
  onVoidDocument,
}) {
  const [filterType, setFilterType] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [pagedDocsState, setPagedDocsState] = useState(null);

  // ดึงข้อมูลเอกสารแบบ Server-Side Pagination (ทีละ Page) จาก Backend
  useEffect(() => {
    let cancelled = false;
    fetchDocumentsPageApi({
      page: currentPage,
      page_size: pageSize,
      step: filterType,
      month: monthFilter,
      date: dateFilter,
      search: searchTerm,
    })
      .then((res) => {
        if (!cancelled) setPagedDocsState(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentPage, pageSize, filterType, monthFilter, dateFilter, searchTerm, documents]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [docTypeCode, setDocTypeCode] = useState('QT');
  const [selectedRefDocId, setSelectedRefDocId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(customers[0]?.id || '');
  // วันที่ออกเอกสาร (issue_date) ค่าเริ่มต้นเป็นวันนี้ แต่สามารถคลิกเลือกวันที่ย้อนหลังตามหน้าบิลจริงได้
  const [issueDateInput, setIssueDateInput] = useState(getTodayIso);
  // เงื่อนไขการจัดส่งและชำระเงิน ('pay_first' = รับเงินก่อนส่งของ -> ออกใบเสร็จก่อนใบส่งของ | 'ship_first' = ส่งของก่อนรับเงิน -> ออกใบส่งของก่อนใบเสร็จ)
  const [flowCondition, setFlowCondition] = useState('pay_first');
  const [lineItems, setLineItems] = useState([
    { sku: inventory[0]?.id || '', qty: 1 },
  ]);
  const [stockError, setStockError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [advancingDocId, setAdvancingDocId] = useState('');

  const [previewDoc, setPreviewDoc] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('ลูกค้าขอยกเลิกรายการ');
  const [voidError, setVoidError] = useState('');
  const [qtToInvTarget, setQtToInvTarget] = useState(null);
  const [qtFlowCondition, setQtFlowCondition] = useState('pay_first');
  const [qtIssueDateInput, setQtIssueDateInput] = useState(getTodayIso);
  const [qtStockError, setQtStockError] = useState('');

  // แบ่งสิทธิ์การทำงานตามตำแหน่งจริง:
  // - Executive (ผู้บริหาร): ดูข้อมูลอย่างเดียว (Read-Only) ห้ามสร้าง/แก้ไข/ยกเลิก
  // - Sales (ฝ่ายขาย): สร้างใบเสนอราคา (QT), ใบแจ้งหนี้ (INV), ใบเสร็จรับเงิน (RE) และกดยกเลิก (Void) ได้
  // - Warehouse (ฝ่ายคลัง): อนุมัติและออกใบส่งของ (DO) เพื่อจัดส่งสินค้าเท่านั้น
  // - Admin: ทำได้ทุกอย่าง
  const isReadOnlyExecutive = activeUser.role === 'Executive';
  const canActAsSales = activeUser.role === 'Sales' || activeUser.role === 'Admin';
  const canActAsWarehouse = activeUser.role === 'Warehouse' || activeUser.role === 'Admin';
  const canVoid = canActAsSales;

  const docTypeConfig = {
    QT: {
      step: 1,
      code: 'QT',
      title: 'ใบเสนอราคา',
      fullTitle: 'ใบเสนอราคา',
      defaultStatus: 'รอการตัดสินใจ',
      stockBadge: 'ยังไม่ตัดสต็อก',
      allowedRole: canActAsSales,
      roleHint: 'เฉพาะฝ่ายขาย',
      color: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm border-indigo-600',
      icon: FileText,
      deductsStockOnCreate: false,
    },
    INV: {
      step: 2,
      code: 'INV',
      title: 'ใบแจ้งหนี้',
      fullTitle: 'ใบแจ้งหนี้',
      defaultStatus: 'รอชำระเงิน (ก่อนส่งของ)',
      stockBadge: 'ตัดสต็อกทันที',
      allowedRole: canActAsSales,
      roleHint: 'เฉพาะฝ่ายขาย',
      color: 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm border-amber-500',
      icon: FileCheck2,
      deductsStockOnCreate: true,
    },
    RE: {
      step: 3,
      code: 'RE',
      title: 'ใบเสร็จรับเงิน',
      fullTitle: 'ใบเสร็จรับเงิน',
      defaultStatus: 'ชำระเงินแล้ว / รอคลังจัดส่ง',
      stockBadge: 'ยืนยันการรับเงิน',
      allowedRole: canActAsSales,
      roleHint: 'เฉพาะฝ่ายขาย',
      color: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm border-emerald-600',
      icon: Receipt,
      deductsStockOnCreate: false,
    },
    DO: {
      step: 4,
      code: 'DO',
      title: 'ใบส่งของ (คลังอนุมัติ)',
      fullTitle: 'ใบส่งของ',
      defaultStatus: 'จัดส่งแล้ว',
      stockBadge: 'ฝ่ายคลังจัดส่ง',
      allowedRole: canActAsWarehouse,
      roleHint: 'เฉพาะฝ่ายคลังสินค้า',
      color: 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm border-blue-600',
      icon: Truck,
      deductsStockOnCreate: false,
    },
  };

  // รายการเอกสารต้นทางที่สามารถใช้อ้างอิงได้ตามเงื่อนไข Flow ใหม่:
  // 1. การออก "ใบเสร็จรับเงิน (RE)" อ้างอิงได้จาก:
  //    - ใบแจ้งหนี้ (INV) กรณีรับเงินก่อนส่งของ (สถานะ 'รอชำระเงิน (ก่อนส่งของ)')
  //    - ใบส่งของ (DO) กรณีส่งของก่อนรับเงิน (สถานะ 'จัดส่งแล้ว / รอชำระเงิน')
  const eligibleDocsForRE = documents.filter(
    (d) =>
      (d.docTypeCode === 'INV' &&
        (d.status === 'รอชำระเงิน (ก่อนส่งของ)' || d.status === 'รอจัดส่ง')) ||
      (d.docTypeCode === 'DO' && d.status === 'จัดส่งแล้ว / รอชำระเงิน')
  );

  // 2. การออก "ใบส่งของ (DO)" โดยฝ่ายคลังสินค้า อ้างอิงได้จาก:
  //    - ใบเสร็จรับเงิน (RE) ที่ลูกค้าจ่ายเงินแล้ว (สถานะ 'ชำระเงินแล้ว / รอคลังจัดส่ง') -> ค่ามาตรฐานเอาใบเสร็จมาก่อนใบส่งของ!
  //    - ใบแจ้งหนี้ (INV) ที่มีเงื่อนไขเครดิตให้ส่งของก่อนรับเงิน (สถานะ 'รอจัดส่ง (เครดิตส่งของก่อน)' หรือ 'รอจัดส่ง')
  const eligibleDocsForDO = documents.filter(
    (d) =>
      (d.docTypeCode === 'RE' && d.status === 'ชำระเงินแล้ว / รอคลังจัดส่ง') ||
      (d.docTypeCode === 'INV' &&
        (d.status === 'รอจัดส่ง (เครดิตส่งของก่อน)' || d.status === 'รอจัดส่ง'))
  );

  const openCreateModal = (code) => {
    setDocTypeCode(code);
    setStockError('');
    setFlowCondition('pay_first');
    setIssueDateInput(getTodayIso());

    if (code === 'DO') {
      const firstRef = eligibleDocsForDO[0];
      setSelectedRefDocId(firstRef?.id || '');
    } else if (code === 'RE') {
      const firstRef = eligibleDocsForRE[0];
      setSelectedRefDocId(firstRef?.id || '');
    } else {
      setSelectedRefDocId('');
      setSelectedCustomerId(customers[0]?.id || '');
      setLineItems([{ sku: inventory[0]?.id || '', qty: 1 }]);
    }
    setIsModalOpen(true);
  };

  const handleAddLineItem = () => {
    setLineItems([...lineItems, { sku: inventory[0]?.id || '', qty: 1 }]);
    setStockError('');
  };

  const handleRemoveLineItem = (idx) => {
    if (lineItems.length <= 1) return;
    setLineItems(lineItems.filter((_, i) => i !== idx));
    setStockError('');
  };

  const handleLineChange = (idx, field, value) => {
    const updated = [...lineItems];
    updated[idx] = { ...updated[idx], [field]: field === 'qty' ? Number(value) : value };
    setLineItems(updated);
    setStockError('');
  };

  const selectedCustomer =
    customers.find((c) => c.id === selectedCustomerId) || customers[0];
  const customerVatCondition = selectedCustomer?.vatCondition || 'vat_out';

  const detailedItems = lineItems.map((line) => {
    const prod = inventory.find((p) => p.id === line.sku) ||
      inventory[0] || {
        id: '',
        name: '-',
        unit: 'หน่วย',
        price: 0,
        stock: 0,
      };
    return {
      sku: prod.id,
      name: prod.name,
      unit: prod.unit,
      price: prod.price,
      stockAvailable: prod.stock,
      qty: line.qty > 0 ? line.qty : 0,
      lineTotal: (line.qty > 0 ? line.qty : 0) * prod.price,
    };
  });

  const rawItemsTotal = detailedItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const { subtotal, vatAmount, grandTotal } = calculateVatBreakdown(
    rawItemsTotal,
    customerVatCondition
  );

  const handleQuickAdvance = async (doc, targetCode) => {
    if (advancingDocId) return;
    setAdvancingDocId(doc.id);
    try {
      await onAdvanceDocumentStep(doc, targetCode, undefined, getTodayIso());
    } catch {
      // แสดงแจ้งเตือนผ่าน Toast จาก App.jsx แล้ว
    } finally {
      setAdvancingDocId('');
    }
  };

  const handleSubmitDocument = async (e) => {
    e.preventDefault();
    setStockError('');

    // กรณีสร้าง สเต็ป 3 (ใบส่งของ DO) หรือ สเต็ป 4 (ใบเสร็จรับเงิน RE) ต้องอ้างอิงจากเอกสารก่อนหน้า
    if (docTypeCode === 'DO' || docTypeCode === 'RE') {
      const refDoc = documents.find((d) => d.id === selectedRefDocId);
      if (!refDoc) {
        setStockError(
          docTypeCode === 'DO'
            ? 'ต้องเลือกอ้างอิงจาก "ใบเสร็จรับเงิน" หรือ "ใบแจ้งหนี้ (เครดิต)" ที่ตัดสต็อกแล้วเท่านั้น จึงจะออกใบส่งของได้'
            : 'ต้องเลือกอ้างอิงจาก "ใบแจ้งหนี้" หรือ "ใบส่งของ" เพื่อยืนยันที่มาของการรับชำระเงิน'
        );
        return;
      }
      setIsSubmitting(true);
      try {
        await onAdvanceDocumentStep(refDoc, docTypeCode, undefined, issueDateInput);
        setIsModalOpen(false);
      } catch (err) {
        setStockError(err.message || 'ไม่สามารถออกเอกสารอ้างอิงได้');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const cfg = docTypeConfig[docTypeCode];
    if (!selectedCustomer?.id) {
      setStockError('กรุณาเลือกข้อมูลลูกค้าก่อนออกเอกสาร');
      return;
    }

    for (const item of detailedItems) {
      if (!item.sku || item.qty <= 0) {
        setStockError('กรุณาระบุรายการสินค้าและจำนวนอย่างน้อย 1 หน่วย');
        return;
      }
    }

    if (cfg.deductsStockOnCreate) {
      const requestedBySku = {};
      for (const item of detailedItems) {
        requestedBySku[item.sku] = (requestedBySku[item.sku] || 0) + item.qty;
      }

      for (const [sku, totalReq] of Object.entries(requestedBySku)) {
        const invItem = inventory.find((i) => i.id === sku);
        if (!invItem || invItem.stock < totalReq) {
          setStockError(
            `สินค้า "${invItem?.name || sku}" มีไม่พอ (ต้องการ ${totalReq} คงเหลือ ${invItem?.stock || 0})`
          );
          return;
        }
      }
    }

    setIsSubmitting(true);
    try {
      await onCreateDocument({
        docTypeCode,
        issueDateISO: issueDateInput,
        customerId: selectedCustomer.id,
        flowCondition: docTypeCode === 'INV' ? flowCondition : 'pay_first',
        items: detailedItems.map(({ sku, qty }) => ({
          sku_id: sku,
          quantity: qty,
        })),
      });
      setIsModalOpen(false);
    } catch (err) {
      setStockError(err.message || 'ไม่สามารถสร้างเอกสารได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  const docMonths = [
    'ALL',
    ...Array.from(
      new Set([
        'พ.ย. 2026',
        'ต.ค. 2026',
        'ก.ย. 2026',
        ...documents
          .map((d) => (d.date ? d.date.split(' ').slice(1).join(' ') : ''))
          .filter(Boolean),
      ])
    ),
  ];
  const docDates = ['ALL', ...new Set(documents.map((d) => d.date))];

  const filteredDocuments = documents.filter((doc) => {
    const matchesType = filterType === 'ALL' || doc.docTypeCode === filterType;
    const matchesMonth =
      monthFilter === 'ALL' || (doc.date && doc.date.includes(monthFilter));
    const matchesDate = dateFilter === 'ALL' || doc.date === dateFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      doc.id.toLowerCase().includes(q) ||
      doc.customer.toLowerCase().includes(q) ||
      doc.type.toLowerCase().includes(q) ||
      (doc.refDocId && doc.refDocId.toLowerCase().includes(q));
    return matchesType && matchesMonth && matchesDate && matchesSearch;
  });

  const handleExportDocumentsExcel = () => {
    const headers = [
      'เลขที่เอกสาร',
      'วันที่',
      'ประเภทเอกสาร',
      'ชื่อลูกค้า',
      'เลขผู้เสียภาษี',
      'รูปแบบภาษี',
      'มูลค่าก่อนภาษี',
      'VAT 7%',
      'ยอดรวมสุทธิ (บาท)',
      'สถานะ',
      'ผู้ทำรายการ',
    ];
    const rows = filteredDocuments.map((d) => [
      d.id,
      d.date,
      d.type,
      d.customer,
      d.taxId || '-',
      getVatConditionLabel(d.vatCondition),
      d.subtotal,
      d.vatAmount,
      d.amount,
      d.status,
      d.createdBy,
    ]);
    exportToExcelCSV('รายงานเอกสารการขาย_Mangkang', headers, rows);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-500">
      <div className="sales-main-content space-y-5">
        {/* Unified Table Header Toolbar (รูปแบบมาตรฐานเดียวกันทั้งโปรแกรม) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* แถวที่ 1: Underline Tabs สำหรับเลือกประเภทเอกสาร (ฝั่งซ้าย) + ปุ่มสร้างเอกสารตามสิทธิ์ตำแหน่ง (ฝั่งขวา) */}
          <div className="px-6 pt-3 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-6 overflow-x-auto">
              {[
                { id: 'ALL', label: `เอกสารทั้งหมด (${documents.length})` },
                { id: 'QT', label: 'ใบเสนอราคา' },
                { id: 'INV', label: 'ใบแจ้งหนี้ (ตัดสต็อก)' },
                { id: 'RE', label: 'ใบเสร็จรับเงิน' },
                { id: 'DO', label: 'ใบส่งของ (คลังสินค้า)' },
              ].map((tab) => {
                const isActive = filterType === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setFilterType(tab.id);
                      setCurrentPage(1);
                    }}
                    className={`flex items-center gap-2 pb-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
                      isActive
                        ? 'border-indigo-600 text-indigo-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* ปุ่ม Action สร้างเอกสาร (ซ่อนหากเป็นผู้บริหาร Read-Only และเปิดเฉพาะปุ่มที่ตรงกับตำแหน่ง Sales vs Warehouse) */}
            <div className="flex items-center gap-2 pb-3 xl:pb-3.5 flex-nowrap overflow-x-auto">
              {isReadOnlyExecutive ? (
                <span className="px-3 py-1.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold">
                  มุมมองผู้บริหาร (ดูข้อมูลอย่างเดียว - Read Only)
                </span>
              ) : (
                Object.values(docTypeConfig)
                  .filter((btn) => btn.allowedRole)
                  .map((btn) => {
                    const Icon = btn.icon;
                    return (
                      <button
                        key={btn.code}
                        onClick={() => openCreateModal(btn.code)}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-all active:scale-95 shrink-0 ${btn.color}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{btn.title}</span>
                      </button>
                    );
                  })
              )}
            </div>
          </div>

          {/* แถวที่ 2: ข้อมูลอธิบาย Flow ตามสิทธิ์ + ตัวกรอง เดือน / วันที่ / ค้นหา / Export Excel */}
          <div className="px-6 py-3.5 bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="text-xs text-slate-500 font-medium">
              <span className="font-bold text-slate-700">ลำดับมาตรฐาน:</span> ใบเสนอราคา ➔ ใบแจ้งหนี้ (ตัดสต็อก) ➔{' '}
              <b className="text-emerald-700">ใบเสร็จรับเงิน</b> ➔ <b className="text-blue-700">ใบส่งของ</b>{' '}
              <span className="text-slate-400">(หรือเลือกเงื่อนไขเครดิตส่งของก่อนรับเงินได้)</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 shrink-0">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <select
                  value={monthFilter}
                  onChange={(e) => {
                    setMonthFilter(e.target.value);
                    setDateFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
                >
                  {docMonths.map((m) => (
                    <option key={m} value={m}>
                      {m === 'ALL' ? 'ทุกเดือน' : m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 shrink-0">
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
                >
                  {docDates.map((d) => (
                    <option key={d} value={d}>
                      {d === 'ALL' ? 'ทุกวันที่' : `วันที่: ${d}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative flex-1 sm:w-48">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="ค้นหาเลขเอกสาร, ลูกค้า..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                onClick={handleExportDocumentsExcel}
                className="flex items-center gap-1.5 bg-emerald-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 shadow-sm shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Export Excel
              </button>
            </div>
          </div>
        </div>

        {/* Document Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-100">
                  <th className="p-4 font-semibold">เลขที่เอกสาร / วันที่</th>
                  <th className="p-4 font-semibold">อ้างอิงที่มา (Ref)</th>
                  <th className="p-4 font-semibold">ลูกค้า</th>
                  <th className="p-4 font-semibold">ขั้นตอนเอกสาร</th>
                  <th className="p-4 font-semibold text-center">ภาษี (ณ วันออกบิล)</th>
                  <th className="p-4 font-semibold text-right">ยอดสุทธิ</th>
                  <th className="p-4 font-semibold text-center">สถานะ</th>
                  <th className="p-4 font-semibold text-right">ส่งต่อสเต็ป / จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {(pagedDocsState ? pagedDocsState.items : filteredDocuments.slice((currentPage - 1) * pageSize, currentPage * pageSize)).length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-xs text-slate-400">
                      ไม่พบรายการเอกสารที่ตรงตามเงื่อนไขการค้นหา
                    </td>
                  </tr>
                ) : (
                (pagedDocsState
                  ? pagedDocsState.items
                  : filteredDocuments.slice((currentPage - 1) * pageSize, currentPage * pageSize)
                ).map((doc) => {
                  const isVoidable =
                    doc.status !== 'ยกเลิก' && doc.status !== 'เสร็จสิ้น';

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-4">
                        <span className="font-extrabold text-slate-900">{doc.id}</span>
                        <p className="text-xs text-slate-400 mt-0.5">{doc.date}</p>
                      </td>
                      <td className="p-4">
                        {doc.refDocId ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100">
                            <Link2 className="w-3 h-3" /> {doc.refDocId}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">เอกสารตั้งต้น</span>
                        )}
                      </td>
                      <td className="p-4">
                        <p className="font-bold text-slate-800">{doc.customer}</p>
                        <p className="text-xs text-slate-400">ผู้รับผิดชอบ: {doc.createdBy}</p>
                      </td>
                      <td className="p-4 text-xs font-bold text-slate-700">
                        {doc.type}
                        {doc.docTypeCode === 'INV' && doc.status !== 'ยกเลิก' && (
                          <span className="block text-[11px] text-emerald-600 font-semibold mt-0.5">
                            ✓ ตัดสต็อกแล้ว
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <span
                          className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${getVatConditionStyle(
                            doc.vatCondition
                          )}`}
                        >
                          {getVatConditionLabel(doc.vatCondition)}
                        </span>
                      </td>
                      <td className="p-4 text-right font-extrabold text-slate-900">
                        ฿{formatCurrency(doc.amount)}
                      </td>
                      <td className="p-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ring-1 ring-inset ${getStatusColor(
                            doc.status
                          )}`}
                        >
                          {getStatusIcon(doc.status)}
                          {doc.status}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {/* ปุ่มส่งต่อสเต็ปตามตำแหน่งจริง (ฝ่ายขาย vs ฝ่ายคลัง) และรองรับทั้งแบบ รับเงินก่อนส่งของ และ ส่งของก่อนรับเงิน */}
                          {canActAsSales &&
                            doc.docTypeCode === 'QT' &&
                            doc.status === 'รอการตัดสินใจ' && (
                              <button
                                onClick={() => {
                                  setQtToInvTarget(doc);
                                  setQtFlowCondition('pay_first');
                                  setQtIssueDateInput(getTodayIso());
                                  setQtStockError('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 hover:bg-amber-200"
                                title="ฝ่ายขาย: เลือกเงื่อนไขและยืนยันออกใบแจ้งหนี้ (ตัดสต็อกทันที)"
                              >
                                ออกใบแจ้งหนี้ <ArrowRight className="w-3 h-3" />
                              </button>
                            )}

                          {/* กรณีที่ 1 (มาตรฐาน): ใบแจ้งหนี้ (รอชำระเงินก่อนส่งของ) -> ฝ่ายขายกดออกใบเสร็จรับเงินก่อน */}
                          {canActAsSales &&
                            doc.docTypeCode === 'INV' &&
                            doc.status === 'รอชำระเงิน (ก่อนส่งของ)' && (
                              <button
                                disabled={advancingDocId === doc.id}
                                onClick={() => handleQuickAdvance(doc, 'RE')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 disabled:opacity-60"
                                title="ฝ่ายขาย: รับชำระเงินและออกใบเสร็จรับเงินก่อนส่งของ"
                              >
                                {advancingDocId === doc.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : null}
                                ออกใบเสร็จรับเงิน <ArrowRight className="w-3 h-3" />
                              </button>
                            )}

                          {/* เมื่อออกใบเสร็จแล้ว (ชำระเงินแล้ว / รอคลังจัดส่ง) -> ฝ่ายคลังสินค้ากดอนุมัติออกใบส่งของเพื่อปิดจ๊อบ */}
                          {canActAsWarehouse &&
                            doc.docTypeCode === 'RE' &&
                            doc.status === 'ชำระเงินแล้ว / รอคลังจัดส่ง' && (
                              <button
                                disabled={advancingDocId === doc.id}
                                onClick={() => handleQuickAdvance(doc, 'DO')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-100 text-blue-800 hover:bg-blue-200 disabled:opacity-60"
                                title="ฝ่ายคลังสินค้า: อนุมัติจัดส่งสินค้าและออกใบส่งของ"
                              >
                                {advancingDocId === doc.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : null}
                                คลังอนุมัติใบส่งของ <CheckCircle2 className="w-3 h-3" />
                              </button>
                            )}

                          {/* กรณีที่ 2 (เครดิตส่งของก่อนรับเงิน): ใบแจ้งหนี้ -> ฝ่ายคลังกดอนุมัติออกใบส่งของก่อน */}
                          {canActAsWarehouse &&
                            doc.docTypeCode === 'INV' &&
                            (doc.status === 'รอจัดส่ง (เครดิตส่งของก่อน)' ||
                              doc.status === 'รอจัดส่ง') && (
                              <button
                                disabled={advancingDocId === doc.id}
                                onClick={() => handleQuickAdvance(doc, 'DO')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-100 text-blue-800 hover:bg-blue-200 disabled:opacity-60"
                                title="ฝ่ายคลังสินค้า: อนุมัติจัดส่งสินค้าก่อนรับเงิน"
                              >
                                {advancingDocId === doc.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : null}
                                คลังอนุมัติใบส่งของ <ArrowRight className="w-3 h-3" />
                              </button>
                            )}

                          {/* เมื่อส่งของแล้ว (จัดส่งแล้ว / รอชำระเงิน) -> ฝ่ายขายกดรับเงินออกใบเสร็จปิดจ๊อบ */}
                          {canActAsSales &&
                            doc.docTypeCode === 'DO' &&
                            doc.status === 'จัดส่งแล้ว / รอชำระเงิน' && (
                              <button
                                disabled={advancingDocId === doc.id}
                                onClick={() => handleQuickAdvance(doc, 'RE')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 disabled:opacity-60"
                                title="ฝ่ายขาย: รับชำระเงินค่าสินค้าและออกใบเสร็จปิดการขาย"
                              >
                                {advancingDocId === doc.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : null}
                                ออกใบเสร็จ (ปิดการขาย) <CheckCircle2 className="w-3 h-3" />
                              </button>
                            )}

                          <button
                            onClick={() => setPreviewDoc(doc)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="ดูและพิมพ์เอกสาร A4"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {!isReadOnlyExecutive && isVoidable && canVoid && (
                            <button
                              onClick={() => {
                                setVoidTarget(doc);
                                setVoidReason('ลูกค้าขอยกเลิกรายการ');
                                setVoidError('');
                              }}
                              className="px-2 py-1 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50"
                            >
                              ยกเลิก
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={currentPage}
            totalItems={pagedDocsState ? pagedDocsState.total : filteredDocuments.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>

      {/* Modal 1: Create Document */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                สร้าง{docTypeConfig[docTypeCode].fullTitle}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitDocument} className="p-6 space-y-4 overflow-y-auto flex-1">
              {stockError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2.5 text-rose-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{stockError}</span>
                </div>
              )}

              {/* กรณีสร้าง สเต็ป 3 (ใบส่งของ) หรือ สเต็ป 4 (ใบเสร็จรับเงิน) บังคับให้อ้างอิงจากเอกสารก่อนหน้า */}
              {docTypeCode === 'DO' || docTypeCode === 'RE' ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs space-y-2">
                    <p className="font-extrabold text-indigo-900 flex items-center gap-1.5">
                      <Link2 className="w-4 h-4" />
                      {docTypeCode === 'DO'
                        ? 'การอนุมัติใบส่งของ (ฝ่ายคลังสินค้า): อ้างอิงจาก "ใบเสร็จรับเงิน (กรณีรับเงินก่อนส่งของ)" หรือ "ใบแจ้งหนี้ (กรณีเครดิตส่งของก่อนรับเงิน)"'
                        : 'การออกใบเสร็จรับเงิน (ฝ่ายขาย): อ้างอิงจาก "ใบแจ้งหนี้ (กรณีรับเงินก่อนส่งของ)" หรือ "ใบส่งของ (กรณีส่งของก่อนรับเงิน)"'}
                    </p>
                    <label className="block font-bold text-slate-700 pt-1">
                      เลือกเอกสารต้นทางที่ต้องการอ้างอิง:
                    </label>
                    <select
                      value={selectedRefDocId}
                      onChange={(e) => setSelectedRefDocId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-indigo-300 rounded-xl font-bold text-slate-800"
                    >
                      {(docTypeCode === 'DO' ? eligibleDocsForDO : eligibleDocsForRE).length ===
                      0 ? (
                        <option value="">-- ไม่มีเอกสารต้นทางที่รอดำเนินการ --</option>
                      ) : (
                        (docTypeCode === 'DO' ? eligibleDocsForDO : eligibleDocsForRE).map(
                          (ref) => (
                            <option key={ref.id} value={ref.id}>
                              {ref.id} ({ref.type} - {ref.status}) - ลูกค้า: {ref.customer} - ฿
                              {formatCurrency(ref.amount)}
                            </option>
                          )
                        )
                      )}
                    </select>

                    <div className="pt-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        {docTypeCode === 'RE'
                          ? 'วันที่ออกใบเสร็จ / วันที่รับชำระเงิน (issue_date):'
                          : 'วันที่ออกใบส่งของ (issue_date):'}
                      </label>
                      <input
                        type="date"
                        required
                        value={issueDateInput}
                        onChange={(e) => setIssueDateInput(e.target.value)}
                        className="w-full px-3.5 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {selectedRefDocId && (() => {
                    const refObj = documents.find((d) => d.id === selectedRefDocId);
                    if (!refObj) return null;
                    return (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                        <div className="flex justify-between">
                          <span className="text-slate-500">อ้างอิงจากเอกสาร:</span>
                          <span className="font-bold text-indigo-700">{refObj.id}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">ลูกค้า:</span>
                          <span className="font-bold text-slate-800">{refObj.customer}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">เงื่อนไขภาษี (ตามเอกสารต้นทาง):</span>
                          <span className="font-bold text-slate-800">
                            {getVatConditionLabel(refObj.vatCondition)}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm font-extrabold text-emerald-700 pt-2 border-t border-slate-200">
                          <span>ยอดรวมสุทธิ:</span>
                          <span>฿{formatCurrency(refObj.amount)}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-5">
                      <label className="block text-xs font-bold text-slate-700 mb-1">ลูกค้า</label>
                      <select
                        value={selectedCustomerId}
                        onChange={(e) => setSelectedCustomerId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        เงื่อนไขภาษีลูกค้า
                      </label>
                      <div className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 truncate">
                        {getVatConditionLabel(customerVatCondition)}
                      </div>
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        วันที่ออกเอกสาร (issue_date)
                      </label>
                      <input
                        type="date"
                        required
                        value={issueDateInput}
                        onChange={(e) => setIssueDateInput(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {/* กรณีออกใบแจ้งหนี้ (INV) ให้เลือกเงื่อนไขว่าดีลนี้ รับเงินก่อนส่งของ หรือ เครดิตส่งของก่อนรับเงิน */}
                  {docTypeCode === 'INV' && (
                    <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-xs space-y-2">
                      <label className="block font-extrabold text-amber-900">
                        เงื่อนไขลำดับการส่งของและรับชำระเงินของใบแจ้งหนี้นี้:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setFlowCondition('pay_first')}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            flowCondition === 'pay_first'
                              ? 'bg-white border-amber-500 text-amber-900 font-bold shadow-sm ring-1 ring-amber-500/20'
                              : 'bg-white/50 border-slate-200 text-slate-600'
                          }`}
                        >
                          <p className="font-extrabold">1. รับเงินก่อนส่งของ (มาตรฐาน)</p>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            ใบแจ้งหนี้ ➔ ออกใบเสร็จรับเงินก่อน ➔ คลังอนุมัติใบส่งของ
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFlowCondition('ship_first')}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            flowCondition === 'ship_first'
                              ? 'bg-white border-amber-500 text-amber-900 font-bold shadow-sm ring-1 ring-amber-500/20'
                              : 'bg-white/50 border-slate-200 text-slate-600'
                          }`}
                        >
                          <p className="font-extrabold">2. ส่งของก่อนรับเงิน (ลูกค้าเครดิต)</p>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            ใบแจ้งหนี้ ➔ คลังอนุมัติใบส่งของก่อน ➔ ออกใบเสร็จรับเงิน
                          </p>
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold text-slate-700">รายการสินค้า</label>
                      <button
                        type="button"
                        onClick={handleAddLineItem}
                        className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600"
                      >
                        <Plus className="w-3.5 h-3.5" /> เพิ่มสินค้า
                      </button>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5 font-semibold">สินค้า</th>
                            <th className="p-2.5 font-semibold text-center">คงเหลือ</th>
                            <th className="p-2.5 font-semibold text-center">ราคา</th>
                            <th className="p-2.5 font-semibold text-center w-24">จำนวน</th>
                            <th className="p-2.5 font-semibold text-right">รวม</th>
                            <th className="p-2.5 w-8"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailedItems.map((item, idx) => (
                            <tr key={idx}>
                              <td className="p-2">
                                <select
                                  value={lineItems[idx].sku}
                                  onChange={(e) => handleLineChange(idx, 'sku', e.target.value)}
                                  className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-medium"
                                >
                                  {inventory.map((inv) => (
                                    <option key={inv.id} value={inv.id}>
                                      {inv.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="p-2 text-center font-bold text-slate-600">
                                {item.stockAvailable}
                              </td>
                              <td className="p-2 text-center text-slate-600">
                                ฿{formatCurrency(item.price)}
                              </td>
                              <td className="p-2 text-center">
                                <input
                                  type="number"
                                  min="1"
                                  value={lineItems[idx].qty}
                                  onChange={(e) => handleLineChange(idx, 'qty', e.target.value)}
                                  className="w-16 px-2 py-1 text-center border border-slate-200 rounded-lg font-bold"
                                />
                              </td>
                              <td className="p-2 text-right font-bold text-slate-800">
                                ฿{formatCurrency(item.lineTotal)}
                              </td>
                              <td className="p-2 text-center">
                                {lineItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveLineItem(idx)}
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-600">
                      สถานะ: {docTypeConfig[docTypeCode].defaultStatus} (
                      {docTypeConfig[docTypeCode].stockBadge})
                    </span>
                    <div className="w-52 space-y-1 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>มูลค่าก่อนภาษี:</span>
                        <span>฿{formatCurrency(subtotal)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>{getVatConditionLabel(customerVatCondition)}:</span>
                        <span>฿{formatCurrency(vatAmount)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-extrabold text-indigo-700 pt-1 border-t border-slate-200">
                        <span>ยอดสุทธิ:</span>
                        <span>฿{formatCurrency(grandTotal)}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'ยืนยันออกเอกสาร'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 1.5: Confirm QT -> INV with Flow Condition Choice */}
      {qtToInvTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ยืนยันออกใบแจ้งหนี้ (อ้างอิง {qtToInvTarget.id})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ลูกค้า: <b>{qtToInvTarget.customer}</b> • ยอดสุทธิ:{' '}
                  <b className="text-indigo-700">฿{formatCurrency(qtToInvTarget.amount)}</b>
                </p>
              </div>
              <button
                onClick={() => setQtToInvTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {qtStockError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 text-xs font-bold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{qtStockError}</span>
              </div>
            )}

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                วันที่ออกใบแจ้งหนี้ (issue_date)
              </label>
              <input
                type="date"
                required
                value={qtIssueDateInput}
                onChange={(e) => setQtIssueDateInput(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-xs space-y-2">
              <label className="block font-extrabold text-amber-900">
                เลือกเงื่อนไขลำดับการส่งของและรับชำระเงิน:
              </label>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setQtFlowCondition('pay_first')}
                  className={`w-full p-2.5 rounded-xl border text-left transition-all ${
                    qtFlowCondition === 'pay_first'
                      ? 'bg-white border-amber-500 text-amber-900 font-bold shadow-sm ring-1 ring-amber-500/20'
                      : 'bg-white/60 border-slate-200 text-slate-600'
                  }`}
                >
                  <p className="font-extrabold">1. รับเงินก่อนส่งของ (มาตรฐาน)</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    ตัดสต็อกทันที ➔ ฝ่ายขายออกใบเสร็จรับเงิน ➔ คลังอนุมัติใบส่งของ
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setQtFlowCondition('ship_first')}
                  className={`w-full p-2.5 rounded-xl border text-left transition-all ${
                    qtFlowCondition === 'ship_first'
                      ? 'bg-white border-amber-500 text-amber-900 font-bold shadow-sm ring-1 ring-amber-500/20'
                      : 'bg-white/60 border-slate-200 text-slate-600'
                  }`}
                >
                  <p className="font-extrabold">2. ส่งของก่อนรับเงิน (ลูกค้าเครดิต)</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    ตัดสต็อกทันที ➔ คลังอนุมัติใบส่งของก่อน ➔ ฝ่ายขายออกใบเสร็จรับเงิน
                  </p>
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setQtToInvTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={async () => {
                  for (const item of qtToInvTarget.items || []) {
                    const invItem = inventory.find((i) => i.id === item.sku);
                    if (!invItem || invItem.stock < item.qty) {
                      setQtStockError(
                        `สต็อกสินค้าไม่เพียงพอ: "${item.name}" ต้องการ ${item.qty} ${item.unit} แต่คงเหลือ ${invItem?.stock || 0} ${item.unit}`
                      );
                      return;
                    }
                  }
                  setIsSubmitting(true);
                  setQtStockError('');
                  try {
                    await onAdvanceDocumentStep(
                      qtToInvTarget,
                      'INV',
                      qtFlowCondition,
                      qtIssueDateInput
                    );
                    setQtToInvTarget(null);
                  } catch (err) {
                    setQtStockError(err.message || 'ไม่สามารถออกใบแจ้งหนี้ได้');
                  } finally {
                    setIsSubmitting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 text-white hover:bg-amber-600 shadow-sm disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isSubmitting ? 'กำลังตัดสต็อก...' : 'ยืนยันออกใบแจ้งหนี้ & ตัดสต็อก'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Confirm Void */}
      {voidTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-xl bg-rose-50">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">ยกเลิกเอกสาร {voidTarget.id}</h3>
                <p className="text-xs text-slate-500">
                  {voidTarget.docTypeCode === 'INV' ||
                  voidTarget.docTypeCode === 'DO' ||
                  (voidTarget.docTypeCode === 'RE' && voidTarget.status !== 'เสร็จสิ้น')
                    ? 'ระบบจะบวกสต็อกสินค้าคืนเข้าคลังอัตโนมัติ'
                    : 'เปลี่ยนสถานะเอกสารเป็นยกเลิก'}
                </p>
              </div>
            </div>

            {voidError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 text-xs font-bold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{voidError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                สาเหตุการยกเลิก (บังคับระบุ) *
              </label>
              <input
                type="text"
                placeholder="ระบุสาเหตุการยกเลิกเอกสาร..."
                value={voidReason}
                onChange={(e) => {
                  setVoidReason(e.target.value);
                  if (voidError) setVoidError('');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setVoidTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={async () => {
                  if (!voidReason.trim()) {
                    setVoidError('กรุณากรอกสาเหตุการยกเลิกเอกสารก่อนยืนยัน');
                    return;
                  }
                  setIsSubmitting(true);
                  setVoidError('');
                  try {
                    await onVoidDocument(voidTarget.id, voidReason.trim());
                    setVoidTarget(null);
                  } catch (err) {
                    setVoidError(err.message || 'ไม่สามารถยกเลิกเอกสารได้');
                  } finally {
                    setIsSubmitting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'กำลังยกเลิก...' : 'ยืนยันยกเลิก'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: A4 Document Print Preview (Auto Multi-Page Pagination) */}
      {previewDoc && (() => {
        const custObj = customers.find((c) => c.id === previewDoc.customerId) || {};
        const docTitleMap = {
          QT: { th: 'ใบเสนอราคา', en: 'QUOTATION' },
          INV: { th: 'ใบแจ้งหนี้ / ใบวางบิล', en: 'INVOICE' },
          DO: { th: 'ใบส่งของ / ใบกำกับสินค้า', en: 'DELIVERY ORDER' },
          RE: { th: 'ใบเสร็จรับเงิน / ใบกำกับภาษี', en: 'RECEIPT / TAX INVOICE' },
        };
        const titleInfo = docTitleMap[previewDoc.docTypeCode] || {
          th: previewDoc.type,
          en: 'DOCUMENT',
        };

        // แบ่งหน้ากระดาษ A4 อัตโนมัติ (หน้าละไม่เกิน 10 รายการสินค้า เพื่อไม่ให้ล้นแผ่น A4)
        const ITEMS_PER_PAGE = 10;
        const allItems = previewDoc.items || [];
        const totalPages = Math.max(1, Math.ceil(allItems.length / ITEMS_PER_PAGE));
        const pages = Array.from({ length: totalPages }, (_, pageIdx) =>
          allItems.slice(pageIdx * ITEMS_PER_PAGE, (pageIdx + 1) * ITEMS_PER_PAGE)
        );

        return (
          <div
            id="a4-modal-backdrop"
            className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-50 overflow-y-auto p-4 md:p-8"
          >
            <div className="print-unlock max-w-[210mm] mx-auto flex flex-col items-center">
              {/* Top Action Bar (ซ่อนเวลาสั่งพิมพ์จริง) */}
              <div className="no-print sticky top-0 z-10 w-full bg-slate-900 text-white px-5 py-3 rounded-t-2xl flex items-center justify-between shadow-lg">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold tracking-wider uppercase text-indigo-300">
                    ตัวอย่างเอกสารขนาด A4 • {previewDoc.id} ({totalPages} หน้า)
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold transition-colors shadow-sm"
                  >
                    <Printer className="w-4 h-4" /> สั่งพิมพ์ลงกระดาษ A4 / บันทึก PDF
                  </button>
                  <button
                    onClick={() => setPreviewDoc(null)}
                    className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* A4 Pages Wrapper */}
              <div id="a4-print-wrapper" className="w-full space-y-6">
                {pages.map((pageItems, pageIndex) => {
                  const isLastPage = pageIndex === totalPages - 1;
                  const startItemNumber = pageIndex * ITEMS_PER_PAGE;

                  return (
                    <div
                      key={pageIndex}
                      className="a4-page-sheet bg-white text-slate-900 w-full min-h-[297mm] p-8 md:p-10 shadow-2xl border border-slate-200 flex flex-col justify-between"
                    >
                      {/* Top & Middle Section */}
                      <div className="space-y-4">
                        {/* 1. Header: Company Info & Document Title */}
                        <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4 gap-4">
                          <div className="flex items-start gap-3">
                            <div className="w-11 h-11 rounded-xl bg-indigo-700 text-white flex items-center justify-center font-black text-lg shrink-0">
                              M
                            </div>
                            <div className="text-xs space-y-0.5">
                              <h1 className="text-sm font-extrabold text-slate-900">
                                ห้างหุ้นส่วนจำกัด เจริญทรัพย์ มั่งคั่ง (สำนักงานใหญ่)
                              </h1>
                              <p className="text-slate-600 text-[11px]">
                                199/88 ถนนเยาวราช ตำบลตลาดใหญ่ อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000
                              </p>
                              <p className="text-slate-600 text-[11px]">
                                โทร: 076-215-999 •{' '}
                                <span className="font-bold text-slate-800">
                                  เลขประจำตัวผู้เสียภาษี: 0835558009911
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="inline-block border-2 border-indigo-700 px-3.5 py-1 rounded-lg text-center mb-1">
                              <h2 className="text-sm font-extrabold text-indigo-700 leading-tight">
                                {titleInfo.th}
                              </h2>
                              <p className="text-[9px] font-bold tracking-widest text-slate-500">
                                {titleInfo.en}
                              </p>
                            </div>
                            <p className="text-[11px] text-slate-500 font-semibold block">
                              ต้นฉบับ • หน้า {pageIndex + 1} / {totalPages}
                            </p>
                          </div>
                        </div>

                        {/* 2. Customer Box & Document Meta Box */}
                        <div className="grid grid-cols-12 gap-3 text-xs">
                          <div className="col-span-7 border border-slate-300 rounded-lg p-3 space-y-1">
                            <p className="text-[10px] font-bold text-slate-400 uppercase">
                              นามลูกค้า / Customer
                            </p>
                            <p className="text-xs font-extrabold text-slate-900">
                              {previewDoc.customer}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              ที่อยู่: {custObj.address || 'อำเภอเมืองภูเก็ต จังหวัดภูเก็ต'}
                            </p>
                            <div className="flex items-center gap-4 pt-0.5 text-[11px] text-slate-700">
                              <span>
                                <b>เลขผู้เสียภาษี:</b> {previewDoc.taxId || '-'}
                              </span>
                              {custObj.contact && (
                                <span>
                                  <b>โทร:</b> {custObj.contact}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="col-span-5 border border-slate-300 rounded-lg p-3 space-y-1 bg-slate-50/60 text-[11px]">
                            <div className="flex justify-between">
                              <span className="text-slate-500 font-semibold">เลขที่เอกสาร:</span>
                              <span className="font-extrabold text-slate-900">{previewDoc.id}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 font-semibold">วันที่:</span>
                              <span className="font-semibold text-slate-800">{previewDoc.date}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 font-semibold">เงื่อนไขภาษี:</span>
                              <span className="font-bold text-slate-800">
                                {getVatConditionLabel(previewDoc.vatCondition)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 font-semibold">ผู้ออกเอกสาร:</span>
                              <span className="font-semibold text-slate-800">
                                {previewDoc.createdBy}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 3. Line Items Table */}
                        <div className="border border-slate-300 rounded-lg overflow-hidden">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-800 text-white text-[11px]">
                                <th className="py-2 px-2.5 font-bold text-center w-10 border-r border-slate-700">
                                  ลำดับ
                                </th>
                                <th className="py-2 px-2.5 font-bold w-24 border-r border-slate-700">
                                  รหัสสินค้า
                                </th>
                                <th className="py-2 px-2.5 font-bold border-r border-slate-700">
                                  รายการสินค้า (Description)
                                </th>
                                <th className="py-2 px-2.5 font-bold text-center w-16 border-r border-slate-700">
                                  จำนวน
                                </th>
                                <th className="py-2 px-2.5 font-bold text-center w-16 border-r border-slate-700">
                                  หน่วย
                                </th>
                                <th className="py-2 px-2.5 font-bold text-right w-24 border-r border-slate-700">
                                  ราคา/หน่วย
                                </th>
                                <th className="py-2 px-2.5 font-bold text-right w-28">
                                  จำนวนเงิน
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-[11px]">
                              {pageItems.map((item, idx) => (
                                <tr key={idx} className="text-slate-800">
                                  <td className="py-2 px-2.5 text-center border-r border-slate-200">
                                    {startItemNumber + idx + 1}
                                  </td>
                                  <td className="py-2 px-2.5 font-mono font-semibold border-r border-slate-200">
                                    {item.sku}
                                  </td>
                                  <td className="py-2 px-2.5 font-medium border-r border-slate-200">
                                    {item.name}
                                  </td>
                                  <td className="py-2 px-2.5 text-center font-bold border-r border-slate-200">
                                    {item.qty}
                                  </td>
                                  <td className="py-2 px-2.5 text-center text-slate-600 border-r border-slate-200">
                                    {item.unit}
                                  </td>
                                  <td className="py-2 px-2.5 text-right border-r border-slate-200">
                                    {formatCurrency(item.price)}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-bold">
                                    {formatCurrency(item.qty * item.price)}
                                  </td>
                                </tr>
                              ))}
                              {/* เติมบรรทัดว่างเฉพาะกรณีที่รายการในหน้านั้นน้อยกว่า 6 แถว */}
                              {Array.from({
                                length: Math.max(0, 6 - pageItems.length),
                              }).map((_, emptyIdx) => (
                                <tr key={`empty-${emptyIdx}`} className="h-7">
                                  <td className="border-r border-slate-200"></td>
                                  <td className="border-r border-slate-200"></td>
                                  <td className="border-r border-slate-200"></td>
                                  <td className="border-r border-slate-200"></td>
                                  <td className="border-r border-slate-200"></td>
                                  <td className="border-r border-slate-200"></td>
                                  <td></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* 4. Summary Box (แสดงในหน้าสุดท้าย ส่วนหน้าแรกๆ แสดงข้อความมีต่อหน้าถัดไป) */}
                        {isLastPage ? (
                          <div className="grid grid-cols-12 border border-slate-300 rounded-lg overflow-hidden text-xs">
                            <div className="col-span-7 p-3.5 flex flex-col justify-between border-r border-slate-300 bg-slate-50/40">
                              <div className="space-y-1 text-[11px]">
                                <span className="font-bold text-slate-400 uppercase">
                                  หมายเหตุ / Remarks:
                                </span>
                                <p className="text-slate-600">
                                  {previewDoc.voidReason
                                    ? `เอกสารฉบับนี้ถูกยกเลิก: ${previewDoc.voidReason}`
                                    : 'กรุณาตรวจสอบรายการสินค้าให้ถูกต้องก่อนลงนามรับสินค้า'}
                                </p>
                              </div>
                              <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px]">
                                <span className="text-slate-500 font-semibold">ตัวอักษร:</span>
                                <span className="font-extrabold text-slate-900 bg-slate-200/70 px-2.5 py-0.5 rounded">
                                  ( {thaiBahtText(previewDoc.amount)} )
                                </span>
                              </div>
                            </div>

                            <div className="col-span-5 divide-y divide-slate-200 text-[11px]">
                              <div className="px-3.5 py-1.5 flex justify-between items-center">
                                <span className="text-slate-600 font-medium">
                                  รวมเป็นเงิน (Subtotal)
                                </span>
                                <span className="font-bold text-slate-800">
                                  ฿{formatCurrency(previewDoc.subtotal)}
                                </span>
                              </div>
                              <div className="px-3.5 py-1.5 flex justify-between items-center">
                                <span className="text-slate-600 font-medium">
                                  ภาษี ({getVatConditionLabel(previewDoc.vatCondition)})
                                </span>
                                <span className="font-bold text-slate-800">
                                  ฿{formatCurrency(previewDoc.vatAmount)}
                                </span>
                              </div>
                              <div className="px-3.5 py-2.5 flex justify-between items-center bg-indigo-50/80">
                                <span className="font-extrabold text-indigo-950 text-xs">
                                  จำนวนเงินรวมทั้งสิ้น
                                </span>
                                <span className="font-black text-indigo-700 text-sm">
                                  ฿{formatCurrency(previewDoc.amount)}
                                </span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 border border-dashed border-slate-300 rounded-lg text-right text-xs font-bold text-slate-500 bg-slate-50">
                            --- มีรายการสินค้าต่อในหน้าถัดไป (หน้า {pageIndex + 2} / {totalPages}) ---
                          </div>
                        )}
                      </div>

                      {/* 5. Bottom Signature Section (อยู่ภายในกรอบกระดาษ A4 เสมอ ไม่ทะลุออกนอกแผ่น) */}
                      <div className="pt-6 mt-4 border-t border-slate-200 grid grid-cols-3 gap-6 text-center text-[11px]">
                        <div className="space-y-6">
                          <p className="font-bold text-slate-700 truncate">
                            ในนาม {previewDoc.customer}
                          </p>
                          <div className="border-b border-dotted border-slate-400 w-4/5 mx-auto"></div>
                          <div>
                            <p className="font-bold text-slate-800">ผู้สั่งซื้อ / ผู้รับสินค้า</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              วันที่ ____/____/________
                            </p>
                          </div>
                        </div>

                        <div className="space-y-6">
                          <p className="font-bold text-slate-700">ฝ่ายคลังสินค้าและการจัดส่ง</p>
                          <div className="border-b border-dotted border-slate-400 w-4/5 mx-auto"></div>
                          <div>
                            <p className="font-bold text-slate-800">ผู้จัดส่งสินค้า</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              วันที่ ____/____/________
                            </p>
                          </div>
                        </div>

                        <div className="space-y-6">
                          <p className="font-bold text-slate-700">
                            ในนาม หจก. เจริญทรัพย์ มั่งคั่ง
                          </p>
                          <div className="border-b border-dotted border-slate-400 w-4/5 mx-auto"></div>
                          <div>
                            <p className="font-bold text-slate-800">
                              ผู้อนุมัติ / ผู้รับเงิน ({previewDoc.createdBy})
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              วันที่ {previewDoc.date}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
