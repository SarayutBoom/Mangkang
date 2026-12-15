import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, X, Loader2 } from 'lucide-react';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import LoginView from './views/LoginView';
import DashboardView from './views/DashboardView';
import ReportsView from './views/ReportsView';
import CustomersView from './views/CustomersView';
import SalesView from './views/SalesView';
import WarehouseView from './views/WarehouseView';
import AdminView from './views/AdminView';
import { initialMonthlyTargets } from './data/mockData';
import { roleAccessMap, calculateVatBreakdown } from './utils/helpers';
import {
  getStoredToken,
  clearStoredToken,
  getMeApi,
  fetchUsersApi,
  createUserApi,
  updateUserApi,
  toggleUserStatusApi,
  fetchCustomersApi,
  createCustomerApi,
  updateCustomerApi,
  fetchProductsApi,
  fetchStockMovementsApi,
  createProductApi,
  stockInProductApi,
  adjustProductStockApi,
  recordProductClaimApi,
  fetchDocumentsApi,
  createDocumentApi,
  advanceDocumentStepApi,
  voidDocumentApi,
  fetchDashboardApi,
  updateMonthlyTargetsApi,
  fetchReportsApi,
  downloadReportCsvApi,
} from './services/api';

export default function App() {
  const [currentView, setCurrentView] = useState('dashboard');
  const [users, setUsers] = useState([]);
  const [activeUser, setActiveUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [inventory, setInventory] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [stockLogs, setStockLogs] = useState([]);
  const [dashboardData, setDashboardData] = useState(null);
  const [reportsData, setReportsData] = useState(null);
  const [monthlyTargets, setMonthlyTargets] = useState(initialMonthlyTargets);
  const [searchQuery, setSearchQuery] = useState('');

  const [toast, setToast] = useState(null);

  const showToast = (title, message, type = 'success') => {
    setToast({ title, message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.title === title ? null : prev));
    }, 3500);
  };

  // ตรวจสอบเซสชันการล็อกอินจาก JWT Token กับ Backend ตอนเปิดหน้าเว็บ
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    getMeApi(token)
      .then((res) => {
        const loggedUser = res.user;
        setActiveUser(loggedUser);
        const allowed = roleAccessMap[loggedUser.role] || ['dashboard'];
        setCurrentView(allowed[0]);
      })
      .catch(() => {
        clearStoredToken();
        setActiveUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, []);

  // โหลดข้อมูลจากฐานข้อมูล Backend เมื่อเข้าสู่ระบบสำเร็จ
  useEffect(() => {
    if (!activeUser) {
      setUsers([]);
      setCustomers([]);
      setInventory([]);
      setStockLogs([]);
      setDocuments([]);
      setDashboardData(null);
      setReportsData(null);
      return;
    }

    fetchCustomersApi()
      .then((dbCustomers) => setCustomers(dbCustomers))
      .catch((err) => showToast('ดึงข้อมูลลูกค้าไม่สำเร็จ', err.message, 'error'));

    fetchProductsApi()
      .then((dbProducts) => setInventory(dbProducts))
      .catch((err) => showToast('ดึงรายการคลังสินค้าไม่สำเร็จ', err.message, 'error'));

    fetchStockMovementsApi()
      .then((dbLogs) => setStockLogs(dbLogs))
      .catch((err) => showToast('ดึงประวัติเช็คสต็อกไม่สำเร็จ', err.message, 'error'));

    fetchDocumentsApi()
      .then((dbDocs) => setDocuments(dbDocs))
      .catch((err) => showToast('ดึงรายการเอกสารธุรกิจไม่สำเร็จ', err.message, 'error'));

    if (activeUser.role === 'Admin') {
      fetchUsersApi()
        .then((dbUsers) => setUsers(dbUsers))
        .catch((err) => showToast('ดึงข้อมูลผู้ใช้งานไม่สำเร็จ', err.message, 'error'));
    } else {
      setUsers([]);
    }
  }, [activeUser?.id, activeUser?.role]);

  // ซิงก์ข้อมูลสรุปหน้าแดชบอร์ดและหน้ารายงานจาก Backend อัตโนมัติเมื่อข้อมูลในฐานข้อมูลมีการเปลี่ยนแปลง
  useEffect(() => {
    if (!activeUser) return;
    fetchDashboardApi()
      .then((data) => {
        setDashboardData(data);
        if (data.monthlyTargets) {
          setMonthlyTargets(data.monthlyTargets);
        }
      })
      .catch((err) => showToast('ดึงข้อมูลแดชบอร์ดไม่สำเร็จ', err.message, 'error'));

    if (activeUser.role === 'Admin' || activeUser.role === 'Executive') {
      fetchReportsApi()
        .then((repData) => setReportsData(repData))
        .catch((err) => showToast('ดึงข้อมูลรายงานไม่สำเร็จ', err.message, 'error'));
    } else {
      setReportsData(null);
    }
  }, [activeUser?.id, activeUser?.role, documents, inventory, customers, stockLogs]);

  const handleLoginSuccess = (loggedUser) => {
    setActiveUser(loggedUser);
    const allowed = roleAccessMap[loggedUser.role] || ['dashboard'];
    setCurrentView(allowed[0]);
    showToast(`เข้าสู่ระบบสำเร็จ`, `ยินดีต้อนรับ ${loggedUser.name} (${loggedUser.roleLabel})`);
  };

  const handleLogout = () => {
    clearStoredToken();
    setActiveUser(null);
    setToast(null);
  };

  const applyStockSyncFromDocResponse = (res) => {
    if (res.updated_products?.length) {
      const updatedMap = new Map(res.updated_products.map((p) => [p.id, p]));
      setInventory((prev) =>
        prev.map((item) => updatedMap.get(item.id) || item)
      );
    }
    if (res.new_movements?.length) {
      setStockLogs((prev) => [...res.new_movements, ...prev]);
    }
  };

  const handleCreateDocument = async (newDocPayload) => {
    const res = await createDocumentApi(newDocPayload);
    setDocuments((prev) => [res.document, ...prev]);
    applyStockSyncFromDocResponse(res);
    showToast(
      `สร้างเอกสาร ${res.document.id} ลงฐานข้อมูลสำเร็จ`,
      res.updated_products?.length
        ? 'ตัดสต็อกสินค้าเรียบร้อยแล้ว'
        : `สถานะ: ${res.document.status}`
    );
    return res.document;
  };

  const handleAdvanceDocumentStep = async (
    sourceDoc,
    targetTypeCode,
    flowConditionInput,
    issueDateISO
  ) => {
    try {
      const res = await advanceDocumentStepApi(sourceDoc.id, {
        target_type_code: targetTypeCode,
        flow_condition: flowConditionInput || sourceDoc.flowCondition || 'pay_first',
        issue_date: issueDateISO || null,
      });
      setDocuments((prev) => [
        res.document,
        ...prev.filter((d) => d.id !== res.removed_doc_id),
      ]);
      applyStockSyncFromDocResponse(res);
      showToast(
        `ออกเอกสาร ${res.document.id} สำเร็จ`,
        res.updated_products?.length
          ? 'อ้างอิงเอกสารเดิมและตัดสต็อกเรียบร้อยแล้ว'
          : `สถานะ: ${res.document.status}`
      );
      return res.document;
    } catch (err) {
      showToast('ไม่สามารถส่งต่อขั้นตอนเอกสารได้', err.message, 'error');
      throw err;
    }
  };

  const handleVoidDocument = async (docId, reason) => {
    const res = await voidDocumentApi(docId, reason);
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? res.document : d))
    );
    applyStockSyncFromDocResponse(res);
    showToast(
      `ยกเลิกเอกสาร ${docId} แล้ว`,
      res.stock_returned
        ? 'บวกสต็อกคืนเข้าคลังในฐานข้อมูลเรียบร้อยแล้ว'
        : 'เปลี่ยนสถานะเป็นยกเลิกในฐานข้อมูลแล้ว'
    );
    return res.document;
  };

  const handleAddStock = async (sku, qty, note, checkerName) => {
    const res = await stockInProductApi(sku, {
      quantity: qty,
      checker_name: checkerName || activeUser.name,
      note: note || 'รับสินค้าเข้าคลัง',
    });
    setInventory((prev) =>
      prev.map((item) => (item.id === sku ? res.product : item))
    );
    if (res.movement) {
      setStockLogs((prev) => [res.movement, ...prev]);
    }
    showToast('รับสินค้าเข้าคลังสำเร็จ', `${res.product.name} (+${qty})`);
  };

  const handleCreateProduct = async (prodData) => {
    const res = await createProductApi(prodData);
    setInventory((prev) => [res.product, ...prev]);
    if (res.movement) {
      setStockLogs((prev) => [res.movement, ...prev]);
    }
    showToast('เพิ่มสินค้าใหม่ลงฐานข้อมูลสำเร็จ', `${res.product.id}: ${res.product.name}`);
  };

  // บันทึกการเคลมสินค้า พร้อมเหตุผล และผู้ตรวจเช็คลงฐานข้อมูล (ทั้งคืนสต็อกและตัดเป็นของเสีย)
  const handleRecordClaim = async (sku, qty, mode, reason, checkerName) => {
    const res = await recordProductClaimApi(sku, {
      claim_mode: mode,
      quantity: qty,
      checker_name: checkerName || activeUser.name,
      reason,
    });
    setInventory((prev) =>
      prev.map((item) => (item.id === sku ? res.product : item))
    );
    if (res.movement) {
      setStockLogs((prev) => [res.movement, ...prev]);
    }
    showToast(
      'บันทึกเคลมลงฐานข้อมูลสำเร็จ',
      `${res.product.name} (${mode === 'restock' ? `+${qty}` : `-${qty}`}) โดย ${res.movement?.actor || activeUser.name}`
    );
  };

  // แก้ไขยอดสต็อกกรณีคีย์ผิด หรือปรับปรุงจากการตรวจนับสต็อกลงฐานข้อมูล พร้อมเหตุผลและผู้เช็คสต็อก
  const handleAdjustStock = async (sku, adjustMode, qtyInput, reason, checkerName) => {
    const res = await adjustProductStockApi(sku, {
      adjust_mode: adjustMode,
      quantity: qtyInput,
      checker_name: checkerName || activeUser.name,
      reason,
    });
    setInventory((prev) =>
      prev.map((item) => (item.id === sku ? res.product : item))
    );
    if (res.movement) {
      setStockLogs((prev) => [res.movement, ...prev]);
    }
    const changeQty = res.movement?.qty ?? 0;
    showToast(
      'ปรับปรุงยอดสต็อกลงฐานข้อมูลแล้ว',
      `${res.product.name}: ${changeQty > 0 ? `+${changeQty}` : changeQty} (คงเหลือใหม่ ${res.product.stock}) • ผู้เช็ค: ${res.movement?.actor || activeUser.name}`
    );
  };

  const handleSaveCustomer = async (custData, existingId) => {
    if (existingId) {
      const updatedCustomer = await updateCustomerApi(existingId, custData);
      setCustomers((prev) =>
        prev.map((c) => (c.id === existingId ? updatedCustomer : c))
      );
      // อัปเดต VAT เฉพาะเอกสารสเต็ป 1 (ใบเสนอราคาที่ยังรอการตัดสินใจ) ส่วนเอกสารสเต็ป 2-4 ที่ยืนยันไปแล้วจะคงข้อมูล VAT เดิมไว้ไม่เปลี่ยนแปลงย้อนหลัง
      setDocuments((prevDocs) =>
        prevDocs.map((doc) => {
          if (doc.customerId === existingId && doc.status === 'รอการตัดสินใจ') {
            const rawSum = (doc.items || []).reduce((s, i) => s + i.qty * i.price, 0);
            const newVatCond = updatedCustomer.vatCondition || 'vat_out';
            const { subtotal, vatAmount, grandTotal } = calculateVatBreakdown(
              rawSum,
              newVatCond
            );
            return {
              ...doc,
              customer: updatedCustomer.name,
              taxId: updatedCustomer.taxId,
              vatCondition: newVatCond,
              subtotal,
              vatAmount,
              amount: grandTotal,
            };
          }
          return doc;
        })
      );
      showToast(
        'บันทึกข้อมูลลูกค้าลงฐานข้อมูลแล้ว',
        'เอกสารใหม่จะใช้ VAT ล่าสุด (เอกสารที่ยืนยันแล้วคงข้อมูลเดิม)'
      );
    } else {
      const createdCustomer = await createCustomerApi(custData);
      setCustomers((prev) => [createdCustomer, ...prev]);
      showToast('เพิ่มลูกค้าใหม่สำเร็จ', `${createdCustomer.id}: ${createdCustomer.name}`);
    }
  };

  const handleSaveUser = async (userData, existingId) => {
    if (existingId) {
      const updatedUser = await updateUserApi(existingId, userData);
      setUsers((prev) =>
        prev.map((u) => (u.id === existingId ? updatedUser : u))
      );
      if (activeUser?.id === existingId) {
        setActiveUser(updatedUser);
      }
      showToast('บันทึกข้อมูลผู้ใช้ลงฐานข้อมูลแล้ว', updatedUser.name);
    } else {
      const createdUser = await createUserApi(userData);
      setUsers((prev) => [...prev, createdUser]);
      showToast(
        'เพิ่มผู้ใช้งานใหม่สำเร็จ',
        `${createdUser.name} (${createdUser.email}) ใช้ล็อกอินได้ทันที`
      );
    }
  };

  const handleToggleUserStatus = async (userId) => {
    try {
      const updatedUser = await toggleUserStatusApi(userId);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? updatedUser : u))
      );
      showToast(
        updatedUser.status === 'ใช้งานปกติ' ? 'เปิดใช้งานบัญชีแล้ว' : 'ระงับสิทธิ์การใช้งานแล้ว',
        `${updatedUser.name} (${updatedUser.status})`
      );
    } catch (err) {
      showToast('ไม่สามารถเปลี่ยนสถานะได้', err.message, 'error');
    }
  };

  // บันทึกเป้าหมายยอดขายรายเดือนที่ผู้บริหารหรือผู้ดูแลระบบกำหนดลง Backend API
  const handleSaveMonthlyTargets = async (year, updatedYearMap, noteText) => {
    const updatedTargets = await updateMonthlyTargetsApi({
      year,
      targets: updatedYearMap,
      note: noteText,
    });
    setMonthlyTargets(updatedTargets);
    setDashboardData((prev) =>
      prev ? { ...prev, monthlyTargets: updatedTargets } : prev
    );
    setReportsData((prev) =>
      prev ? { ...prev, monthlyTargets: updatedTargets } : prev
    );
    showToast(
      `บันทึกเป้าหมายยอดขายปี ${year} สำเร็จ`,
      `กำหนดโดย ${updatedTargets.updatedBy}`
    );
    return updatedTargets;
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center gap-2.5 text-sm font-bold text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>กำลังตรวจสอบสถานะผู้ใช้งาน...</span>
      </div>
    );
  }

  if (!activeUser) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="print-unlock flex h-screen bg-slate-50 font-sans overflow-hidden">
      <Sidebar
        currentView={currentView}
        setCurrentView={setCurrentView}
        activeUser={activeUser}
        inventory={inventory}
      />

      <div className="print-unlock flex-1 flex flex-col overflow-hidden relative">
        <Header
          activeUser={activeUser}
          onLogout={handleLogout}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          inventory={inventory}
          documents={documents}
          setCurrentView={setCurrentView}
        />

        {toast && (
          <div className="no-print fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-200">
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <div className="text-xs">
              <span className="font-bold">{toast.title}</span>
              {toast.message && <span className="text-slate-300 ml-1.5">• {toast.message}</span>}
            </div>
            <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white ml-2">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="print-unlock flex-1 overflow-y-auto p-6 md:p-8">
          <div className="print-unlock max-w-7xl mx-auto">
            {currentView === 'dashboard' && (
              <DashboardView
                dashboardData={dashboardData}
                inventory={inventory}
                documents={documents}
                stockLogs={stockLogs}
                activeUser={activeUser}
                monthlyTargets={monthlyTargets}
                onSaveMonthlyTargets={handleSaveMonthlyTargets}
                setCurrentView={setCurrentView}
              />
            )}
            {currentView === 'reports' && (
              <ReportsView
                reportsData={reportsData}
                documents={documents}
                inventory={inventory}
                customers={customers}
                stockLogs={stockLogs}
                activeUser={activeUser}
                monthlyTargets={monthlyTargets}
                onSaveMonthlyTargets={handleSaveMonthlyTargets}
                onExportReportCsv={downloadReportCsvApi}
                onNotify={showToast}
              />
            )}
            {currentView === 'sales' && (
              <SalesView
                documents={documents}
                customers={customers}
                inventory={inventory}
                activeUser={activeUser}
                onCreateDocument={handleCreateDocument}
                onAdvanceDocumentStep={handleAdvanceDocumentStep}
                onVoidDocument={handleVoidDocument}
              />
            )}
            {currentView === 'customers' && (
              <CustomersView
                customers={customers}
                onSaveCustomer={handleSaveCustomer}
              />
            )}
            {currentView === 'warehouse' && (
              <WarehouseView
                inventory={inventory}
                stockLogs={stockLogs}
                activeUser={activeUser}
                onAddStock={handleAddStock}
                onCreateProduct={handleCreateProduct}
                onRecordClaim={handleRecordClaim}
                onAdjustStock={handleAdjustStock}
              />
            )}
            {currentView === 'admin' && (
              <AdminView
                users={users}
                activeUser={activeUser}
                onSaveUser={handleSaveUser}
                onToggleUserStatus={handleToggleUserStatus}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
