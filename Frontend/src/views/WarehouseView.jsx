import React, { useState, useEffect } from 'react';
import {
  Plus,
  PackagePlus,
  Boxes,
  History,
  X,
  Search,
  Download,
  Sliders,
  UserCheck,
  AlertCircle,
  Loader2,
  FolderPlus,
} from 'lucide-react';
import {
  formatCurrency,
  getInventoryStatus,
  getStatusColor,
  getStatusIcon,
  exportToExcelCSV,
  PaginationBar,
} from '../utils/helpers';
import {
  fetchProductsPageApi,
  fetchStockMovementsPageApi,
} from '../services/api';

export default function WarehouseView({
  inventory,
  stockLogs,
  activeUser,
  onAddStock,
  onCreateProduct,
  onRecordClaim,
  onAdjustStock,
}) {
  const [activeTab, setActiveTab] = useState('stock');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [pagedProductsState, setPagedProductsState] = useState(null);
  const [pagedMovementsState, setPagedMovementsState] = useState(null);

  // ตัวกรองสำหรับแท็บ "สต็อกสินค้า"
  const [stockStatusFilter, setStockStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockDateFilter, setStockDateFilter] = useState('ALL');

  // ตัวกรองสำหรับแท็บ "ประวัติสต็อก"
  const [logMonthFilter, setLogMonthFilter] = useState('ALL');
  const [logDateFilter, setLogDateFilter] = useState('ALL');
  const [logTypeFilter, setLogTypeFilter] = useState('ALL');

  // ดึงข้อมูลสินค้าคลังแบบ Server-Side Pagination (ทีละ Page) จาก Backend
  useEffect(() => {
    if (activeTab !== 'stock') return;
    let cancelled = false;
    fetchProductsPageApi({
      page: currentPage,
      page_size: pageSize,
      status: stockStatusFilter,
      category: categoryFilter,
      date: stockDateFilter,
      search: searchQuery,
    })
      .then((res) => {
        if (!cancelled) setPagedProductsState(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    currentPage,
    pageSize,
    stockStatusFilter,
    categoryFilter,
    stockDateFilter,
    searchQuery,
    inventory,
  ]);

  // ดึงประวัติความเคลื่อนไหวสต็อกแบบ Server-Side Pagination (ทีละ Page) จาก Backend
  useEffect(() => {
    if (activeTab !== 'logs') return;
    let cancelled = false;
    fetchStockMovementsPageApi({
      page: currentPage,
      page_size: pageSize,
      log_type: logTypeFilter,
      month: logMonthFilter,
      date: logDateFilter,
    })
      .then((res) => {
        if (!cancelled) setPagedMovementsState(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    currentPage,
    pageSize,
    logTypeFilter,
    logMonthFilter,
    logDateFilter,
    stockLogs,
  ]);

  // สถานะการส่งคำขอไป Backend API
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Modal 1: Add Stock (+ รับของเข้า) พร้อมระบุผู้เช็คสต็อกและหมายเหตุ
  const [stockInItem, setStockInItem] = useState(null);
  const [addQty, setAddQty] = useState(15);
  const [addNote, setAddNote] = useState('รับสินค้าเข้าคลังตามใบสั่งซื้อ');
  const [checkerName, setCheckerName] = useState(activeUser?.name || 'พี่ณรงค์');

  const isReadOnlyExecutive = activeUser?.role === 'Executive';

  // หมวดหมู่สินค้าที่ผู้ใช้สร้างเพิ่มเติม (บันทึกลง localStorage ควบคู่กับหมวดหมู่จากตาราง products ในฐานข้อมูล)
  const [customCategories, setCustomCategories] = useState(() => {
    try {
      const saved = localStorage.getItem('mangkang_custom_categories');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');

  // Modal 2: เพิ่มสินค้าใหม่
  const [newSkuModal, setNewSkuModal] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: '',
    category: 'กระดาษสำนักงาน',
    unit: 'แพ็ค',
    price: 250,
    stock: 20,
    min: 10,
  });

  // Modal 3: Claim (บังคับใส่เหตุผลทั้งกรณีคืนสต็อกและตัดสต็อกของเสีย + ระบุผู้เช็ค)
  const [claimItem, setClaimItem] = useState(null);
  const [claimQty, setClaimQty] = useState(1);
  const [claimMode, setClaimMode] = useState('restock'); // 'restock' | 'damaged'
  const [claimReason, setClaimReason] = useState('');

  // Modal 4: Stock Adjustment (แก้ไขเมื่อคีย์สต็อกผิด หรือปรับยอดจากการเช็คสต็อก + บังคับใส่เหตุผลและผู้เช็ค)
  const [adjustItem, setAdjustItem] = useState(null);
  const [adjustMode, setAdjustMode] = useState('subtract'); // 'subtract' = ปรับลด(-) | 'add' = ปรับเพิ่ม(+) | 'exact' = ระบุยอดที่ถูกต้องใหม่
  const [adjustQty, setAdjustQty] = useState(1);
  const [adjustReason, setAdjustReason] = useState('');

  const categoryOptions = Array.from(
    new Set([
      ...inventory.map((i) => i.category).filter(Boolean),
      ...customCategories.filter(Boolean),
    ])
  );
  const categories = ['ALL', ...categoryOptions];

  const handleAddCategory = (e) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryError('กรุณากรอกชื่อหมวดหมู่สินค้า');
      return;
    }
    if (categoryOptions.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setCategoryError(`หมวดหมู่ "${trimmed}" มีอยู่ในระบบแล้ว`);
      return;
    }
    const updated = [...customCategories, trimmed];
    setCustomCategories(updated);
    try {
      localStorage.setItem('mangkang_custom_categories', JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
    setNewProduct((prev) => ({ ...prev, category: trimmed }));
    setNewCategoryName('');
    setCategoryError('');
    setCategoryModalOpen(false);
  };
  const stockDates = ['ALL', ...new Set(inventory.map((i) => i.updatedDate).filter(Boolean))];
  const logMonths = ['ALL', ...new Set(stockLogs.map((l) => l.month).filter(Boolean))];
  const logDates = [
    'ALL',
    ...new Set(
      stockLogs
        .filter((l) => logMonthFilter === 'ALL' || l.month === logMonthFilter || l.date?.includes(logMonthFilter))
        .map((l) => l.date)
        .filter(Boolean)
    ),
  ];

  const filteredInventory = inventory.filter((item) => {
    const status = getInventoryStatus(item.stock, item.min);
    if (stockStatusFilter === 'LOW_ONLY' && status === 'ปกติ') return false;
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
    if (stockDateFilter !== 'ALL' && item.updatedDate !== stockDateFilter) return false;

    const q = searchQuery.trim().toLowerCase();
    return !q || item.id.toLowerCase().includes(q) || item.name.toLowerCase().includes(q);
  });

  const filteredLogs = stockLogs.filter((log) => {
    if (
      logMonthFilter !== 'ALL' &&
      log.month !== logMonthFilter &&
      !(log.date || '').includes(logMonthFilter)
    ) {
      return false;
    }
    if (logDateFilter !== 'ALL' && log.date !== logDateFilter) return false;

    const mvType = log.movement_type || '';
    if (logTypeFilter === 'IN') {
      if (mvType) return mvType === 'STOCK_IN';
      return log.qty > 0 && !log.type.includes('คืน') && !log.type.includes('แก้ไข');
    }
    if (logTypeFilter === 'OUT') {
      if (mvType) return mvType === 'STOCK_OUT';
      return log.type === 'ตัดสต็อกขาย';
    }
    if (logTypeFilter === 'VOID') {
      if (mvType) return mvType === 'VOID_RETURN';
      return log.type.includes('Void');
    }
    if (logTypeFilter === 'ADJUST') {
      if (mvType) {
        return ['ADJUST_ADD', 'ADJUST_SUBTRACT', 'CLAIM_RESTOCK', 'CLAIM_DAMAGED'].includes(mvType);
      }
      return log.type.includes('แก้ไข') || log.type.includes('เคลม');
    }
    return true;
  });

  const lowStockCount = inventory.filter(
    (i) => getInventoryStatus(i.stock, i.min) !== 'ปกติ'
  ).length;

  const handleSubmitAddStock = async (e) => {
    e.preventDefault();
    if (!stockInItem) return;
    if (Number(addQty) <= 0) {
      setModalError('กรุณาระบุจำนวนสินค้าที่รับเข้าอย่างน้อย 1 หน่วย');
      return;
    }
    if (!checkerName.trim() || !addNote.trim()) {
      setModalError('กรุณากรอกชื่อผู้ตรวจเช็คสต็อกและหมายเหตุ/เหตุผลให้ครบถ้วน');
      return;
    }
    setModalError('');
    setIsSubmitting(true);
    try {
      await onAddStock(
        stockInItem.id,
        Number(addQty),
        addNote.trim(),
        checkerName.trim()
      );
      setStockInItem(null);
    } catch (err) {
      setModalError(err.message || 'ไม่สามารถบันทึกรับของเข้าสต็อกได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitNewSku = async (e) => {
    e.preventDefault();
    if (!newProduct.name.trim()) {
      setModalError('กรุณาระบุชื่อสินค้า');
      return;
    }
    if (Number(newProduct.price) <= 0) {
      setModalError('กรุณาระบุราคาขายต่อหน่วยมากกว่า 0 บาท');
      return;
    }
    setModalError('');
    setIsSubmitting(true);
    try {
      await onCreateProduct({
        product_name: newProduct.name.trim(),
        category: newProduct.category.trim() || 'กระดาษสำนักงาน',
        unit: newProduct.unit.trim() || 'แพ็ค',
        unit_price: Number(newProduct.price),
        stock_qty: Number(newProduct.stock) || 0,
        min_reorder_qty: Number(newProduct.min) || 0,
      });
      setNewProduct({
        name: '',
        category: 'กระดาษสำนักงาน',
        unit: 'แพ็ค',
        price: 250,
        stock: 20,
        min: 10,
      });
      setNewSkuModal(false);
    } catch (err) {
      setModalError(err.message || 'ไม่สามารถสร้างรหัสสินค้าใหม่ได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitClaim = async (e) => {
    e.preventDefault();
    if (!claimItem) return;
    if (Number(claimQty) <= 0) {
      setModalError('กรุณาระบุจำนวนสินค้าเคลมอย่างน้อย 1 หน่วย');
      return;
    }
    if (claimMode === 'damaged' && Number(claimQty) > claimItem.stock) {
      setModalError(
        `ไม่สามารถตัดของเสียเกินสต็อกคงเหลือได้ (คงเหลือปัจจุบัน ${claimItem.stock} ${claimItem.unit})`
      );
      return;
    }
    if (!checkerName.trim() || !claimReason.trim()) {
      setModalError('กรุณากรอกเหตุผลการเคลมและระบุชื่อผู้ตรวจเช็คสต็อกให้ครบถ้วน');
      return;
    }
    setModalError('');
    setIsSubmitting(true);
    try {
      await onRecordClaim(
        claimItem.id,
        Number(claimQty),
        claimMode,
        claimReason.trim(),
        checkerName.trim()
      );
      setClaimItem(null);
    } catch (err) {
      setModalError(err.message || 'ไม่สามารถบันทึกเคลมสินค้าได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitAdjustment = async (e) => {
    e.preventDefault();
    if (!adjustItem) return;
    if (!checkerName.trim() || !adjustReason.trim()) {
      setModalError('กรุณากรอกสาเหตุการแก้ไขสต็อกและระบุชื่อผู้ตรวจเช็คสต็อกให้ครบถ้วน');
      return;
    }
    const qVal = Number(adjustQty);
    if ((adjustMode === 'add' || adjustMode === 'subtract') && qVal <= 0) {
      setModalError('กรุณาระบุจำนวนที่ต้องการปรับปรุงอย่างน้อย 1 หน่วย');
      return;
    }
    if (adjustMode === 'subtract' && qVal > adjustItem.stock) {
      setModalError(
        `ไม่สามารถปรับลดสต็อกเกินจำนวนคงเหลือปัจจุบันได้ (คงเหลือ ${adjustItem.stock} ${adjustItem.unit})`
      );
      return;
    }
    if (adjustMode === 'exact' && qVal === adjustItem.stock) {
      setModalError('ยอดคงเหลือใหม่เท่ากับยอดเดิมในระบบ ไม่มีการเปลี่ยนแปลง');
      return;
    }
    setModalError('');
    setIsSubmitting(true);
    try {
      await onAdjustStock(
        adjustItem.id,
        adjustMode,
        qVal,
        adjustReason.trim(),
        checkerName.trim()
      );
      setAdjustItem(null);
    } catch (err) {
      setModalError(err.message || 'ไม่สามารถบันทึกการแก้ไขสต็อกได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportWarehouseExcel = () => {
    if (activeTab === 'stock') {
      const headers = [
        'รหัสสินค้า (SKU)',
        'ชื่อสินค้า',
        'หมวดหมู่',
        'หน่วยนับ',
        'ราคาขาย/หน่วย (บาท)',
        'คงเหลือ',
        'จุดสั่งซื้อขั้นต่ำ',
        'ของเสียเคลมสะสม',
        'อัปเดตล่าสุด',
        'สถานะ',
      ];
      const rows = filteredInventory.map((i) => [
        i.id,
        i.name,
        i.category,
        i.unit,
        i.price,
        i.stock,
        i.min,
        i.damaged || 0,
        i.updatedDate || '-',
        getInventoryStatus(i.stock, i.min),
      ]);
      exportToExcelCSV('รายงานสต็อกสินค้าคงเหลือ_Mangkang', headers, rows);
    } else {
      const headers = [
        'วันที่',
        'เวลา',
        'ประเภทรายการ',
        'รหัสสินค้า',
        'ชื่อสินค้า',
        'จำนวนเปลี่ยนแปลง',
        'เหตุผล / รายละเอียดการตรวจสอบ',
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
      exportToExcelCSV('รายงานความเคลื่อนไหวและการเช็คสต็อก_StockMovement', headers, rows);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-500">
      {/* Unified Table Header Toolbar (รูปแบบมาตรฐานเดียวกันกับ Mockup) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* แถวที่ 1: Underline Tabs (ฝั่งซ้าย) + ปุ่ม Action สร้างรหัสสินค้าใหม่ (ฝั่งขวา) */}
        <div className="px-6 pt-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-6 overflow-x-auto">
            <button
              onClick={() => {
                setActiveTab('stock');
                setCurrentPage(1);
              }}
              className={`flex items-center gap-2 pb-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
                activeTab === 'stock'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Boxes className="w-4 h-4" />
              <span>รายการสต็อกสินค้า ({inventory.length})</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('logs');
                setCurrentPage(1);
              }}
              className={`flex items-center gap-2 pb-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
                activeTab === 'logs'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="w-4 h-4" />
              <span>ประวัติเช็คสต็อก & ความเคลื่อนไหว ({stockLogs.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 pb-3 sm:pb-3.5">
            {isReadOnlyExecutive ? (
              <span className="px-3 py-1.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold">
                มุมมองผู้บริหาร (ดูข้อมูลอย่างเดียว - Read Only)
              </span>
            ) : (
              <>
                <button
                  onClick={() => {
                    setCategoryError('');
                    setNewCategoryName('');
                    setCategoryModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-indigo-100 transition-colors"
                >
                  <FolderPlus className="w-4 h-4" /> เพิ่มหมวดหมู่
                </button>
                <button
                  onClick={() => {
                    setModalError('');
                    if (categoryOptions.length > 0 && !categoryOptions.includes(newProduct.category)) {
                      setNewProduct((prev) => ({ ...prev, category: categoryOptions[0] }));
                    }
                    setNewSkuModal(true);
                  }}
                  className="flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm transition-colors"
                >
                  <Plus className="w-4 h-4" /> เพิ่มสินค้า
                </button>
              </>
            )}
          </div>
        </div>

        {/* แถวที่ 2: ตัวกรองย่อย (ฝั่งซ้าย) + ตัวกรองวันที่/ค้นหา/ปุ่ม Export Excel (ฝั่งขวา) */}
        {activeTab === 'stock' ? (
          <div className="px-6 py-3.5 bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                <button
                  onClick={() => {
                    setStockStatusFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    stockStatusFilter === 'ALL'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  ทั้งหมด ({inventory.length})
                </button>
                <button
                  onClick={() => {
                    setStockStatusFilter('LOW_ONLY');
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    stockStatusFilter === 'LOW_ONLY'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  สินค้าใกล้หมด ({lowStockCount})
                </button>
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c === 'ALL' ? 'ทุกหมวดหมู่' : c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <select
                value={stockDateFilter}
                onChange={(e) => {
                  setStockDateFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer shrink-0"
              >
                {stockDates.map((d) => (
                  <option key={d} value={d}>
                    {d === 'ALL' ? 'ทุกวันที่อัปเดต' : `อัปเดต: ${d}`}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="ค้นหารหัส SKU, ชื่อสินค้า..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                onClick={handleExportWarehouseExcel}
                className="flex items-center gap-1.5 bg-emerald-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 shadow-sm shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Export Excel
              </button>
            </div>
          </div>
        ) : (
          <div className="px-6 py-3.5 bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
              {[
                { id: 'ALL', label: 'ทุกประเภท' },
                { id: 'IN', label: 'รับเข้าคลัง' },
                { id: 'OUT', label: 'ตัดสต็อกขาย' },
                { id: 'ADJUST', label: 'แก้ไขสต็อก / เคลม' },
                { id: 'VOID', label: 'คืนสต็อก (Void)' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setLogTypeFilter(t.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    logTypeFilter === t.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-nowrap">
              <select
                value={logMonthFilter}
                onChange={(e) => {
                  setLogMonthFilter(e.target.value);
                  setLogDateFilter('ALL');
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
              >
                {logMonths.map((m) => (
                  <option key={m} value={m}>
                    {m === 'ALL' ? 'ทุกเดือน' : `เดือน ${m}`}
                  </option>
                ))}
              </select>

              <select
                value={logDateFilter}
                onChange={(e) => {
                  setLogDateFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
              >
                {logDates.map((d) => (
                  <option key={d} value={d}>
                    {d === 'ALL' ? 'ทุกวันที่' : `วันที่: ${d}`}
                  </option>
                ))}
              </select>

              <button
                onClick={handleExportWarehouseExcel}
                className="flex items-center gap-1.5 bg-emerald-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 shadow-sm shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Export Excel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          TAB 1: ตารางรายการสต็อกสินค้า (เชื่อมตาราง products ใน database.py)
         ===================================================================== */}
      {activeTab === 'stock' ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-xs text-slate-500">
                  <th className="p-4 font-semibold">รหัสสินค้า</th>
                  <th className="p-4 font-semibold">ชื่อสินค้า / หมวดหมู่</th>
                  <th className="p-4 font-semibold text-right">ราคาขาย/หน่วย</th>
                  <th className="p-4 font-semibold text-center">คงเหลือ (ขั้นต่ำ)</th>
                  <th className="p-4 font-semibold text-center">สถานะ</th>
                  {!isReadOnlyExecutive && (
                    <th className="p-4 font-semibold text-right">การจัดการสต็อก</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {(pagedProductsState ? pagedProductsState.items : filteredInventory.slice((currentPage - 1) * pageSize, currentPage * pageSize)).length === 0 ? (
                  <tr>
                    <td
                      colSpan={isReadOnlyExecutive ? 5 : 6}
                      className="p-8 text-center text-xs text-slate-400"
                    >
                      ไม่พบรายการสินค้าที่ตรงตามเงื่อนไขการค้นหา
                    </td>
                  </tr>
                ) : (
                  (pagedProductsState
                    ? pagedProductsState.items
                    : filteredInventory.slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  ).map((item) => {
                      const status = getInventoryStatus(item.stock, item.min);

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-4 font-bold text-indigo-600 text-xs">{item.id}</td>
                          <td className="p-4">
                            <p className="font-semibold text-slate-800">{item.name}</p>
                            <p className="text-xs text-slate-400">
                              {item.category} • อัปเดต: {item.updatedDate || '-'}
                              {item.damaged > 0 && (
                                <span className="text-rose-500 font-semibold ml-1.5">
                                  • ของเสียสะสม: {item.damaged} {item.unit}
                                </span>
                              )}
                            </p>
                          </td>
                          <td className="p-4 text-right text-xs font-bold text-slate-800">
                            ฿{formatCurrency(item.price)} / {item.unit}
                          </td>
                          <td className="p-4 text-center">
                            <span
                              className={`font-extrabold ${
                                status !== 'ปกติ' ? 'text-rose-600' : 'text-slate-900'
                              }`}
                            >
                              {item.stock}
                            </span>
                            <span className="text-xs text-slate-400 ml-1">({item.min})</span>
                          </td>
                          <td className="p-4 text-center">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ring-1 ring-inset ${getStatusColor(
                                status
                              )}`}
                            >
                              {getStatusIcon(status)}
                              {status}
                            </span>
                          </td>
                          {!isReadOnlyExecutive && (
                            <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                onClick={() => {
                                  setStockInItem(item);
                                  setAddQty(15);
                                  setAddNote('รับสินค้าเข้าคลังตามรอบสั่งซื้อ');
                                  setCheckerName(activeUser?.name || 'พี่ณรงค์');
                                  setModalError('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-colors"
                              >
                                <PackagePlus className="w-3.5 h-3.5" /> + รับเข้า
                              </button>

                              <button
                                onClick={() => {
                                  setAdjustItem(item);
                                  setAdjustMode('subtract');
                                  setAdjustQty(1);
                                  setAdjustReason('');
                                  setCheckerName(activeUser?.name || 'พี่ณรงค์');
                                  setModalError('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                              >
                                <Sliders className="w-3.5 h-3.5" /> แก้ไขสต็อก
                              </button>

                              <button
                                onClick={() => {
                                  setClaimItem(item);
                                  setClaimQty(1);
                                  setClaimMode('restock');
                                  setClaimReason('');
                                  setCheckerName(activeUser?.name || 'พี่ณรงค์');
                                  setModalError('');
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
                              >
                                เคลม
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={currentPage}
            totalItems={pagedProductsState ? pagedProductsState.total : filteredInventory.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      ) : (
        /* =====================================================================
           TAB 2: ตารางประวัติเช็คสต็อก & ความเคลื่อนไหว (เชื่อมตาราง stock_movements)
           ===================================================================== */
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-xs text-slate-500">
                  <th className="p-4 font-semibold">วันที่ / เวลา</th>
                  <th className="p-4 font-semibold">ประเภทรายการ</th>
                  <th className="p-4 font-semibold">สินค้า</th>
                  <th className="p-4 font-semibold text-center">จำนวน (เพิ่ม/ลบ)</th>
                  <th className="p-4 font-semibold">เหตุผล / รายละเอียด</th>
                  <th className="p-4 font-semibold">ผู้เช็คสต็อก / ผู้ทำรายการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(pagedMovementsState ? pagedMovementsState.items : filteredLogs.slice((currentPage - 1) * pageSize, currentPage * pageSize)).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-xs text-slate-400">
                      ไม่พบประวัติความเคลื่อนไหวสต็อกที่ตรงตามตัวกรอง
                    </td>
                  </tr>
                ) : (
                  (pagedMovementsState
                    ? pagedMovementsState.items
                    : filteredLogs.slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  ).map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60">
                        <td className="p-4 text-slate-500 whitespace-nowrap">
                          {log.date} {log.time ? `(${log.time})` : ''}
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-md font-bold ${
                              log.type.includes('แก้ไข')
                                ? 'bg-purple-100 text-purple-800'
                                : log.type.includes('คืน') || log.type.includes('เคลม')
                                ? 'bg-amber-100 text-amber-800'
                                : log.qty > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {log.type}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-slate-800">{log.productName}</td>
                        <td
                          className={`p-4 text-center font-extrabold text-sm ${
                            log.qty > 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {log.qty > 0 ? `+${log.qty}` : log.qty}
                        </td>
                        <td className="p-4 text-slate-700 font-medium">
                          {log.note || '-'}
                          {log.ref && (
                            <span className="text-[11px] text-indigo-600 font-bold ml-1.5">
                              [{log.ref}]
                            </span>
                          )}
                        </td>
                        <td className="p-4">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg">
                            <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                            {log.actor}
                          </span>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={currentPage}
            totalItems={pagedMovementsState ? pagedMovementsState.total : filteredLogs.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* =====================================================================
          Modal 1: รับของเข้าสต็อก (+Add Stock) พร้อมผู้เช็คสต็อกและหมายเหตุ
         ===================================================================== */}
      {stockInItem && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/50">
              <h3 className="text-base font-bold text-slate-900">รับของเข้าสต็อก</h3>
              <button
                type="button"
                onClick={() => !isSubmitting && setStockInItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form noValidate onSubmit={handleSubmitAddStock} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-[11px] font-bold text-indigo-600">{stockInItem.id}</p>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{stockInItem.name}</p>
                <p className="text-slate-500 mt-1">
                  คงเหลือปัจจุบัน: <b>{stockInItem.stock} {stockInItem.unit}</b>
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    จำนวนรับเข้า ({stockInItem.unit})
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-extrabold text-sm text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ผู้ตรวจเช็คสต็อก
                  </label>
                  <input
                    type="text"
                    required
                    value={checkerName}
                    onChange={(e) => setCheckerName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-slate-800 bg-slate-50"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  หมายเหตุ / แหล่งที่มาของการรับเข้า
                </label>
                <input
                  type="text"
                  required
                  value={addNote}
                  onChange={(e) => setAddNote(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setStockInItem(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'กำลังบันทึก...' : `ยืนยันรับของเข้า (+${addQty})`}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 2: เพิ่มสินค้าใหม่ (เลือกหมวดหมู่ผ่าน Dropdown ได้)
         ===================================================================== */}
      {newSkuModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">เพิ่มสินค้าใหม่</h3>
              <button
                type="button"
                onClick={() => !isSubmitting && setNewSkuModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitNewSku} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 mb-1">ชื่อสินค้า</label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={newProduct.name}
                  onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-slate-700">หมวดหมู่</label>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryError('');
                        setNewCategoryName('');
                        setCategoryModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800"
                    >
                      + เพิ่มหมวดหมู่
                    </button>
                  </div>
                  <select
                    required
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 cursor-pointer"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">หน่วยนับ</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={newProduct.unit}
                    onChange={(e) => setNewProduct({ ...newProduct, unit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ราคาขาย</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={newProduct.price}
                    onChange={(e) => setNewProduct({ ...newProduct, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">สต็อกเริ่มต้น</label>
                  <input
                    type="number"
                    min="0"
                    value={newProduct.stock}
                    onChange={(e) => setNewProduct({ ...newProduct, stock: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">จุดสั่งซื้อขั้นต่ำ</label>
                  <input
                    type="number"
                    min="0"
                    value={newProduct.min}
                    onChange={(e) => setNewProduct({ ...newProduct, min: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setNewSkuModal(false)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึกสินค้าใหม่'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal เพิ่มหมวดหมู่สินค้าใหม่
         ===================================================================== */}
      {categoryModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-indigo-50/60">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">เพิ่มหมวดหมู่สินค้าใหม่</h3>
              </div>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddCategory} className="p-5 space-y-4 text-xs">
              {categoryError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{categoryError}</span>
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  หมวดหมู่ที่มีอยู่ในระบบ ({categoryOptions.length} หมวดหมู่)
                </label>
                <div className="flex flex-wrap gap-1.5 p-3 bg-slate-50 rounded-xl border border-slate-200 max-h-32 overflow-y-auto">
                  {categoryOptions.map((cat) => (
                    <span
                      key={cat}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ชื่อหมวดหมู่ใหม่</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="เช่น อุปกรณ์คอมพิวเตอร์, แฟ้มและซองเอกสาร..."
                  value={newCategoryName}
                  onChange={(e) => {
                    setNewCategoryName(e.target.value);
                    if (categoryError) setCategoryError('');
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>บันทึกหมวดหมู่</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 3: จัดการเคลม / สินค้าตีกลับ (บังคับใส่เหตุผลทั้งคืนสต็อกและตัดสต็อก + ระบุผู้เช็ค)
         ===================================================================== */}
      {claimItem && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/60">
              <h3 className="text-base font-bold text-slate-900">
                บันทึกเคลม / สินค้าตีกลับ ({claimItem.id})
              </h3>
              <button
                type="button"
                onClick={() => !isSubmitting && setClaimItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form noValidate onSubmit={handleSubmitClaim} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <p className="font-bold text-slate-900">{claimItem.name}</p>
                <p className="text-slate-500 mt-0.5">
                  สต็อกพร้อมขายปัจจุบัน: <b>{claimItem.stock} {claimItem.unit}</b> • ของเสียสะสม:{' '}
                  <b>{claimItem.damaged || 0} {claimItem.unit}</b>
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  เลือกรูปแบบการจัดการสต็อกเคลม
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setClaimMode('restock')}
                    className={`p-2.5 rounded-xl border text-center font-bold transition-all ${
                      claimMode === 'restock'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500/20'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    + คืนสต็อกพร้อมขาย
                  </button>
                  <button
                    type="button"
                    onClick={() => setClaimMode('damaged')}
                    className={`p-2.5 rounded-xl border text-center font-bold transition-all ${
                      claimMode === 'damaged'
                        ? 'bg-rose-50 border-rose-500 text-rose-700 ring-1 ring-rose-500/20'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    - ตัดสต็อก (ของเสียชำรุด)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    จำนวน ({claimItem.unit})
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={claimQty}
                    onChange={(e) => setClaimQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ผู้ตรวจเช็คสินค้าเคลม
                  </label>
                  <input
                    type="text"
                    required
                    value={checkerName}
                    onChange={(e) => setCheckerName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-slate-800 bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  เหตุผลการเคลม (บังคับระบุทั้งกรณีคืนสต็อกและตัดสต็อก) *
                </label>
                <textarea
                  rows="2"
                  required
                  placeholder={
                    claimMode === 'restock'
                      ? 'เช่น ลูกค้าส่งคืนเนื่องจากสั่งผิดรุ่น สภาพกล่องสมบูรณ์ 100% นำกลับเข้าสต็อกพร้อมขาย'
                      : 'เช่น กล่องเปียกน้ำเสียหายจากการขนส่ง ตัดออกจากสต็อกพร้อมขายเป็นของเสีย'
                  }
                  value={claimReason}
                  onChange={(e) => setClaimReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setClaimItem(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'ยืนยันบันทึกเคลม'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 4: แก้ไขสต็อกเมื่อคีย์ผิด / ปรับยอดจากการตรวจเช็คสต็อก (Stock Adjustment)
         ===================================================================== */}
      {adjustItem && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-indigo-50/60">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  แก้ไขยอดสต็อก / ตรวจนับสต็อก ({adjustItem.id})
                </h3>
                <p className="text-[11px] text-slate-500">
                  สำหรับแก้ไขกรณีคีย์รับเข้าผิด หรือปรับยอดให้ตรงกับการตรวจเช็คสต็อกจริง
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isSubmitting && setAdjustItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSubmitAdjustment} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">{adjustItem.name}</p>
                  <p className="text-slate-500 mt-0.5">หน่วยนับ: {adjustItem.unit}</p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-400 block">ในระบบปัจจุบัน</span>
                  <span className="text-lg font-black text-indigo-700">
                    {adjustItem.stock} {adjustItem.unit}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  เลือกรูปแบบการแก้ไขสต็อก
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustMode('subtract')}
                    className={`p-2.5 rounded-xl border text-center font-bold transition-all ${
                      adjustMode === 'subtract'
                        ? 'bg-rose-50 border-rose-500 text-rose-700 ring-1 ring-rose-500/20'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    - ปรับลดสต็อก
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustMode('add')}
                    className={`p-2.5 rounded-xl border text-center font-bold transition-all ${
                      adjustMode === 'add'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500/20'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    + ปรับเพิ่มสต็อก
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustMode('exact');
                      setAdjustQty(adjustItem.stock);
                    }}
                    className={`p-2.5 rounded-xl border text-center font-bold transition-all ${
                      adjustMode === 'exact'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-700 ring-1 ring-indigo-500/20'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    ตั้งยอดคงเหลือใหม่
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {adjustMode === 'subtract'
                      ? 'จำนวนที่ต้องการหักออก (-)'
                      : adjustMode === 'add'
                      ? 'จำนวนที่ต้องการบวกเพิ่ม (+)'
                      : 'ระบุยอดคงเหลือจริงที่นับได้'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-extrabold text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ผู้เช็คสต็อก / ผู้แก้ไขครั้งนี้ *
                  </label>
                  <input
                    type="text"
                    required
                    value={checkerName}
                    onChange={(e) => setCheckerName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-slate-800 bg-slate-50"
                  />
                </div>
              </div>

              {/* แสดงผลคำนวณผลต่าง (change_qty) และยอดคงเหลือใหม่ให้ตรวจสอบก่อนบันทึก */}
              {(() => {
                const q = Number(adjustQty) || 0;
                let previewDiff = 0;
                let previewNewStock = adjustItem.stock;
                if (adjustMode === 'add') {
                  previewDiff = +q;
                  previewNewStock = adjustItem.stock + q;
                } else if (adjustMode === 'subtract') {
                  previewDiff = -q;
                  previewNewStock = Math.max(0, adjustItem.stock - q);
                } else {
                  previewDiff = q - adjustItem.stock;
                  previewNewStock = Math.max(0, q);
                }
                return (
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between">
                    <div>
                      <span className="text-slate-600 font-semibold">ผลต่าง (change_qty): </span>
                      <span
                        className={`font-extrabold ${
                          previewDiff > 0
                            ? 'text-emerald-700'
                            : previewDiff < 0
                            ? 'text-rose-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {previewDiff > 0 ? `+${previewDiff}` : previewDiff} {adjustItem.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-600 font-semibold">ยอดคงเหลือใหม่: </span>
                      <span className="font-black text-indigo-800 text-sm">
                        {previewNewStock} {adjustItem.unit}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  สาเหตุการแก้ไขสต็อก (บังคับระบุเพื่อใช้ตรวจสอบย้อนหลัง) *
                </label>
                <textarea
                  rows="2"
                  required
                  placeholder="เช่น คีย์รับของเข้าเกินไป 5 กล่องเมื่อเช้า จึงปรับลดยอดออกให้ตรงกับของจริงในคลัง"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setAdjustItem(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึกการแก้ไขสต็อก'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
