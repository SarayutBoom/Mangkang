import React, { useState, useEffect } from 'react';
import {
  Download,
  TrendingUp,
  History,
  Boxes,
  Building2,
  RotateCcw,
  BarChart3,
  Calendar,
  Target,
  Loader2,
  ClipboardList,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import {
  formatCurrency,
  getInventoryStatus,
  getStatusColor,
  exportToExcelCSV,
  getVatConditionLabel,
  getVatConditionStyle,
  PaginationBar,
} from '../utils/helpers';
import {
  fetchStockLedgerApi,
  fetchStockMovementsPageApi,
} from '../services/api';
import TargetSettingsModal from '../components/TargetSettingsModal';

export default function ReportsView({
  reportsData,
  documents,
  inventory,
  customers,
  stockLogs,
  activeUser,
  monthlyTargets,
  onSaveMonthlyTargets,
  onExportReportCsv,
  onNotify,
}) {
  const [activeReport, setActiveReport] = useState('yoy_compare');
  const [isExporting, setIsExporting] = useState(false);

  // Pagination state สำหรับตารางรายงาน (ค่าเริ่มต้น 15 รายการต่อหน้า)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // ตัวกรองช่วงเวลา (ปี, เดือน และ วันที่) ที่ใช้กรองได้ในทุกรายงาน
  const [yearFilter, setYearFilter] = useState('ALL'); // 'ALL' | '2026' | '2025' | '2024'
  const [monthFilter, setMonthFilter] = useState('ALL'); // 'ALL' | 'พ.ย. 2026' | 'ต.ค. 2026'
  const [dateFilter, setDateFilter] = useState('ALL'); // 'ALL' หรือวันที่ เช่น '14 พ.ย. 2026'

  // ตัวกรองเฉพาะของแต่ละรายงาน (รองรับตัวเลือกเปรียบเทียบครบทั้ง 5 โหมดแบบแดชบอร์ด โดยแสดงผลในรูปแบบตารางรายงาน)
  const [reportMainYear, setReportMainYear] = useState('2026');
  const [reportCompareYear, setReportCompareYear] = useState('2024');
  const [compareBasis, setCompareBasis] = useState('prev_year'); // 'prev_year' | 'next_year' | 'mom' | 'target' | 'custom'
  const [customCompareMonth, setCustomCompareMonth] = useState('SAME'); // 'SAME' = เดือนเดียวกันของปีที่เลือก หรือระบุเดือน เช่น 'ต.ค.'
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [vatFilter, setVatFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [logFilter, setLogFilter] = useState('ALL');

  // ตัวกรองสำหรับรายงานความเคลื่อนไหวสต็อก 3 มุมมอง (ดึงจาก Backend API แบบ Server-Side Pagination + ตาราง monthly_stock_balances)
  const [stockViewMode, setStockViewMode] = useState('summary'); // 'summary' | 'card' | 'logs'
  const [stockLedgerYear, setStockLedgerYear] = useState('2026');
  const [stockLedgerMonth, setStockLedgerMonth] = useState('พ.ย.');
  const [selectedStockSku, setSelectedStockSku] = useState('');
  const [stockLedgerState, setStockLedgerState] = useState(null);
  const [stockLedgerLoading, setStockLedgerLoading] = useState(false);
  const [pagedLogsState, setPagedLogsState] = useState(null);
  const [pagedLogsLoading, setPagedLogsLoading] = useState(false);

  // ดึงรายงานสต็อกประจำเดือน / สต็อกการ์ดจาก Backend (ตาราง monthly_stock_balances) เมื่อเปลี่ยนงวดหรือเปลี่ยนหน้า
  useEffect(() => {
    if (activeReport !== 'stock_movement' || stockViewMode === 'logs') return;
    let cancelled = false;
    setStockLedgerLoading(true);
    fetchStockLedgerApi({
      year: stockLedgerYear,
      month: stockLedgerMonth,
      view_mode: stockViewMode,
      sku_id: selectedStockSku,
      page: currentPage,
      page_size: pageSize,
    })
      .then((res) => {
        if (!cancelled) {
          setStockLedgerState(res);
          if (stockViewMode === 'card' && !selectedStockSku && res.card?.id) {
            setSelectedStockSku(res.card.id);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setStockLedgerLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeReport,
    stockViewMode,
    stockLedgerYear,
    stockLedgerMonth,
    selectedStockSku,
    currentPage,
    pageSize,
    stockLogs.length,
    inventory.length,
  ]);

  // ดึงประวัติ Log รวมแบบ Server-Side Pagination (ทีละ Page) จาก Backend
  useEffect(() => {
    if (activeReport !== 'stock_movement' || stockViewMode !== 'logs') return;
    let cancelled = false;
    setPagedLogsLoading(true);
    fetchStockMovementsPageApi({
      page: currentPage,
      page_size: pageSize,
      log_type: logFilter,
      year: yearFilter,
      month: monthFilter,
      date: dateFilter,
    })
      .then((res) => {
        if (!cancelled) setPagedLogsState(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPagedLogsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeReport,
    stockViewMode,
    currentPage,
    pageSize,
    logFilter,
    yearFilter,
    monthFilter,
    dateFilter,
    stockLogs.length,
  ]);

  const canManageTargets =
    !activeUser || activeUser.role === 'Executive' || activeUser.role === 'Admin';

  const handleMainYearChange = (newMainYr) => {
    setReportMainYear(newMainYr);
  };

  const getSalesByYear = (row, yr) => {
    if (!row) return 0;
    if (yr === '2026') return row.y2026;
    if (yr === '2025') return row.y2025;
    if (yr === '2024') return row.y2024;
    return row.y2026;
  };

  const salesSeries = reportsData?.salesSeries || [];
  const activeTargets = reportsData?.monthlyTargets || monthlyTargets;
  const reportDocs = reportsData?.documents || documents;
  const reportLogs = reportsData?.stockMovements || stockLogs;
  const reportCustomers = reportsData?.customers || customers;
  const baseInventoryRows = reportsData?.inventoryReorderRows || null;

  const getTargetVal = (monthName, yr) => {
    return activeTargets?.targetsByYear?.[yr]?.[monthName] ?? 100000;
  };

  if (!reportsData && salesSeries.length === 0) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2.5 text-xs font-bold text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>กำลังดึงข้อมูลรายงานธุรกิจทั้ง 6 หมวดจากฐานข้อมูล...</span>
      </div>
    );
  }

  const reportTabs = [
    { id: 'yoy_compare', label: 'เปรียบเทียบยอดขาย', icon: BarChart3 },
    { id: 'sales_vat', label: 'ยอดขายและภาษี (VAT)', icon: TrendingUp },
    { id: 'stock_movement', label: 'ความเคลื่อนไหวสต็อก', icon: History },
    { id: 'inventory_reorder', label: 'สต็อก & สั่งซื้อเพิ่ม', icon: Boxes },
    { id: 'customer_billing', label: 'ยอดซื้อลูกค้า & ค้างชำระ', icon: Building2 },
    { id: 'void_audit', label: 'ประวัติยกเลิกบิล', icon: RotateCcw },
  ];

  // รวบรวมรายการปี เดือน และวันที่ที่มีในฐานข้อมูลจริงเพื่อใช้ใน Dropdown กรองข้อมูลแบบเชื่อมโยงกัน (ปี -> เดือน -> วันที่)
  const rawMonths =
    reportsData?.availableMonths ||
    Array.from(
      new Set([
        'พ.ย. 2026',
        'ต.ค. 2026',
        'ก.ย. 2026',
        ...reportDocs
          .map((d) => (d.date ? d.date.split(' ').slice(1).join(' ') : ''))
          .filter(Boolean),
      ])
    );
  const rawDates =
    reportsData?.availableDates ||
    Array.from(
      new Set([
        ...reportDocs.map((d) => d.date),
        ...reportLogs.map((l) => l.date),
        ...inventory.map((i) => i.updatedDate).filter(Boolean),
      ])
    );

  const availableYears = [
    'ALL',
    ...Array.from(
      new Set([
        '2026',
        '2025',
        '2024',
        ...rawDates
          .map((d) => (d ? String(d).trim().split(' ').pop() : ''))
          .filter((y) => /^\d{4}$/.test(y)),
      ])
    ).sort((a, b) => Number(b) - Number(a)),
  ];

  const availableMonths =
    activeReport === 'yoy_compare'
      ? ['ALL', ...salesSeries.map((m) => m.name)]
      : ['ALL', ...rawMonths.filter((m) => yearFilter === 'ALL' || m.includes(yearFilter))];

  const availableDates = [
    'ALL',
    ...rawDates.filter(
      (d) =>
        (yearFilter === 'ALL' || (d && d.includes(yearFilter))) &&
        (monthFilter === 'ALL' || (d && d.includes(monthFilter)))
    ),
  ];

  const matchesDateAndMonth = (dateStr) => {
    if (!dateStr) return true;
    const matchYear = yearFilter === 'ALL' || dateStr.includes(yearFilter);
    const matchMonth = monthFilter === 'ALL' || dateStr.includes(monthFilter);
    const matchDate = dateFilter === 'ALL' || dateStr === dateFilter;
    return matchYear && matchMonth && matchDate;
  };

  // ============================================================================
  // 1. ข้อมูลรายงานเปรียบเทียบยอดขาย (เลือกข้อมูลได้ครบทั้ง 5 โหมด + เลือกเดือน/ปีเทียบเองได้อิสระ)
  // ============================================================================
  const prevYearForMain = reportMainYear === '2026' ? '2025' : '2024';
  const nextYearForMain = reportMainYear === '2024' ? '2025' : '2026';
  const customTargetRow =
    compareBasis === 'custom' && customCompareMonth !== 'SAME'
      ? salesSeries.find((s) => s.name === customCompareMonth) || null
      : null;

  const basisLabelMap = {
    prev_year: `เดือนเดียวกันปีก่อนหน้า (ปี ${prevYearForMain})`,
    next_year: `เดือนเดียวกันปีถัดไป (ปี ${nextYearForMain})`,
    mom: `เดือนก่อนหน้า (ปี ${reportMainYear})`,
    target: `เป้าหมายยอดขายปี ${reportMainYear}`,
    custom: customTargetRow
      ? `เดือน ${customCompareMonth} ปี ${reportCompareYear}`
      : `เดือนเดียวกันปี ${reportCompareYear}`,
  };

  const yoyReportRows = salesSeries
    .map((m, idx) => {
      const mainYearVal = getSalesByYear(m, reportMainYear);
      const prevMonthVal =
        idx > 0
          ? getSalesByYear(salesSeries[idx - 1], reportMainYear)
          : getSalesByYear(m, prevYearForMain);

      let compareVal = getSalesByYear(m, prevYearForMain);
      if (compareBasis === 'prev_year') {
        compareVal = getSalesByYear(m, prevYearForMain);
      } else if (compareBasis === 'next_year') {
        compareVal = getSalesByYear(m, nextYearForMain);
      } else if (compareBasis === 'mom') {
        compareVal = prevMonthVal;
      } else if (compareBasis === 'target') {
        compareVal = getTargetVal(m.name, reportMainYear);
      } else if (compareBasis === 'custom') {
        compareVal = customTargetRow
          ? getSalesByYear(customTargetRow, reportCompareYear)
          : getSalesByYear(m, reportCompareYear);
      }

      const diffAmount = mainYearVal - compareVal;
      const growthPct = ((diffAmount / (compareVal || 1)) * 100).toFixed(1);
      return {
        month: m.name,
        thisYear: mainYearVal,
        compareVal,
        diffAmount,
        growthPct: Number(growthPct),
      };
    })
    .filter((r) => {
      if (monthFilter === 'ALL') return true;
      return monthFilter.startsWith(r.month);
    });

  const totalThisYearYoY = yoyReportRows.reduce((s, r) => s + r.thisYear, 0);
  const totalLastYearYoY = yoyReportRows.reduce((s, r) => s + r.compareVal, 0);
  const totalDiffYoY = totalThisYearYoY - totalLastYearYoY;
  const totalGrowthPctYoY = (
    ((totalThisYearYoY - totalLastYearYoY) / (totalLastYearYoY || 1)) *
    100
  ).toFixed(1);

  // ============================================================================
  // 2. ข้อมูลรายงานสรุปยอดขายและภาษีขาย (ดึงจากตาราง documents ในฐานข้อมูล)
  // ============================================================================
  const validSalesDocs = reportDocs.filter(
    (d) =>
      d.status !== 'ยกเลิก' &&
      d.docTypeCode !== 'QT' &&
      (vatFilter === 'ALL' || d.vatCondition === vatFilter) &&
      matchesDateAndMonth(d.date)
  );
  const totalSalesBeforeVat = validSalesDocs.reduce((s, d) => s + Number(d.subtotal || 0), 0);
  const totalVatAmount = validSalesDocs.reduce((s, d) => s + Number(d.vatAmount || 0), 0);
  const totalSalesNet = validSalesDocs.reduce((s, d) => s + Number(d.amount || 0), 0);

  // ============================================================================
  // 3. ข้อมูลรายงานความเคลื่อนไหวสต็อก 3 มุมมอง (รับผลคำนวณและแบ่งหน้าจาก Backend 100%)
  // ============================================================================
  const THAI_MONTH_NAMES = [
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

  const ledgerMonthLabel =
    stockLedgerState?.periodLabel ||
    (stockLedgerMonth === 'ALL'
      ? `ทั้งปี ${stockLedgerYear}`
      : `${stockLedgerMonth} ${stockLedgerYear}`);
  const ledgerPrevMonthLabel = stockLedgerState?.prevPeriodLabel || `ปี ${Number(stockLedgerYear) - 1}`;
  const ledgerStartTag = stockLedgerState?.startTag || (stockLedgerMonth === 'ALL' ? 'ต้นปี' : 'ต้นเดือน');
  const ledgerEndTag = stockLedgerState?.endTag || (stockLedgerMonth === 'ALL' ? 'สิ้นปี' : 'สิ้นเดือน');

  const pagedLedgerItems = stockLedgerState?.items || [];
  const totalLedgerItems = stockLedgerState?.total ?? 0;
  const skuOptionsList = stockLedgerState?.skuOptions || [];
  const activeCardSku = stockLedgerState?.card || null;

  const totalLedgerOpening = stockLedgerState?.summary?.totalOpening ?? 0;
  const totalLedgerIn = stockLedgerState?.summary?.totalIn ?? 0;
  const totalLedgerOut = stockLedgerState?.summary?.totalOut ?? 0;
  const totalLedgerClosing = stockLedgerState?.summary?.totalClosing ?? 0;

  const filteredLogs = pagedLogsState?.items || [];
  const totalFilteredLogsCount = pagedLogsState?.total ?? 0;
  const totalStockInQty = pagedLogsState?.totalInQty ?? 0;
  const totalStockOutQty = pagedLogsState?.totalOutQty ?? 0;

  // ============================================================================
  // 4. ข้อมูลรายงานสต็อก & สั่งซื้อเพิ่ม (ดึงจากตาราง products ในฐานข้อมูล)
  // ============================================================================
  const inventoryReportRows = (
    baseInventoryRows ||
    inventory.map((item) => {
      const status = getInventoryStatus(item.stock, item.min);
      const recommendedOrder =
        item.stock <= item.min ? Math.max(item.min * 2 - item.stock, 10) : 0;
      const totalValue = item.stock * item.price;
      return {
        ...item,
        updatedDate: item.updatedDate || '14 พ.ย. 2026',
        status,
        recommendedOrder,
        totalValue,
      };
    })
  ).filter((item) => {
    if (!matchesDateAndMonth(item.updatedDate)) return false;
    return stockFilter === 'LOW_ONLY' ? item.status !== 'ปกติ' : true;
  });

  const totalInventoryVal = inventoryReportRows.reduce((s, i) => s + i.totalValue, 0);
  const lowStockCount = inventoryReportRows.filter((i) => i.status !== 'ปกติ').length;

  // ============================================================================
  // 5. ข้อมูลรายงานยอดซื้อแยกตามลูกค้า & ค้างชำระ (เชื่อม customers + documents)
  // ============================================================================
  const customerBillingRows = reportCustomers.map((c) => {
    const custDocs = reportDocs.filter(
      (d) =>
        d.customerId === c.id &&
        d.status !== 'ยกเลิก' &&
        matchesDateAndMonth(d.date)
    );
    const pendingAmount = custDocs
      .filter(
        (d) =>
          d.status === 'รอชำระเงิน (ก่อนส่งของ)' ||
          d.status === 'รอจัดส่ง (เครดิตส่งของก่อน)' ||
          d.status === 'รอจัดส่ง' ||
          d.status === 'จัดส่งแล้ว / รอชำระเงิน'
      )
      .reduce((s, d) => s + Number(d.amount || 0), 0);
    const paidAmount = custDocs
      .filter(
        (d) =>
          d.status === 'เสร็จสิ้น' ||
          d.status === 'ชำระเงินแล้ว / รอคลังจัดส่ง'
      )
      .reduce((s, d) => s + Number(d.amount || 0), 0);
    const latestDocDate = custDocs[0]?.date || '-';
    return {
      ...c,
      latestDocDate,
      docCount: custDocs.length,
      pendingAmount,
      paidAmount,
      totalPurchased: pendingAmount + paidAmount,
    };
  });

  const totalPendingAllCustomers = customerBillingRows.reduce((s, c) => s + c.pendingAmount, 0);
  const totalPaidAllCustomers = customerBillingRows.reduce((s, c) => s + c.paidAmount, 0);

  // ============================================================================
  // 6. ข้อมูลรายงานประวัติยกเลิกบิล (Void) & เคลม (เชื่อม documents + products)
  // ============================================================================
  const voidedDocs = reportDocs.filter(
    (d) => d.status === 'ยกเลิก' && matchesDateAndMonth(d.date)
  );
  const totalVoidedAmount = voidedDocs.reduce((s, d) => s + Number(d.amount || 0), 0);
  const totalDamagedItems =
    reportsData?.totalDamagedItems ??
    inventory.reduce((s, i) => s + (i.damaged || 0), 0);

  // ============================================================================
  // ฟังก์ชันดาวน์โหลด Excel (.csv) เชื่อมต่อตรงกับ Backend API /api/reports/export
  // ============================================================================
  const handleDownloadCurrentReport = async () => {
    if (onExportReportCsv) {
      setIsExporting(true);
      try {
        const downloadedName = await onExportReportCsv({
          report_type: activeReport,
          year_filter: yearFilter,
          month_filter: monthFilter,
          date_filter: dateFilter,
          main_year: reportMainYear,
          compare_year: reportCompareYear,
          compare_basis: compareBasis,
          custom_month: compareBasis === 'custom' ? customCompareMonth : '',
          vat_filter: vatFilter,
          log_filter: logFilter,
          stock_filter: stockFilter,
          stock_view_mode: stockViewMode,
          stock_year: stockLedgerYear,
          stock_month: stockLedgerMonth,
          sku_id: activeCardSku?.id || '',
        });
        if (onNotify) {
          onNotify('ส่งออกไฟล์รายงานสำเร็จ', downloadedName);
        }
        return;
      } catch (err) {
        if (onNotify) {
          onNotify('ส่งออกรายงานไม่สำเร็จ', err.message, 'error');
        }
      } finally {
        setIsExporting(false);
      }
    }
    if (activeReport === 'yoy_compare') {
      const headers = [
        'เดือน',
        `ฐานเปรียบเทียบ: ${basisLabelMap[compareBasis]} (บาท)`,
        `ยอดขายจริงปี ${reportMainYear} (บาท)`,
        'ผลต่าง เพิ่ม/ลด (บาท)',
        'อัตราการเปลี่ยนแปลง (%)',
      ];
      const rows = yoyReportRows.map((r) => [
        r.month,
        r.compareVal,
        r.thisYear,
        r.diffAmount >= 0 ? `+${r.diffAmount}` : r.diffAmount,
        `${r.growthPct >= 0 ? '+' : ''}${r.growthPct}%`,
      ]);
      rows.push([
        'รวมตามเงื่อนไขที่เลือก',
        totalLastYearYoY,
        totalThisYearYoY,
        totalDiffYoY >= 0 ? `+${totalDiffYoY}` : totalDiffYoY,
        `${totalGrowthPctYoY >= 0 ? '+' : ''}${totalGrowthPctYoY}%`,
      ]);
      exportToExcelCSV(
        `1_รายงานเปรียบเทียบยอดขาย_ปี${reportMainYear}_${compareBasis}`,
        headers,
        rows
      );
    } else if (activeReport === 'sales_vat') {
      const headers = [
        'เลขที่เอกสาร',
        'วันที่',
        'ขั้นตอนเอกสาร',
        'ชื่อลูกค้า',
        'เลขผู้เสียภาษี',
        'เงื่อนไขภาษี',
        'มูลค่าสินค้า (บาท)',
        'ภาษีมูลค่าเพิ่ม 7% (บาท)',
        'ยอดรวมสุทธิ (บาท)',
        'สถานะ',
      ];
      const rows = validSalesDocs.map((d) => [
        d.id,
        d.date,
        d.type,
        d.customer,
        d.taxId || '-',
        getVatConditionLabel(d.vatCondition),
        d.subtotal.toFixed(2),
        d.vatAmount.toFixed(2),
        d.amount.toFixed(2),
        d.status,
      ]);
      rows.push([
        'รวมทั้งสิ้น',
        '',
        `${validSalesDocs.length} รายการ`,
        '',
        '',
        '',
        totalSalesBeforeVat.toFixed(2),
        totalVatAmount.toFixed(2),
        totalSalesNet.toFixed(2),
        '',
      ]);
      exportToExcelCSV('2_รายงานสรุปยอดขายและภาษีขาย_Mangkang', headers, rows);
    } else if (activeReport === 'stock_movement') {
      const headers = [
        'วันที่',
        'เวลา',
        'ประเภทรายการ',
        'รหัสสินค้า (SKU)',
        'ชื่อสินค้า',
        'จำนวนเปลี่ยนแปลง',
        'เหตุผล / รายละเอียด',
        'ผู้เช็คสต็อก / ผู้ทำรายการ',
        'เอกสารอ้างอิง',
      ];
      const rows = filteredLogs.map((l) => [
        l.date,
        l.time || '-',
        l.type,
        l.sku,
        l.productName,
        l.qty > 0 ? `+${l.qty}` : l.qty,
        l.note || '-',
        l.actor,
        l.ref,
      ]);
      rows.push([
        'สรุปยอดรวม',
        '',
        `รับเข้า +${totalStockInQty} / จ่ายออก -${totalStockOutQty}`,
        '',
        '',
        totalStockInQty - totalStockOutQty,
        '',
        '',
        '',
      ]);
      exportToExcelCSV('3_รายงานความเคลื่อนไหวสต็อก_Mangkang', headers, rows);
    } else if (activeReport === 'inventory_reorder') {
      const headers = [
        'รหัสสินค้า (SKU)',
        'ชื่อสินค้า',
        'หมวดหมู่',
        'วันที่อัปเดตล่าสุด',
        'คงเหลือปัจจุบัน',
        'จุดสั่งซื้อขั้นต่ำ (Min)',
        'สถานะสต็อก',
        'จำนวนแนะนำให้สั่งซื้อเพิ่ม',
        'มูลค่าคงคลังรวม (บาท)',
      ];
      const rows = inventoryReportRows.map((i) => [
        i.id,
        i.name,
        i.category,
        i.updatedDate,
        i.stock,
        i.min,
        i.status,
        i.recommendedOrder,
        i.totalValue,
      ]);
      rows.push([
        'รวมมูลค่าทั้งสิ้น',
        `${inventoryReportRows.length} รายการ`,
        '',
        '',
        '',
        '',
        `ต้องสั่งซื้อ ${lowStockCount} รายการ`,
        '',
        totalInventoryVal,
      ]);
      exportToExcelCSV('4_รายงานสต็อกและรายการสั่งซื้อเพิ่ม_Mangkang', headers, rows);
    } else if (activeReport === 'customer_billing') {
      const headers = [
        'รหัสลูกค้า',
        'ชื่อบริษัท / หน่วยงาน',
        'เลขผู้เสียภาษี',
        'รูปแบบภาษี',
        'วันที่บิลล่าสุด',
        'จำนวนบิล',
        'ยอดรอชำระเงิน (สเต็ป 2-3)',
        'ยอดชำระเสร็จสิ้นแล้ว (สเต็ป 4)',
        'ยอดซื้อรวมทั้งหมด (บาท)',
      ];
      const rows = customerBillingRows.map((c) => [
        c.id,
        c.name,
        c.taxId,
        getVatConditionLabel(c.vatCondition),
        c.latestDocDate,
        c.docCount,
        c.pendingAmount.toFixed(2),
        c.paidAmount.toFixed(2),
        c.totalPurchased.toFixed(2),
      ]);
      rows.push([
        'รวมทุกบัญชีลูกค้า',
        '',
        '',
        '',
        '',
        '',
        totalPendingAllCustomers.toFixed(2),
        totalPaidAllCustomers.toFixed(2),
        (totalPendingAllCustomers + totalPaidAllCustomers).toFixed(2),
      ]);
      exportToExcelCSV('5_รายงานยอดซื้อลูกค้าและค้างชำระ_Mangkang', headers, rows);
    } else if (activeReport === 'void_audit') {
      const headers = [
        'เลขที่เอกสารที่ยกเลิก',
        'วันที่ยกเลิก',
        'ประเภทเอกสารเดิม',
        'ลูกค้า',
        'ยอดเงินที่ยกเลิก (บาท)',
        'จำนวนสต็อกที่ดึงคืน',
        'สาเหตุการยกเลิก (Void Reason)',
        'ผู้ทำรายการ',
      ];
      const rows = voidedDocs.map((d) => [
        d.id,
        d.date,
        d.type,
        d.customer,
        d.amount.toFixed(2),
        d.items?.reduce((s, i) => s + i.qty, 0) || 0,
        d.voidReason || 'ยกเลิกเอกสาร',
        d.createdBy,
      ]);
      rows.push([
        'รวมยอดยกเลิก',
        `${voidedDocs.length} บิล`,
        '',
        '',
        totalVoidedAmount.toFixed(2),
        '',
        '',
        '',
      ]);
      exportToExcelCSV('6_รายงานตรวจสอบการยกเลิกบิล_VoidAudit', headers, rows);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-500">
      {/* Unified Report Container: แท็บเลือกหัวข้อด้านบน + แถบตัวกรองและปุ่ม Export จัดเรียงเป็นระเบียบในแถวเดียว */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* แถวที่ 1: Underline Tabs สำหรับเลือกประเภทรายงาน (เรียงแถวเดียว ไม่ตกบรรทัด) */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
          {reportTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeReport === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveReport(tab.id);
                  setYearFilter('ALL');
                  setMonthFilter('ALL');
                  setDateFilter('ALL');
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-2 pb-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* แถวที่ 2: แถบควบคุม */}
        {activeReport === 'yoy_compare' ? (
          <div className="px-6 py-3.5 bg-slate-50/60 space-y-3">
            {/* บรรทัดที่ 1: ฝั่งซ้าย = เลือกปีและเดือนของข้อมูลหลักอยู่ติดกัน | ฝั่งขวา = ปุ่มตั้งค่าเป้าหมาย + Export Excel อยู่ในกรอบเสมอ */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-xl border border-slate-200 shadow-xs">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-500">ดูยอดขาย:</span>
                  <select
                    value={reportMainYear}
                    onChange={(e) => handleMainYearChange(e.target.value)}
                    className="bg-transparent text-xs font-extrabold text-indigo-700 focus:outline-none cursor-pointer"
                  >
                    <option value="2026">ปี 2026</option>
                    <option value="2025">ปี 2025</option>
                    <option value="2024">ปี 2024</option>
                  </select>
                  <span className="text-slate-300">|</span>
                  <span className="text-xs font-bold text-slate-500">เดือน:</span>
                  <select
                    value={monthFilter}
                    onChange={(e) => {
                      setMonthFilter(e.target.value);
                      setDateFilter('ALL');
                      setCurrentPage(1);
                    }}
                    className="bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {m === 'ALL' ? 'ทุกเดือน' : m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {canManageTargets && (
                  <button
                    type="button"
                    onClick={() => setTargetModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-extrabold hover:bg-indigo-100 transition-colors shrink-0"
                  >
                    <Target className="w-3.5 h-3.5" /> ตั้งค่าเป้าหมาย
                  </button>
                )}

                <button
                  onClick={handleDownloadCurrentReport}
                  disabled={isExporting}
                  className="flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm shrink-0 disabled:opacity-60"
                >
                  {isExporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isExporting ? 'กำลังส่งออก...' : 'Export Excel'}</span>
                </button>
              </div>
            </div>

            {/* บรรทัดที่ 2: โหมดเปรียบเทียบครบ 5 แบบ + ช่องเลือกเดือน/ปีที่จะนำมาเทียบ (เมื่อเลือกโหมดกำหนดเอง) */}
            <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-slate-200/70">
              <span className="text-xs font-bold text-slate-500 mr-0.5">รูปแบบการเปรียบเทียบ:</span>
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                {[
                  { id: 'prev_year', label: 'เทียบปีก่อนหน้า' },
                  { id: 'next_year', label: 'เทียบปีถัดไป' },
                  { id: 'mom', label: 'เทียบเดือนก่อนหน้า' },
                  { id: 'target', label: 'เทียบเป้าหมาย' },
                  { id: 'custom', label: 'เลือกเดือน/ปีเทียบเอง' },
                ].map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setCompareBasis(b.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                      compareBasis === b.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {compareBasis === 'custom' && (
                <div className="inline-flex items-center gap-2 bg-indigo-50/70 px-3.5 py-1.5 rounded-xl border border-indigo-200">
                  <span className="text-xs font-bold text-indigo-700">เทียบกับ:</span>
                  <select
                    value={customCompareMonth}
                    onChange={(e) => setCustomCompareMonth(e.target.value)}
                    className="bg-transparent text-xs font-extrabold text-indigo-900 focus:outline-none cursor-pointer"
                  >
                    <option value="SAME">เดือนเดียวกัน</option>
                    {salesSeries.map((m) => (
                      <option key={m.name} value={m.name}>
                        เดือน {m.name}
                      </option>
                    ))}
                  </select>
                  <span className="text-indigo-300">|</span>
                  <select
                    value={reportCompareYear}
                    onChange={(e) => setReportCompareYear(e.target.value)}
                    className="bg-transparent text-xs font-extrabold text-indigo-900 focus:outline-none cursor-pointer"
                  >
                    <option value="2026">ปี 2026</option>
                    <option value="2025">ปี 2025</option>
                    <option value="2024">ปี 2024</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        ) : activeReport === 'stock_movement' ? (
          <div className="px-6 py-3.5 bg-slate-50/60 space-y-3">
            {/* บรรทัดที่ 1: ปุ่มสลับ 3 มุมมอง (สรุปรายเดือนยอดยกมา / สต็อกการ์ดรายสินค้า / Log รวม) + ตัวเลือกงวดเดือน + Export Excel */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                {[
                  { id: 'summary', label: 'สรุปรายเดือน (ยอดยกมา-คงเหลือ)' },
                  { id: 'card', label: 'สต็อกการ์ดรายสินค้า' },
                  { id: 'logs', label: 'ประวัติ Log รวม' },
                ].map((vm) => (
                  <button
                    key={vm.id}
                    onClick={() => {
                      setStockViewMode(vm.id);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                      stockViewMode === vm.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {vm.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {stockViewMode === 'logs' ? (
                  <div className="inline-flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shrink-0">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-500">ปี:</span>
                    <select
                      value={yearFilter}
                      onChange={(e) => {
                        setYearFilter(e.target.value);
                        setMonthFilter('ALL');
                        setDateFilter('ALL');
                        setCurrentPage(1);
                      }}
                      className="bg-transparent text-xs font-extrabold text-indigo-700 focus:outline-none cursor-pointer"
                    >
                      {availableYears.map((y) => (
                        <option key={y} value={y}>
                          {y === 'ALL' ? 'ทุกปี' : `ปี ${y}`}
                        </option>
                      ))}
                    </select>
                    <span className="text-slate-300">|</span>
                    <span className="text-xs font-bold text-slate-500">เดือน:</span>
                    <select
                      value={monthFilter}
                      onChange={(e) => {
                        setMonthFilter(e.target.value);
                        setDateFilter('ALL');
                        setCurrentPage(1);
                      }}
                      className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                    >
                      {availableMonths.map((m) => (
                        <option key={m} value={m}>
                          {m === 'ALL' ? 'ทุกเดือน' : m}
                        </option>
                      ))}
                    </select>
                    <span className="text-slate-300">|</span>
                    <span className="text-xs font-bold text-slate-500">วันที่:</span>
                    <select
                      value={dateFilter}
                      onChange={(e) => {
                        setDateFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                    >
                      {availableDates.map((d) => (
                        <option key={d} value={d}>
                          {d === 'ALL' ? 'ทุกวันที่' : d}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-xl border border-slate-200 shrink-0">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-500">ประจำงวด:</span>
                    <select
                      value={stockLedgerYear}
                      onChange={(e) => {
                        setStockLedgerYear(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="bg-transparent text-xs font-extrabold text-indigo-700 focus:outline-none cursor-pointer"
                    >
                      <option value="2026">ปี 2026</option>
                      <option value="2025">ปี 2025</option>
                      <option value="2024">ปี 2024</option>
                    </select>
                    <span className="text-slate-300">|</span>
                    <span className="text-xs font-bold text-slate-500">เดือน:</span>
                    <select
                      value={stockLedgerMonth}
                      onChange={(e) => {
                        setStockLedgerMonth(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">ทุกเดือน (ทั้งปี)</option>
                      {THAI_MONTH_NAMES.map((mName) => (
                        <option key={mName} value={mName}>
                          เดือน {mName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  onClick={handleDownloadCurrentReport}
                  disabled={isExporting}
                  className="flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm shrink-0 disabled:opacity-60"
                >
                  {isExporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isExporting ? 'กำลังส่งออก...' : 'Export Excel'}</span>
                </button>
              </div>
            </div>

            {/* บรรทัดที่ 2 (เฉพาะโหมดสต็อกการ์ด หรือ โหมด Log รวม) */}
            {stockViewMode === 'card' && activeCardSku && (
              <div className="flex items-center justify-between gap-2 flex-wrap pt-2.5 border-t border-slate-200/70">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setStockViewMode('summary');
                      setCurrentPage(1);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับตารางสรุปรวม
                  </button>
                  <div className="inline-flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-xl border border-indigo-200">
                    <ClipboardList className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-500">เลือกสินค้า:</span>
                    <select
                      value={activeCardSku.id}
                      onChange={(e) => setSelectedStockSku(e.target.value)}
                      className="bg-transparent text-xs font-extrabold text-indigo-800 focus:outline-none cursor-pointer"
                    >
                      {skuOptionsList.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.id} — {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  ยอดยกมาจาก <b>{ledgerPrevMonthLabel}</b> ➔ สิ้นเดือน <b>{ledgerMonthLabel}</b>
                </span>
              </div>
            )}

            {stockViewMode === 'logs' && (
              <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-slate-200/70">
                <span className="text-xs font-bold text-slate-500">ประเภทความเคลื่อนไหว:</span>
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                  {[
                    { id: 'ALL', label: 'ทุกรายการ' },
                    { id: 'IN', label: 'รับเข้าคลัง' },
                    { id: 'OUT', label: 'ตัดสต็อกขาย' },
                    { id: 'VOID', label: 'ดึงคืน (Void)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => {
                        setLogFilter(f.id);
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        logFilter === f.id
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-6 py-3.5 bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* ฝั่งซ้าย: ตัวกรองย่อยตามประเภทรายงานที่เปิดอยู่ */}
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              {activeReport === 'sales_vat' && (
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                  {[
                    { id: 'ALL', label: 'ทุกประเภทภาษี' },
                    { id: 'vat_out', label: 'VAT นอก (7%)' },
                    { id: 'vat_in', label: 'VAT ใน (7%)' },
                    { id: 'no_vat', label: 'ไม่มี VAT' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setVatFilter(f.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        vatFilter === f.id
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              {activeReport === 'stock_movement' && (
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                  {[
                    { id: 'ALL', label: 'ทุกรายการ' },
                    { id: 'IN', label: 'รับเข้าคลัง' },
                    { id: 'OUT', label: 'ตัดสต็อกขาย' },
                    { id: 'VOID', label: 'ดึงคืน (Void)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setLogFilter(f.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        logFilter === f.id
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              {activeReport === 'inventory_reorder' && (
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                  {[
                    { id: 'ALL', label: 'สินค้าทั้งหมด' },
                    { id: 'LOW_ONLY', label: 'เฉพาะสินค้าใกล้หมด (ต้องสั่งซื้อ)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setStockFilter(f.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        stockFilter === f.id
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              {(activeReport === 'customer_billing' || activeReport === 'void_audit') && (
                <span className="text-xs font-semibold text-slate-500">
                  สามารถเลือกกรองข้อมูลตามปี เดือน และวันที่ทางด้านขวา
                </span>
              )}
            </div>

            {/* ฝั่งขวา: กรองตาม ปี | เดือน | วันที่ อยู่ในกรอบเดียวกัน + ปุ่ม Export Excel */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <div className="inline-flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shrink-0">
                <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="text-xs font-bold text-slate-500">ปี:</span>
                <select
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value);
                    setMonthFilter('ALL');
                    setDateFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className="bg-transparent text-xs font-extrabold text-indigo-700 focus:outline-none cursor-pointer"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y === 'ALL' ? 'ทุกปี' : `ปี ${y}`}
                    </option>
                  ))}
                </select>
                <span className="text-slate-300">|</span>
                <span className="text-xs font-bold text-slate-500">เดือน:</span>
                <select
                  value={monthFilter}
                  onChange={(e) => {
                    setMonthFilter(e.target.value);
                    setDateFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {m === 'ALL' ? 'ทุกเดือน' : m}
                    </option>
                  ))}
                </select>
                <span className="text-slate-300">|</span>
                <span className="text-xs font-bold text-slate-500">วันที่:</span>
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                >
                  {availableDates.map((d) => (
                    <option key={d} value={d}>
                      {d === 'ALL' ? 'ทุกวันที่' : d}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleDownloadCurrentReport}
                disabled={isExporting}
                className="flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm shrink-0 disabled:opacity-60"
              >
                {isExporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isExporting ? 'กำลังส่งออก...' : 'Export Excel'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          REPORT 1: เปรียบเทียบยอดขาย (ย้ายสรุปผลมาไว้เป็นการ์ดด้านบนตาราง และมี Pagination ด้านล่าง)
         ===================================================================== */}
      {activeReport === 'yoy_compare' && (() => {
        const pagedRows = yoyReportRows.slice(
          (currentPage - 1) * pageSize,
          currentPage * pageSize
        );
        return (
          <div className="space-y-4">
            {/* แถบแสดงที่มาของเป้าหมายอย่างชัดเจนเมื่อเลือกโหมด เทียบเป้าหมาย */}
            {compareBasis === 'target' && activeTargets && (
              <div className="px-4 py-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-indigo-900">
                <span>
                  <b>ที่มาของเป้าหมายปี {reportMainYear}:</b> {activeTargets.note}
                </span>
                <span className="text-[11px] text-indigo-700 font-semibold shrink-0">
                  กำหนดโดย: {activeTargets.updatedBy} • อัปเดต: {activeTargets.updatedAt}
                </span>
              </div>
            )}

            {/* การ์ดสรุปผลรวมด้านบนตาราง (แทนการวางไว้แถวล่างสุดของตาราง) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-semibold text-slate-400 block">
                  รวมฐานที่ใช้เทียบ ({basisLabelMap[compareBasis]})
                </span>
                <span className="text-xl font-extrabold text-slate-800 mt-1 block">
                  ฿{formatCurrency(totalLastYearYoY)}
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-indigo-200/80 shadow-sm">
                <span className="text-xs font-semibold text-indigo-600 block">
                  รวมยอดขายจริงปี {reportMainYear}
                </span>
                <span className="text-xl font-black text-indigo-700 mt-1 block">
                  ฿{formatCurrency(totalThisYearYoY)}
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-semibold text-slate-400 block">
                  สรุปผลต่างการเปรียบเทียบรวม
                </span>
                <span
                  className={`text-xl font-black mt-1 block ${
                    totalDiffYoY >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {totalGrowthPctYoY >= 0 ? `+${totalGrowthPctYoY}%` : `${totalGrowthPctYoY}%`} (
                  {totalDiffYoY >= 0
                    ? `+฿${formatCurrency(totalDiffYoY)}`
                    : `-฿${formatCurrency(Math.abs(totalDiffYoY))}`}
                  )
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                      <th className="p-4 font-semibold">เดือน</th>
                      <th className="p-4 font-semibold text-right">
                        {basisLabelMap[compareBasis]}
                      </th>
                      <th className="p-4 font-semibold text-right">
                        ยอดขายจริงปี {reportMainYear}
                      </th>
                      <th className="p-4 font-semibold text-right">ผลต่าง (เพิ่ม / ลด)</th>
                      <th className="p-4 font-semibold text-center">% เปลี่ยนแปลง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedRows.map((r) => (
                      <tr key={r.month} className="hover:bg-slate-50/60">
                        <td className="p-4 font-bold text-slate-900">{r.month}</td>
                        <td className="p-4 text-right text-slate-600 font-medium">
                          ฿{formatCurrency(r.compareVal)}
                        </td>
                        <td className="p-4 text-right font-extrabold text-slate-900">
                          ฿{formatCurrency(r.thisYear)}
                        </td>
                        <td
                          className={`p-4 text-right font-bold ${
                            r.diffAmount >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {r.diffAmount >= 0
                            ? `+฿${formatCurrency(r.diffAmount)}`
                            : `-฿${formatCurrency(Math.abs(r.diffAmount))}`}
                        </td>
                        <td className="p-4 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold ${
                              r.growthPct >= 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {r.growthPct >= 0 ? `+${r.growthPct}%` : `${r.growthPct}%`}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={currentPage}
                totalItems={yoyReportRows.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          REPORT 2: ยอดขายและภาษี (Sales & VAT Report)
         ===================================================================== */}
      {activeReport === 'sales_vat' && (() => {
        const pagedDocs = validSalesDocs.slice(
          (currentPage - 1) * pageSize,
          currentPage * pageSize
        );
        return (
          <div className="space-y-4">
            {/* การ์ดสรุปผลรวมด้านบนตาราง */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-semibold text-slate-400 block">
                  รวมมูลค่าก่อนภาษี ({validSalesDocs.length} บิล)
                </span>
                <span className="text-xl font-extrabold text-slate-800 mt-1 block">
                  ฿{formatCurrency(totalSalesBeforeVat)}
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-indigo-200/80 shadow-sm">
                <span className="text-xs font-semibold text-indigo-600 block">
                  รวมภาษีขาย (VAT 7%)
                </span>
                <span className="text-xl font-extrabold text-indigo-600 mt-1 block">
                  ฿{formatCurrency(totalVatAmount)}
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-sm">
                <span className="text-xs font-semibold text-emerald-600 block">
                  รวมยอดขายสุทธิทั้งสิ้น
                </span>
                <span className="text-xl font-black text-emerald-600 mt-1 block">
                  ฿{formatCurrency(totalSalesNet)}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                      <th className="p-4 font-semibold">เลขที่เอกสาร</th>
                      <th className="p-4 font-semibold">วันที่</th>
                      <th className="p-4 font-semibold">ลูกค้า</th>
                      <th className="p-4 font-semibold">เลขผู้เสียภาษี</th>
                      <th className="p-4 font-semibold text-center">รูปแบบภาษี</th>
                      <th className="p-4 font-semibold text-right">ก่อนภาษี</th>
                      <th className="p-4 font-semibold text-right">VAT 7%</th>
                      <th className="p-4 font-semibold text-right">ยอดสุทธิ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedDocs.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/60">
                        <td className="p-4 font-bold text-slate-900">{d.id}</td>
                        <td className="p-4 text-slate-500">{d.date}</td>
                        <td className="p-4 font-semibold text-slate-800">{d.customer}</td>
                        <td className="p-4 font-mono text-slate-600">{d.taxId}</td>
                        <td className="p-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold border ${getVatConditionStyle(
                              d.vatCondition
                            )}`}
                          >
                            {getVatConditionLabel(d.vatCondition)}
                          </span>
                        </td>
                        <td className="p-4 text-right text-slate-700">
                          ฿{formatCurrency(d.subtotal)}
                        </td>
                        <td className="p-4 text-right text-indigo-600 font-semibold">
                          ฿{formatCurrency(d.vatAmount)}
                        </td>
                        <td className="p-4 text-right font-bold text-slate-900">
                          ฿{formatCurrency(d.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={currentPage}
                totalItems={validSalesDocs.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          REPORT 3: ความเคลื่อนไหวสต็อก (3 มุมมอง: สรุปรายเดือนยอดยกมา / สต็อกการ์ดรายสินค้า / Log รวม)
         ===================================================================== */}
      {activeReport === 'stock_movement' && (() => {
        if (stockViewMode === 'summary') {
          return (
            <div className="space-y-4">
              {stockLedgerLoading && pagedLedgerItems.length === 0 && (
                <div className="p-8 bg-white rounded-2xl border border-slate-100 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>กำลังดึงสรุปยอดสต็อกจากฐานข้อมูล (monthly_stock_balances)...</span>
                </div>
              )}
              {/* การ์ดสรุป 4 ช่อง: ยอดยกมาต้นเดือน / รับเข้า / จ่ายออก / คงเหลือสิ้นเดือน */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-blue-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-blue-600 block">
                    รวมยอดยกมาจาก {ledgerPrevMonthLabel}
                  </span>
                  <span className="text-xl font-black text-blue-700 mt-1 block">
                    {formatCurrency(totalLedgerOpening)} หน่วย
                  </span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-emerald-600 block">
                    รวมรับเข้า / คืนสต็อกในงวด {ledgerMonthLabel}
                  </span>
                  <span className="text-xl font-black text-emerald-600 mt-1 block">
                    +{formatCurrency(totalLedgerIn)} หน่วย
                  </span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-rose-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-rose-600 block">
                    รวมจ่ายออก / ตัดขายในงวด {ledgerMonthLabel}
                  </span>
                  <span className="text-xl font-black text-rose-600 mt-1 block">
                    -{formatCurrency(totalLedgerOut)} หน่วย
                  </span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-indigo-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-indigo-600 block">
                    รวมยอดคงเหลือ{ledgerEndTag} {ledgerMonthLabel}
                  </span>
                  <span className="text-xl font-black text-indigo-700 mt-1 block">
                    {formatCurrency(totalLedgerClosing)} หน่วย
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    ดึงจากตาราง <b>monthly_stock_balances</b> (แบ่งหน้าฝั่ง Backend): <b>ยอดยกมาจาก {ledgerPrevMonthLabel}</b> + <b>รับเข้า</b> − <b>จ่ายออก</b> = <b>คงเหลือ ({ledgerMonthLabel})</b>
                  </span>
                  <span className="text-[11px] font-bold text-indigo-600">
                    คลิกที่รายการสินค้าเพื่อเปิดดูสต็อกการ์ดรายวัน
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                        <th className="p-4 font-semibold">รหัสสินค้า (SKU)</th>
                        <th className="p-4 font-semibold">ชื่อสินค้า / หมวดหมู่</th>
                        <th className="p-4 font-semibold text-right text-blue-700">
                          ยอดยกมา ({ledgerPrevMonthLabel})
                        </th>
                        <th className="p-4 font-semibold text-right text-emerald-700">
                          รับเข้า (+)
                        </th>
                        <th className="p-4 font-semibold text-right text-rose-700">
                          จ่ายออก (-)
                        </th>
                        <th className="p-4 font-semibold text-right text-indigo-700">
                          คงเหลือ ({ledgerMonthLabel})
                        </th>
                        <th className="p-4 font-semibold text-center">สต็อกการ์ด</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedLedgerItems.map((r) => (
                        <tr
                          key={r.id}
                          onClick={() => {
                            setSelectedStockSku(r.id);
                            setStockViewMode('card');
                          }}
                          className="hover:bg-indigo-50/40 cursor-pointer transition-colors"
                        >
                          <td className="p-4 font-bold text-indigo-600">{r.id}</td>
                          <td className="p-4">
                            <p className="font-bold text-slate-900">{r.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {r.category} • {r.movementCount > 0 ? `เคลื่อนไหว ${r.movementCount} ครั้ง` : 'ไม่มีรายการเคลื่อนไหวในงวดนี้'}
                            </p>
                          </td>
                          <td className="p-4 text-right font-bold text-blue-700 bg-blue-50/30">
                            {formatCurrency(r.openingQty)}{' '}
                            <span className="text-[11px] font-medium text-slate-400">{r.unit}</span>
                          </td>
                          <td className="p-4 text-right font-extrabold text-emerald-600">
                            {r.inQty > 0 ? `+${formatCurrency(r.inQty)}` : '-'}
                          </td>
                          <td className="p-4 text-right font-extrabold text-rose-600">
                            {r.outQty > 0 ? `-${formatCurrency(r.outQty)}` : '-'}
                          </td>
                          <td className="p-4 text-right font-black text-indigo-900 bg-indigo-50/30">
                            {formatCurrency(r.closingQty)}{' '}
                            <span className="text-[11px] font-medium text-slate-500">{r.unit}</span>
                          </td>
                          <td className="p-4 text-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100">
                              ดูรายวัน <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  currentPage={currentPage}
                  totalItems={totalLedgerItems}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  onPageSizeChange={setPageSize}
                />
              </div>
            </div>
          );
        }

        if (stockViewMode === 'card' && activeCardSku) {
          return (
            <div className="space-y-4">
              {/* การ์ดสรุป 4 ช่องสำหรับสินค้าที่เลือก */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-blue-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-blue-600 block">
                    ยอดยกมาจาก {ledgerPrevMonthLabel}
                  </span>
                  <span className="text-xl font-black text-blue-700 mt-1 block">
                    {formatCurrency(activeCardSku.openingQty)} {activeCardSku.unit}
                  </span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-emerald-600 block">
                    รับเข้า / คืนสต็อกในเดือน {ledgerMonthLabel}
                  </span>
                  <span className="text-xl font-black text-emerald-600 mt-1 block">
                    +{formatCurrency(activeCardSku.inQty)} {activeCardSku.unit}
                  </span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-rose-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-rose-600 block">
                    จ่ายออก / ตัดขายในเดือน {ledgerMonthLabel}
                  </span>
                  <span className="text-xl font-black text-rose-600 mt-1 block">
                    -{formatCurrency(activeCardSku.outQty)} {activeCardSku.unit}
                  </span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-indigo-200/80 shadow-sm">
                  <span className="text-xs font-semibold text-indigo-600 block">
                    ยอดคงเหลือสิ้นเดือน {ledgerMonthLabel}
                  </span>
                  <span className="text-xl font-black text-indigo-700 mt-1 block">
                    {formatCurrency(activeCardSku.closingQty)} {activeCardSku.unit}
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-900">
                      สต็อกการ์ด (Stock Card): {activeCardSku.id} — {activeCardSku.name}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      หมวดหมู่: {activeCardSku.category} • หน่วยนับ: {activeCardSku.unit} • แสดงยอดยกมาและยอดคงเหลือสะสมทีละรายการตั้งแต่ต้นเดือนจนถึงสิ้นเดือน {ledgerMonthLabel}
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                        <th className="p-4 font-semibold">วันที่ / เวลา</th>
                        <th className="p-4 font-semibold">ประเภทรายการ</th>
                        <th className="p-4 font-semibold">เอกสารอ้างอิง & เหตุผล</th>
                        <th className="p-4 font-semibold text-right text-emerald-700">รับเข้า (+)</th>
                        <th className="p-4 font-semibold text-right text-rose-700">จ่ายออก (-)</th>
                        <th className="p-4 font-semibold text-right text-indigo-700">
                          คงเหลือสะสม ({activeCardSku.unit})
                        </th>
                        <th className="p-4 font-semibold">ผู้ทำรายการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {/* แถวที่ 1: ยอดยกมาจากงวดก่อน */}
                      <tr className="bg-blue-50/60">
                        <td className="p-4 font-extrabold text-blue-800">{ledgerStartTag}</td>
                        <td className="p-4">
                          <span className="px-2.5 py-0.5 rounded-md font-extrabold bg-blue-100 text-blue-800">
                            ยอดยกมาจาก {ledgerPrevMonthLabel}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-blue-900">
                          ยอดคงเหลือยกยอดตั้งต้นเข้าสู่งวด {ledgerMonthLabel}
                        </td>
                        <td className="p-4 text-right text-slate-400">-</td>
                        <td className="p-4 text-right text-slate-400">-</td>
                        <td className="p-4 text-right font-black text-blue-800 text-sm">
                          {formatCurrency(activeCardSku.openingQty)}
                        </td>
                        <td className="p-4 text-slate-400">-</td>
                      </tr>

                      {/* แถวรายการเคลื่อนไหวจริงในเดือน (เรียงจากต้นเดือน -> สิ้นเดือน) */}
                      {activeCardSku.cardRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-400 font-medium">
                            ไม่มีรายการเคลื่อนไหวเข้า-ออกในเดือน {ledgerMonthLabel} (ยอดคงเหลือเท่ากับยอดยกมา)
                          </td>
                        </tr>
                      ) : (
                        activeCardSku.cardRows.map((cr) => (
                          <tr key={cr.id} className="hover:bg-slate-50/60">
                            <td className="p-4 text-slate-600 font-medium">
                              {cr.date} {cr.time ? `(${cr.time})` : ''}
                            </td>
                            <td className="p-4">
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold ${
                                  cr.type.includes('แก้ไข')
                                    ? 'bg-purple-100 text-purple-800'
                                    : cr.type.includes('คืน')
                                    ? 'bg-amber-100 text-amber-800'
                                    : cr.qty > 0
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-indigo-100 text-indigo-800'
                                }`}
                              >
                                {cr.type}
                              </span>
                            </td>
                            <td className="p-4 font-medium text-slate-700">
                              {cr.note || '-'}
                              {cr.ref && (
                                <span className="text-[11px] text-indigo-600 font-bold ml-1">
                                  [{cr.ref}]
                                </span>
                              )}
                            </td>
                            <td className="p-4 text-right font-extrabold text-emerald-600">
                              {cr.qtyIn > 0 ? `+${formatCurrency(cr.qtyIn)}` : '-'}
                            </td>
                            <td className="p-4 text-right font-extrabold text-rose-600">
                              {cr.qtyOut > 0 ? `-${formatCurrency(cr.qtyOut)}` : '-'}
                            </td>
                            <td className="p-4 text-right font-black text-slate-900">
                              {formatCurrency(cr.balanceAfter)}
                            </td>
                            <td className="p-4 text-slate-700 font-bold">{cr.actor}</td>
                          </tr>
                        ))
                      )}

                      {/* แถวสุดท้าย: ยอดคงเหลือสิ้นงวด */}
                      <tr className="bg-emerald-50/70 border-t-2 border-emerald-200">
                        <td className="p-4 font-extrabold text-emerald-900">{ledgerEndTag}</td>
                        <td className="p-4">
                          <span className="px-2.5 py-0.5 rounded-md font-extrabold bg-emerald-100 text-emerald-800">
                            ยอดคงเหลือ{ledgerEndTag} ({ledgerMonthLabel})
                          </span>
                        </td>
                        <td className="p-4 font-bold text-emerald-900">
                          รวมความเคลื่อนไหวในเดือนทั้งหมด {activeCardSku.movementCount} รายการ
                        </td>
                        <td className="p-4 text-right font-extrabold text-emerald-700">
                          +{formatCurrency(activeCardSku.inQty)}
                        </td>
                        <td className="p-4 text-right font-extrabold text-rose-700">
                          -{formatCurrency(activeCardSku.outQty)}
                        </td>
                        <td className="p-4 text-right font-black text-emerald-900 text-sm">
                          {formatCurrency(activeCardSku.closingQty)}
                        </td>
                        <td className="p-4 text-slate-400">-</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        }

        const pagedLogs = filteredLogs;
        return (
          <div className="space-y-4">
            {pagedLogsLoading && pagedLogs.length === 0 && (
              <div className="p-6 bg-white rounded-2xl border border-slate-100 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>กำลังดึงประวัติความเคลื่อนไหวสต็อกจาก Backend (หน้า {currentPage})...</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-sm">
                <span className="text-xs font-semibold text-emerald-600 block">
                  รวมยอดรับเข้าคลัง / ดึงสต็อกคืน (Void)
                </span>
                <span className="text-xl font-black text-emerald-600 mt-1 block">
                  +{totalStockInQty} หน่วย
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-rose-200/80 shadow-sm">
                <span className="text-xs font-semibold text-rose-600 block">
                  รวมยอดตัดสต็อกขาย / ของเสียเคลม
                </span>
                <span className="text-xl font-black text-rose-600 mt-1 block">
                  -{totalStockOutQty} หน่วย
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                      <th className="p-4 font-semibold">วันที่</th>
                      <th className="p-4 font-semibold">ประเภทรายการ</th>
                      <th className="p-4 font-semibold">รหัสสินค้า</th>
                      <th className="p-4 font-semibold">ชื่อสินค้า</th>
                      <th className="p-4 font-semibold text-center">จำนวน</th>
                      <th className="p-4 font-semibold">เหตุผล / รายละเอียด</th>
                      <th className="p-4 font-semibold">ผู้เช็คสต็อก / ผู้ทำรายการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/60">
                        <td className="p-4 text-slate-500">
                          {l.date} {l.time ? `(${l.time})` : ''}
                        </td>
                        <td className="p-4">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold ${
                              l.type.includes('แก้ไข')
                                ? 'bg-purple-100 text-purple-800'
                                : l.type.includes('คืน')
                                ? 'bg-amber-100 text-amber-800'
                                : l.qty > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {l.type}
                          </span>
                        </td>
                        <td className="p-4 font-bold text-indigo-600">{l.sku}</td>
                        <td className="p-4 font-semibold text-slate-800">{l.productName}</td>
                        <td
                          className={`p-4 text-center font-extrabold ${
                            l.qty > 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {l.qty > 0 ? `+${l.qty}` : l.qty}
                        </td>
                        <td className="p-4 font-medium text-slate-700">
                          {l.note || '-'}
                          {l.ref && (
                            <span className="text-[11px] text-indigo-600 font-bold ml-1">
                              [{l.ref}]
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-slate-700 font-bold">{l.actor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={currentPage}
                totalItems={totalFilteredLogsCount}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          REPORT 4: สต็อกคงเหลือ & รายการต้องสั่งซื้อเพิ่ม
         ===================================================================== */}
      {activeReport === 'inventory_reorder' && (() => {
        const pagedInv = inventoryReportRows.slice(
          (currentPage - 1) * pageSize,
          currentPage * pageSize
        );
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-semibold text-slate-400 block">
                  รวมมูลค่าสินค้าคงคลัง (คำนวณตามราคาขาย)
                </span>
                <span className="text-xl font-black text-slate-900 mt-1 block">
                  ฿{formatCurrency(totalInventoryVal)}
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-rose-200/80 shadow-sm">
                <span className="text-xs font-semibold text-rose-600 block">
                  จำนวนรายการสินค้าต่ำกว่าเกณฑ์ (ต้องสั่งซื้อเพิ่ม)
                </span>
                <span className="text-xl font-black text-rose-600 mt-1 block">
                  {lowStockCount} รายการ
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                      <th className="p-4 font-semibold">รหัส SKU</th>
                      <th className="p-4 font-semibold">ชื่อสินค้า</th>
                      <th className="p-4 font-semibold">อัปเดตล่าสุด</th>
                      <th className="p-4 font-semibold text-center">คงเหลือ</th>
                      <th className="p-4 font-semibold text-center">ขั้นต่ำ (Min)</th>
                      <th className="p-4 font-semibold text-center">สถานะ</th>
                      <th className="p-4 font-semibold text-center">แนะนำสั่งซื้อเพิ่ม</th>
                      <th className="p-4 font-semibold text-right">มูลค่ารวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedInv.map((i) => (
                      <tr key={i.id} className="hover:bg-slate-50/60">
                        <td className="p-4 font-bold text-indigo-600">{i.id}</td>
                        <td className="p-4 font-semibold text-slate-800">{i.name}</td>
                        <td className="p-4 text-slate-500">{i.updatedDate}</td>
                        <td className="p-4 text-center font-bold text-slate-900">
                          {i.stock} {i.unit}
                        </td>
                        <td className="p-4 text-center text-slate-500">{i.min}</td>
                        <td className="p-4 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold ring-1 ring-inset ${getStatusColor(
                              i.status
                            )}`}
                          >
                            {i.status}
                          </span>
                        </td>
                        <td className="p-4 text-center">
                          {i.recommendedOrder > 0 ? (
                            <span className="font-extrabold text-rose-600">
                              +{i.recommendedOrder} {i.unit}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="p-4 text-right font-bold text-slate-900">
                          ฿{formatCurrency(i.totalValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={currentPage}
                totalItems={inventoryReportRows.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          REPORT 5: ยอดซื้อแยกตามลูกค้า & ค้างชำระ
         ===================================================================== */}
      {activeReport === 'customer_billing' && (() => {
        const pagedCust = customerBillingRows.slice(
          (currentPage - 1) * pageSize,
          currentPage * pageSize
        );
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-sm">
                <span className="text-xs font-semibold text-amber-600 block">
                  รวมยอดรอชำระเงินทั้งหมด (สเต็ป 2-3)
                </span>
                <span className="text-xl font-black text-amber-600 mt-1 block">
                  ฿{formatCurrency(totalPendingAllCustomers)}
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-sm">
                <span className="text-xs font-semibold text-emerald-600 block">
                  รวมยอดรับชำระเสร็จสิ้นแล้ว (สเต็ป 4)
                </span>
                <span className="text-xl font-black text-emerald-600 mt-1 block">
                  ฿{formatCurrency(totalPaidAllCustomers)}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                      <th className="p-4 font-semibold">รหัสลูกค้า</th>
                      <th className="p-4 font-semibold">ชื่อลูกค้า / หน่วยงาน</th>
                      <th className="p-4 font-semibold">วันที่บิลล่าสุด</th>
                      <th className="p-4 font-semibold text-center">รูปแบบภาษี</th>
                      <th className="p-4 font-semibold text-center">จำนวนบิล</th>
                      <th className="p-4 font-semibold text-right">รอชำระเงิน (สเต็ป 2-3)</th>
                      <th className="p-4 font-semibold text-right">ชำระเสร็จสิ้น (สเต็ป 4)</th>
                      <th className="p-4 font-semibold text-right">ยอดซื้อสะสมรวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedCust.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/60">
                        <td className="p-4 font-bold text-indigo-600">{c.id}</td>
                        <td className="p-4 font-semibold text-slate-800">{c.name}</td>
                        <td className="p-4 text-slate-500">{c.latestDocDate}</td>
                        <td className="p-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold border ${getVatConditionStyle(
                              c.vatCondition
                            )}`}
                          >
                            {getVatConditionLabel(c.vatCondition)}
                          </span>
                        </td>
                        <td className="p-4 text-center font-bold text-slate-700">{c.docCount}</td>
                        <td className="p-4 text-right font-bold text-amber-600">
                          ฿{formatCurrency(c.pendingAmount)}
                        </td>
                        <td className="p-4 text-right font-bold text-emerald-600">
                          ฿{formatCurrency(c.paidAmount)}
                        </td>
                        <td className="p-4 text-right font-extrabold text-slate-900">
                          ฿{formatCurrency(c.totalPurchased)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={currentPage}
                totalItems={customerBillingRows.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          REPORT 6: ประวัติยกเลิกเอกสาร (Void) & เคลม
         ===================================================================== */}
      {activeReport === 'void_audit' && (() => {
        const pagedVoids = voidedDocs.slice(
          (currentPage - 1) * pageSize,
          currentPage * pageSize
        );
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-rose-200/80 shadow-sm">
                <span className="text-xs font-semibold text-rose-600 block">
                  รวมบิลที่ถูกยกเลิก (Void)
                </span>
                <span className="text-xl font-black text-rose-600 mt-1 block">
                  {voidedDocs.length} รายการ (฿{formatCurrency(totalVoidedAmount)})
                </span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-sm">
                <span className="text-xs font-semibold text-amber-600 block">
                  รวมสินค้าชำรุด / เคลมสะสมในคลัง
                </span>
                <span className="text-xl font-black text-amber-600 mt-1 block">
                  {totalDamagedItems} หน่วย
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                      <th className="p-4 font-semibold">เลขที่เอกสาร</th>
                      <th className="p-4 font-semibold">วันที่ยกเลิก</th>
                      <th className="p-4 font-semibold">ประเภท</th>
                      <th className="p-4 font-semibold">ลูกค้า</th>
                      <th className="p-4 font-semibold text-center">สต็อกที่ดึงคืน</th>
                      <th className="p-4 font-semibold">สาเหตุการยกเลิก</th>
                      <th className="p-4 font-semibold text-right">มูลค่าบิลที่ยกเลิก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedVoids.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/60">
                        <td className="p-4 font-bold text-slate-900">{d.id}</td>
                        <td className="p-4 text-slate-500">{d.date}</td>
                        <td className="p-4 text-slate-600">{d.type}</td>
                        <td className="p-4 font-semibold text-slate-800">{d.customer}</td>
                        <td className="p-4 text-center font-bold text-emerald-600">
                          +
                          {d.returnedStockQty ??
                            (d.docTypeCode === 'QT'
                              ? 0
                              : d.items?.reduce((s, i) => s + i.qty, 0) || 0)}{' '}
                          หน่วย
                        </td>
                        <td className="p-4 text-rose-600 font-medium">
                          {d.voidReason || 'ยกเลิกรายการ'}
                        </td>
                        <td className="p-4 text-right font-bold text-slate-700">
                          ฿{formatCurrency(d.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={currentPage}
                totalItems={voidedDocs.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        );
      })()}

      <TargetSettingsModal
        isOpen={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        initialYear={reportMainYear}
        monthlyTargets={activeTargets}
        salesSeries={salesSeries}
        onSaveTargets={onSaveMonthlyTargets}
      />
    </div>
  );
}
