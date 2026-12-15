import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  FileText,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Download,
  BarChart3,
  ListFilter,
  Eye,
  Target,
  Loader2,
} from 'lucide-react';
import { formatCurrency, getInventoryStatus } from '../utils/helpers';
import TargetSettingsModal from '../components/TargetSettingsModal';

export default function DashboardView({
  dashboardData,
  inventory,
  documents,
  stockLogs,
  activeUser,
  monthlyTargets,
  onSaveMonthlyTargets,
  setCurrentView,
}) {
  const salesSeries = dashboardData?.salesSeries || [];
  const stockMovementSeries = dashboardData?.stockMovementSeries || [];
  const activeTargets = dashboardData?.monthlyTargets || monthlyTargets;

  // 1. เลือกปีของ "ยอดขายสะสมประจำปี" บนการ์ดใบที่ 1 ('2026' | '2025' | '2024')
  const [kpiSalesYear, setKpiSalesYear] = useState('2026');

  // 2. เลือกเดือนของ "ยอดรอรับชำระเงิน" บนการ์ดใบที่ 2 ('ALL' = รวมทั้งหมด หรือระบุเดือน เช่น 'พ.ย. 2026')
  const [unpaidMonthFilter, setUnpaidMonthFilter] = useState('ALL');

  // 3. เลือกเดือนและปีฝั่งซ้าย (ตัวตั้งต้น) สำหรับการเปรียบเทียบย้อนหลัง 3 ปี (2024, 2025, 2026)
  const [baseMonthIdx, setBaseMonthIdx] = useState(10); // ค่าเริ่มต้น พ.ย. (index 10)
  const [baseYear, setBaseYear] = useState('2026');

  // 4. เลือกรูปแบบการเปรียบเทียบฝั่งขวา ('prev_year' = ปีก่อนหน้า | 'next_year' = ปีถัดไป | 'mom' = เดือนก่อนหน้า | 'target' = เป้าหมาย | 'custom' = เลือกเดือน/ปีเอง)
  const [compareMode, setCompareMode] = useState('prev_year');
  const [customMonthIdx, setCustomMonthIdx] = useState(10);
  const [customYear, setCustomYear] = useState('2024');

  // 5. รูปแบบการแสดงผลรายเดือนด้านล่าง ('chart' = กราฟเปรียบเทียบขึ้นมาก่อน)
  const [displayStyle, setDisplayStyle] = useState('chart');
  const [targetModalOpen, setTargetModalOpen] = useState(false);

  // ปรับ index เดือนเริ่มต้นเมื่อโหลดชุดข้อมูลจาก Backend สำเร็จ
  useEffect(() => {
    if (salesSeries.length > 0 && baseMonthIdx >= salesSeries.length) {
      setBaseMonthIdx(salesSeries.length - 1);
    }
    if (salesSeries.length > 0 && customMonthIdx >= salesSeries.length) {
      setCustomMonthIdx(salesSeries.length - 1);
    }
  }, [salesSeries.length, baseMonthIdx, customMonthIdx]);

  const canManageTargets =
    !activeUser || activeUser.role === 'Executive' || activeUser.role === 'Admin';

  const getTargetVal = (monthName, yr) => {
    return activeTargets?.targetsByYear?.[yr]?.[monthName] ?? 100000;
  };

  const getYearVal = (row, yr) => {
    if (!row) return 0;
    if (yr === '2026') return row.y2026;
    if (yr === '2025') return row.y2025;
    if (yr === '2024') return row.y2024;
    return row.y2026;
  };

  if (!dashboardData && salesSeries.length === 0) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2.5 text-xs font-bold text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>กำลังดึงข้อมูลสรุปแดชบอร์ดจากฐานข้อมูล...</span>
      </div>
    );
  }

  // คำนวณตัวเลขฝั่งซ้าย (เดือน + ปี ที่เลือก)
  const baseObj =
    salesSeries[baseMonthIdx] ||
    salesSeries[salesSeries.length - 1] || {
      name: 'พ.ย.',
      y2026: 0,
      y2025: 0,
      y2024: 0,
    };
  const baseAmount = getYearVal(baseObj, baseYear);

  // คำนวณตัวเลขฝั่งขวา (ค่าที่นำมาเปรียบเทียบ รองรับย้อนหลัง 3 ปี ทั้งปีก่อนหน้าและปีหลังจากนั้น)
  let compareAmount = baseObj.y2025;
  let compareTitle = `${baseObj.name} ปี 2025`;

  if (compareMode === 'prev_year') {
    const prevYr = baseYear === '2026' ? '2025' : '2024';
    compareAmount = getYearVal(baseObj, prevYr);
    compareTitle = `เดือนเดียวกันปีก่อนหน้า (${baseObj.name} ${prevYr})`;
  } else if (compareMode === 'next_year') {
    const nextYr = baseYear === '2024' ? '2025' : '2026';
    compareAmount = getYearVal(baseObj, nextYr);
    compareTitle = `เดือนเดียวกันปีถัดไป (${baseObj.name} ${nextYr})`;
  } else if (compareMode === 'mom') {
    const prevObj = baseMonthIdx > 0 ? salesSeries[baseMonthIdx - 1] : baseObj;
    compareAmount = getYearVal(prevObj, baseYear);
    compareTitle = `เดือนก่อนหน้า (${prevObj.name} ${baseYear})`;
  } else if (compareMode === 'target') {
    compareAmount = getTargetVal(baseObj.name, baseYear);
    compareTitle = `เป้าหมาย ${baseObj.name} ${baseYear}`;
  } else if (compareMode === 'custom') {
    const cObj = salesSeries[customMonthIdx] || baseObj;
    compareAmount = getYearVal(cObj, customYear);
    compareTitle = `เดือน ${cObj.name} ปี ${customYear}`;
  }

  const diffBaht = baseAmount - compareAmount;
  const diffPercent = (((baseAmount - compareAmount) / (compareAmount || 1)) * 100).toFixed(1);
  const isPositive = diffBaht >= 0;
  const maxPairVal = Math.max(baseAmount, compareAmount, 1);

  // เตรียมข้อมูลเปรียบเทียบ 6 เดือนล่าสุดตามปีที่เลือก
  const recent6Months = salesSeries.slice(-6).map((item) => {
    const fullIdx = salesSeries.findIndex((s) => s.name === item.name);
    const mainVal = getYearVal(item, baseYear);
    let compVal = item.y2025;

    if (compareMode === 'prev_year') {
      const prevYr = baseYear === '2026' ? '2025' : '2024';
      compVal = getYearVal(item, prevYr);
    } else if (compareMode === 'next_year') {
      const nextYr = baseYear === '2024' ? '2025' : '2026';
      compVal = getYearVal(item, nextYr);
    } else if (compareMode === 'mom') {
      const prevObj = fullIdx > 0 ? salesSeries[fullIdx - 1] : item;
      compVal = getYearVal(prevObj, baseYear);
    } else if (compareMode === 'target') {
      compVal = getTargetVal(item.name, baseYear);
    } else if (compareMode === 'custom') {
      compVal = getYearVal(item, customYear);
    }

    const diff = mainVal - compVal;
    const pct = (((mainVal - compVal) / (compVal || 1)) * 100).toFixed(1);
    return {
      ...item,
      ยอดปีที่เลือก: mainVal,
      ค่าเปรียบเทียบ: compVal,
      diff,
      pct: Number(pct),
    };
  });

  const maxMonthlyVal = Math.max(
    ...recent6Months.flatMap((m) => [m.ยอดปีที่เลือก, m.ค่าเปรียบเทียบ]),
    1
  );

  // 1. ยอดขายสะสมประจำปี ตามปีที่ผู้ใช้เลือก ('2026' | '2025' | '2024') จาก Backend API
  const totalSelectedYearSales = salesSeries.reduce(
    (s, m) => s + getYearVal(m, kpiSalesYear),
    0
  );
  const firstMonthName = salesSeries[0]?.name || 'ม.ค.';
  const lastMonthName = salesSeries[salesSeries.length - 1]?.name || 'พ.ย.';

  // 2. ยอดรอรับชำระเงิน (บิลค้างจ่าย): เลือกดูแบบ "รวมทั้งหมด" หรือแยกตามเดือนได้ จาก Backend API
  const allUnpaidBills =
    dashboardData?.unpaidBills ||
    documents.filter(
      (d) =>
        d.status === 'รอชำระเงิน (ก่อนส่งของ)' ||
        d.status === 'รอจัดส่ง (เครดิตส่งของก่อน)' ||
        d.status === 'รอจัดส่ง' ||
        d.status === 'จัดส่งแล้ว / รอชำระเงิน'
    );

  const unpaidMonthOptions =
    dashboardData?.unpaidMonthOptions ||
    Array.from(
      new Set([
        'พ.ย. 2026',
        'ต.ค. 2026',
        'ก.ย. 2026',
        ...documents
          .map((d) => (d.date ? d.date.split(' ').slice(1).join(' ') : ''))
          .filter(Boolean),
      ])
    );

  const unpaidBills =
    unpaidMonthFilter === 'ALL'
      ? allUnpaidBills
      : allUnpaidBills.filter(
          (d) =>
            d.month === unpaidMonthFilter ||
            (d.date && d.date.includes(unpaidMonthFilter))
        );
  const totalUnpaidAmount = unpaidBills.reduce(
    (sum, d) => sum + Number(d.amount || 0),
    0
  );

  // 3. เอกสารรอดำเนินการ และ 4. สินค้าใกล้หมดสต็อก + ความเคลื่อนไหวล่าสุด จาก Backend API
  const pendingDocsCount =
    dashboardData?.pendingDocsCount ??
    documents.filter((d) => d.status !== 'เสร็จสิ้น' && d.status !== 'ยกเลิก').length;

  const lowStockItems =
    dashboardData?.lowStockItems ||
    inventory.filter((item) => getInventoryStatus(item.stock, item.min) !== 'ปกติ');

  const recentMovements =
    dashboardData?.recentMovements || stockLogs.slice(0, 5);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900">ภาพรวมธุรกิจและการเปรียบเทียบยอดขาย</h2>
        <button
          onClick={() => setCurrentView('reports')}
          className="flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-slate-50 transition-colors self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" /> ดูรายงาน / Export Excel
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: ยอดขายสะสมประจำปี (เลือกปีได้ 2026 / 2025 / 2024) */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <TrendingUp className="w-5 h-5" />
            </div>
            <select
              value={kpiSalesYear}
              onChange={(e) => setKpiSalesYear(e.target.value)}
              className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 rounded-lg text-xs font-extrabold text-indigo-700 cursor-pointer focus:outline-none"
            >
              <option value="2026">ประจำปี 2026</option>
              <option value="2025">ประจำปี 2025</option>
              <option value="2024">ประจำปี 2024</option>
            </select>
          </div>
          <div className="mt-4">
            <p className="text-xs font-medium text-slate-500">
              ยอดขายสะสมประจำปี {kpiSalesYear}
            </p>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-1">
              ฿{formatCurrency(totalSelectedYearSales)}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              รวมยอดขาย {salesSeries.length} เดือน ({firstMonthName} - {lastMonthName} {kpiSalesYear})
            </p>
          </div>
        </div>

        {/* Card 2: ยอดรอรับชำระเงิน (บิลค้างจ่าย) เลือกดูรวมทั้งหมด หรือเลือกแยกตามเดือนได้ */}
        <div
          onClick={() => setCurrentView('sales')}
          className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 cursor-pointer hover:shadow-md transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <Clock className="w-5 h-5" />
            </div>
            <select
              value={unpaidMonthFilter}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setUnpaidMonthFilter(e.target.value)}
              className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-extrabold text-emerald-700 cursor-pointer focus:outline-none"
            >
              <option value="ALL">รวมทั้งหมด</option>
              {unpaidMonthOptions.map((m) => (
                <option key={m} value={m}>
                  เดือน {m}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-4">
            <p className="text-xs font-medium text-slate-500">
              ยอดรอรับชำระเงิน ({unpaidMonthFilter === 'ALL' ? 'รวมทั้งหมด' : unpaidMonthFilter})
            </p>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-1">
              ฿{formatCurrency(totalUnpaidAmount)}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              ค้างชำระ {unpaidBills.length} บิล • คลิกเพื่อดูรายการเอกสาร
            </p>
          </div>
        </div>

        {/* Card 3: เอกสารรอดำเนินการ (ผู้บริหารกดเข้าไปดูแบบ Read-Only ได้) */}
        <div
          onClick={() => setCurrentView('sales')}
          className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 cursor-pointer hover:shadow-md transition-all"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <FileText className="w-5 h-5" />
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700">
              <Eye className="w-3 h-3" /> ดูรายการ
            </span>
          </div>
          <div className="mt-4">
            <p className="text-xs font-medium text-slate-500">เอกสารรอดำเนินการ</p>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-1">
              {pendingDocsCount} รายการ
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              คลิกเพื่อเรียกดูรายการเอกสาร (ผู้บริหารดูอย่างเดียว)
            </p>
          </div>
        </div>

        {/* Card 4: สินค้าใกล้หมดสต็อก (ผู้บริหารกดเข้าไปดูแบบ Read-Only ได้) */}
        <div
          onClick={() => setCurrentView('warehouse')}
          className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 cursor-pointer hover:shadow-md transition-all"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700">
              <Eye className="w-3 h-3" /> ดูสต็อก
            </span>
          </div>
          <div className="mt-4">
            <p className="text-xs font-medium text-slate-500">สินค้าใกล้หมดสต็อก</p>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-1">
              {lowStockItems.length} รายการ
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              คลิกเพื่อตรวจสอบรายการสินค้าในคลัง
            </p>
          </div>
        </div>
      </div>

      {/* =====================================================================
          กล่องเปรียบเทียบยอดขายย้อนหลัง 3 ปี (2024, 2025, 2026) เทียบได้ทั้งปีก่อนหน้าและปีถัดไป
         ===================================================================== */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              เปรียบเทียบยอดขายข้ามปี (ย้อนหลัง 3 ปี: 2024 - 2026)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              เลือกเดือนและปีตั้งต้นฝั่งซ้าย แล้วเลือกเปรียบเทียบกับปีก่อนหน้า ปีถัดไป หรือเลือกจับคู่ปีเองได้อิสระ
            </p>
          </div>

          {/* ปุ่มเลือกเกณฑ์เปรียบเทียบ + ปุ่มตั้งค่าเป้าหมายรายเดือน */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl flex-wrap">
              {[
                { id: 'prev_year', label: 'เทียบปีก่อนหน้า' },
                { id: 'next_year', label: 'เทียบปีถัดไป' },
                { id: 'mom', label: 'เทียบเดือนก่อนหน้า' },
                { id: 'target', label: 'เทียบเป้าหมาย' },
                { id: 'custom', label: 'เลือกเดือน/ปีเทียบเอง' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setCompareMode(mode.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    compareMode === mode.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {canManageTargets && (
              <button
                type="button"
                onClick={() => setTargetModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-extrabold hover:bg-indigo-100 transition-colors"
              >
                <Target className="w-3.5 h-3.5" /> ตั้งค่าเป้าหมาย
              </button>
            )}
          </div>
        </div>

        {compareMode === 'target' && activeTargets && (
          <div className="px-3.5 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-indigo-900">
            <span>
              <b>ที่มาของเป้าหมายปี {baseYear}:</b> {activeTargets.note}
            </span>
            <span className="text-[11px] text-indigo-700 font-semibold shrink-0">
              กำหนดโดย: {activeTargets.updatedBy} ({activeTargets.updatedAt})
            </span>
          </div>
        )}

        {/* 3 ช่องเปรียบเทียบชนกันตรงๆ */}
        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
          {/* ฝั่งซ้าย: เลือกเดือน + ปี (2024, 2025, 2026) ที่ต้องการดู */}
          <div className="md:col-span-4 bg-indigo-50/60 border border-indigo-200/80 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-2 flex-wrap gap-1">
              <span className="text-xs font-bold text-indigo-700">1. เดือนและปีตั้งต้น</span>
              <div className="flex items-center gap-1">
                <select
                  value={baseMonthIdx}
                  onChange={(e) => setBaseMonthIdx(Number(e.target.value))}
                  className="px-2.5 py-1 bg-white border border-indigo-200 rounded-lg text-xs font-extrabold text-indigo-700 shadow-sm cursor-pointer"
                >
                  {salesSeries.map((m, idx) => (
                    <option key={m.name} value={idx}>
                      เดือน {m.name}
                    </option>
                  ))}
                </select>
                <select
                  value={baseYear}
                  onChange={(e) => setBaseYear(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-indigo-200 rounded-lg text-xs font-extrabold text-indigo-700 shadow-sm cursor-pointer"
                >
                  <option value="2026">ปี 2026</option>
                  <option value="2025">ปี 2025</option>
                  <option value="2024">ปี 2024</option>
                </select>
              </div>
            </div>
            <p className="text-3xl font-black text-indigo-950 mt-2">
              ฿{formatCurrency(baseAmount)}
            </p>
            <div className="w-full h-2.5 bg-indigo-100 rounded-full mt-3 overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                style={{ width: `${(baseAmount / maxPairVal) * 100}%` }}
              ></div>
            </div>
          </div>

          {/* ตรงกลาง: สรุปผลต่าง */}
          <div className="md:col-span-3 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
            <div
              className={`p-2.5 rounded-full mb-1.5 ${
                isPositive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}
            >
              {isPositive ? (
                <TrendingUp className="w-6 h-6" />
              ) : (
                <TrendingDown className="w-6 h-6" />
              )}
            </div>
            <span className="text-xs font-bold text-slate-500">
              {isPositive ? 'มากกว่าตัวเปรียบเทียบ' : 'น้อยกว่าตัวเปรียบเทียบ'}
            </span>
            <p
              className={`text-xl font-black mt-0.5 ${
                isPositive ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {isPositive ? '+' : '-'}฿{formatCurrency(Math.abs(diffBaht))}
            </p>
            <span
              className={`mt-1 inline-block px-3 py-0.5 rounded-full text-xs font-extrabold ${
                isPositive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}
            >
              {isPositive ? `+${diffPercent}%` : `${diffPercent}%`}
            </span>
          </div>

          {/* ฝั่งขวา: เดือน/ปี ที่นำมาเทียบ */}
          <div className="md:col-span-4 bg-slate-50 border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-2 flex-wrap gap-1">
              <span className="text-xs font-bold text-slate-500">2. เทียบกับ</span>
              {compareMode === 'custom' ? (
                <div className="flex items-center gap-1">
                  <select
                    value={customMonthIdx}
                    onChange={(e) => setCustomMonthIdx(Number(e.target.value))}
                    className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    {salesSeries.map((m, idx) => (
                      <option key={m.name} value={idx}>
                        เดือน {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={customYear}
                    onChange={(e) => setCustomYear(e.target.value)}
                    className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value="2026">ปี 2026</option>
                    <option value="2025">ปี 2025</option>
                    <option value="2024">ปี 2024</option>
                  </select>
                </div>
              ) : (
                <span className="text-xs font-extrabold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                  {compareTitle}
                </span>
              )}
            </div>
            <p className="text-3xl font-black text-slate-700 mt-2">
              ฿{formatCurrency(compareAmount)}
            </p>
            <div className="w-full h-2.5 bg-slate-200 rounded-full mt-3 overflow-hidden">
              <div
                className="h-full bg-slate-500 rounded-full transition-all duration-500"
                style={{ width: `${(compareAmount / maxPairVal) * 100}%` }}
              ></div>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: กราฟเปรียบเทียบย้อนหลัง 6 เดือนล่าสุด + ความเคลื่อนไหวสต็อก */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                เปรียบเทียบย้อนหลัง 6 เดือนล่าสุด (ปี {baseYear})
              </h3>
              <p className="text-xs text-slate-400">
                แสดงเปรียบเทียบตามปีและโหมดที่เลือกด้านบน (ซิงก์ยอดขายจากบิลชำระแล้วในฐานข้อมูล)
              </p>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setDisplayStyle('chart')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                  displayStyle === 'chart'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> กราฟเปรียบเทียบ
              </button>
              <button
                onClick={() => setDisplayStyle('visual_list')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                  displayStyle === 'visual_list'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <ListFilter className="w-3.5 h-3.5" /> ตารางแถบสี
              </button>
            </div>
          </div>

          {displayStyle === 'chart' ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recent6Months} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    tickFormatter={(v) => `฿${v / 1000}k`}
                  />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    formatter={(value, name) => [
                      `฿${formatCurrency(value)}`,
                      name === 'ยอดปีที่เลือก' ? `ยอดขายปี ${baseYear}` : 'ค่าที่ใช้เปรียบเทียบ',
                    ]}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                  />
                  <Bar dataKey="ยอดปีที่เลือก" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="ค่าเปรียบเทียบ" fill="#cbd5e1" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="space-y-3">
              {recent6Months.map((m) => {
                const fullIndex = salesSeries.findIndex((s) => s.name === m.name);
                const isSelected = fullIndex === baseMonthIdx;
                return (
                  <div
                    key={m.name}
                    onClick={() => setBaseMonthIdx(fullIndex)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/50 border-indigo-300 ring-1 ring-indigo-200'
                        : 'bg-slate-50/60 border-slate-200/70 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900 text-sm w-12">
                          {m.name}
                        </span>
                        <span className="text-slate-500">
                          ปี {baseYear}:{' '}
                          <b className="text-indigo-700">฿{formatCurrency(m.ยอดปีที่เลือก)}</b>
                        </span>
                        <span className="text-slate-400">vs</span>
                        <span className="text-slate-500">
                          เทียบ: <b>฿{formatCurrency(m.ค่าเปรียบเทียบ)}</b>
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`font-bold ${
                            m.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {m.diff >= 0
                            ? `+฿${formatCurrency(m.diff)}`
                            : `-฿${formatCurrency(Math.abs(m.diff))}`}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                            m.pct >= 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {m.pct >= 0 ? `+${m.pct}%` : `${m.pct}%`}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${(m.ยอดปีที่เลือก / maxMonthlyVal) * 100}%` }}
                        ></div>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200/50 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-400 rounded-full"
                          style={{ width: `${(m.ค่าเปรียบเทียบ / maxMonthlyVal) * 100}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h3 className="text-base font-bold text-slate-800 mb-6">ความเคลื่อนไหวสต็อก</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stockMovementSeries}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="รับเข้า" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="เบิกออก" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="คืนสต็อก" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">สินค้าใกล้หมดสต็อก</h3>
            <button
              onClick={() => setCurrentView('warehouse')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
            >
              ดูรายการในคลัง →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-100">
                  <th className="py-3 px-4 font-semibold">สินค้า</th>
                  <th className="py-3 px-4 font-semibold text-center">คงเหลือ</th>
                  <th className="py-3 px-4 font-semibold text-center">ขั้นต่ำ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {lowStockItems.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-6 text-center text-slate-500">
                      <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1" />
                      สต็อกเพียงพอทุกรายการ
                    </td>
                  </tr>
                ) : (
                  lowStockItems.slice(0, 5).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-800">{item.name}</p>
                        <p className="text-[11px] text-slate-400">{item.id}</p>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-rose-600">
                        {item.stock} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-center text-slate-500">
                        {item.min} {item.unit}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">ความเคลื่อนไหวล่าสุด</h3>
            <button
              onClick={() => setCurrentView('sales')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
            >
              ดูเอกสารทั้งหมด →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentMovements.map((log) => (
              <div key={log.id} className="p-3.5 px-5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        log.type.includes('คืน')
                          ? 'bg-amber-100 text-amber-800'
                          : log.qty > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {log.type}
                    </span>
                    <span className="text-xs font-bold text-slate-800 truncate">
                      {log.productName}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {log.note || log.ref} • โดย {log.actor}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`text-xs font-extrabold ${
                      log.qty > 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {log.qty > 0 ? `+${log.qty}` : log.qty}
                  </span>
                  <p className="text-[10px] text-slate-400">{log.date}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <TargetSettingsModal
        isOpen={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        initialYear={baseYear}
        monthlyTargets={activeTargets}
        salesSeries={salesSeries}
        onSaveTargets={onSaveMonthlyTargets}
      />
    </div>
  );
}
