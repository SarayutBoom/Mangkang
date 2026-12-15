import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import DashboardView from './views/DashboardView';
import ReportsView from './views/ReportsView';
import CustomersView from './views/CustomersView';
import SalesView from './views/SalesView';
import WarehouseView from './views/WarehouseView';
import AdminView from './views/AdminView';
import {
  initialInventoryData,
  initialCustomerData,
  initialDocumentData,
  initialStockLogs,
  initialUserData,
  initialMonthlyTargets,
} from './data/mockData';
import { roleAccessMap } from './utils/helpers';

export default function App() {
  const [currentView, setCurrentView] = useState('dashboard');
  const [users, setUsers] = useState(initialUserData);
  const [activeUser, setActiveUser] = useState(initialUserData[0]);

  const [inventory, setInventory] = useState(initialInventoryData);
  const [customers, setCustomers] = useState(initialCustomerData);
  const [documents, setDocuments] = useState(initialDocumentData);
  const [stockLogs, setStockLogs] = useState(initialStockLogs);
  const [monthlyTargets, setMonthlyTargets] = useState(initialMonthlyTargets);
  const [searchQuery, setSearchQuery] = useState('');

  const [toast, setToast] = useState(null);

  const showToast = (title, message, type = 'success') => {
    setToast({ title, message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.title === title ? null : prev));
    }, 3500);
  };

  const handleSelectUser = (user) => {
    setActiveUser(user);
    const allowed = roleAccessMap[user.role] || ['dashboard'];
    if (!allowed.includes(currentView)) {
      setCurrentView(allowed[0]);
    }
    showToast(`สลับเป็น ${user.name}`, `สิทธิ์: ${user.roleLabel}`);
  };

  const handleCreateDocument = (newDocPayload) => {
    const prefix = newDocPayload.docTypeCode;
    const sameTypeDocs = documents.filter((d) => d.docTypeCode === prefix);
    const nextNum = String(sameTypeDocs.length + 1).padStart(3, '0');
    const docId = `${prefix}-2026-${nextNum}`;

    const { actuallyDeductNow, ...restPayload } = newDocPayload;

    const createdDoc = {
      id: docId,
      date: '15 พ.ย. 2026',
      createdBy: activeUser.name,
      ...restPayload,
    };

    if (actuallyDeductNow) {
      setInventory((prevInv) =>
        prevInv.map((invItem) => {
          const totalUsed = newDocPayload.items
            .filter((x) => x.sku === invItem.id)
            .reduce((s, x) => s + x.qty, 0);
          if (totalUsed > 0) {
            return { ...invItem, stock: invItem.stock - totalUsed };
          }
          return invItem;
        })
      );

      const docDateStr = createdDoc.date || '15 พ.ย. 2026';
      const docMonthStr = docDateStr.split(' ').slice(1).join(' ') || 'พ.ย. 2026';
      const newLogs = newDocPayload.items.map((item, i) => ({
        id: `LOG-${Date.now()}-${i}`,
        date: docDateStr,
        time: '15:50',
        month: docMonthStr,
        type: 'ตัดสต็อกขาย',
        sku: item.sku,
        productName: item.name,
        qty: -item.qty,
        ref: docId,
        actor: activeUser.name,
        note: `ตัดสต็อกตามใบแจ้งหนี้ ${docId}`,
      }));
      setStockLogs((prev) => [...newLogs, ...prev]);
    }

    setDocuments((prev) => [createdDoc, ...prev]);
    showToast(
      `สร้างเอกสาร ${docId} สำเร็จ`,
      actuallyDeductNow ? 'ตัดสต็อกสินค้าเรียบร้อยแล้ว' : `สถานะ: ${createdDoc.status}`
    );
  };

  const handleAdvanceDocumentStep = (
    sourceDoc,
    targetTypeCode,
    flowConditionInput,
    customDateStr
  ) => {
    const flowCond = flowConditionInput || sourceDoc.flowCondition || 'pay_first';
    const nextDate = customDateStr || '15 พ.ย. 2026';

    // 1. จาก ใบเสนอราคา (QT) -> ไป ใบแจ้งหนี้ (INV): จุดตัดสต็อกทันที! พร้อมระบุเงื่อนไขว่า รับเงินก่อนส่งของ (pay_first) หรือ ส่งของก่อนรับเงิน (ship_first)
    if (targetTypeCode === 'INV') {
      for (const item of sourceDoc.items || []) {
        const invItem = inventory.find((i) => i.id === item.sku);
        if (!invItem || invItem.stock < item.qty) {
          showToast(
            'สต็อกไม่เพียงพอ',
            `${item.name} เหลือเพียง ${invItem?.stock || 0} ${item.unit}`,
            'error'
          );
          return;
        }
      }

      setDocuments((prev) => prev.filter((d) => d.id !== sourceDoc.id));
      handleCreateDocument({
        step: 2,
        docTypeCode: 'INV',
        refDocId: sourceDoc.id,
        type: 'ใบแจ้งหนี้',
        date: nextDate,
        customerId: sourceDoc.customerId,
        customer: sourceDoc.customer,
        taxId: sourceDoc.taxId,
        vatCondition: sourceDoc.vatCondition || 'vat_out',
        flowCondition: flowCond,
        subtotal: sourceDoc.subtotal,
        vatAmount: sourceDoc.vatAmount,
        amount: sourceDoc.amount,
        status:
          flowCond === 'ship_first'
            ? 'รอจัดส่ง (เครดิตส่งของก่อน)'
            : 'รอชำระเงิน (ก่อนส่งของ)',
        stockDeducted: true,
        actuallyDeductNow: true,
        items: sourceDoc.items,
      });
      return;
    }

    // 2. ออก ใบเสร็จรับเงิน (RE)
    // - กรณี pay_first (รับเงินก่อนส่งของ): อ้างอิงจาก INV -> สถานะเป็น 'ชำระเงินแล้ว / รอคลังจัดส่ง'
    // - กรณี ship_first (ส่งของก่อนรับเงิน): อ้างอิงจาก DO ที่ส่งของแล้ว -> สถานะเป็น 'เสร็จสิ้น' (ปิดจ๊อบ)
    if (targetTypeCode === 'RE') {
      const isFinishingAfterDelivery = sourceDoc.docTypeCode === 'DO';
      setDocuments((prev) => prev.filter((d) => d.id !== sourceDoc.id));
      handleCreateDocument({
        step: isFinishingAfterDelivery ? 4 : 3,
        docTypeCode: 'RE',
        refDocId: sourceDoc.id,
        type: 'ใบเสร็จรับเงิน',
        date: nextDate,
        customerId: sourceDoc.customerId,
        customer: sourceDoc.customer,
        taxId: sourceDoc.taxId,
        vatCondition: sourceDoc.vatCondition || 'vat_out',
        flowCondition: flowCond,
        subtotal: sourceDoc.subtotal,
        vatAmount: sourceDoc.vatAmount,
        amount: sourceDoc.amount,
        status: isFinishingAfterDelivery
          ? 'เสร็จสิ้น'
          : 'ชำระเงินแล้ว / รอคลังจัดส่ง',
        stockDeducted: !isFinishingAfterDelivery,
        actuallyDeductNow: false,
        items: sourceDoc.items,
      });
      return;
    }

    // 3. ออก ใบส่งของ (DO) โดยฝ่ายคลังสินค้า
    // - กรณี pay_first (รับเงินก่อนส่งของ): อ้างอิงจาก RE ที่รับเงินแล้ว -> สถานะเป็น 'เสร็จสิ้น' (ส่งของจบงาน)
    // - กรณี ship_first (ส่งของก่อนรับเงิน): อ้างอิงจาก INV -> สถานะเป็น 'จัดส่งแล้ว / รอชำระเงิน'
    if (targetTypeCode === 'DO') {
      const isFinishingAfterPaid = sourceDoc.docTypeCode === 'RE';
      setDocuments((prev) => prev.filter((d) => d.id !== sourceDoc.id));
      handleCreateDocument({
        step: isFinishingAfterPaid ? 4 : 3,
        docTypeCode: 'DO',
        refDocId: sourceDoc.id,
        type: 'ใบส่งของ',
        date: nextDate,
        customerId: sourceDoc.customerId,
        customer: sourceDoc.customer,
        taxId: sourceDoc.taxId,
        vatCondition: sourceDoc.vatCondition || 'vat_out',
        flowCondition: flowCond,
        subtotal: sourceDoc.subtotal,
        vatAmount: sourceDoc.vatAmount,
        amount: sourceDoc.amount,
        status: isFinishingAfterPaid
          ? 'เสร็จสิ้น'
          : 'จัดส่งแล้ว / รอชำระเงิน',
        stockDeducted: !isFinishingAfterPaid,
        actuallyDeductNow: false,
        items: sourceDoc.items,
      });
    }
  };

  const handleVoidDocument = (docId, reason) => {
    const targetDoc = documents.find((d) => d.id === docId);
    if (!targetDoc || targetDoc.status === 'ยกเลิก') return;

    const shouldReturnStock =
      targetDoc.stockDeducted ||
      targetDoc.docTypeCode === 'INV' ||
      targetDoc.docTypeCode === 'DO' ||
      (targetDoc.docTypeCode === 'RE' && targetDoc.status !== 'เสร็จสิ้น');

    if (shouldReturnStock && targetDoc.items) {
      setInventory((prevInv) =>
        prevInv.map((invItem) => {
          const returnedQty = targetDoc.items
            .filter((x) => x.sku === invItem.id)
            .reduce((s, x) => s + x.qty, 0);
          if (returnedQty > 0) {
            return { ...invItem, stock: invItem.stock + returnedQty };
          }
          return invItem;
        })
      );

      const returnLogs = targetDoc.items.map((item, i) => ({
        id: `LOG-VOID-${Date.now()}-${i}`,
        date: '15 พ.ย. 2026',
        time: '15:55',
        month: 'พ.ย. 2026',
        type: 'คืนสต็อก (Void)',
        sku: item.sku,
        productName: item.name,
        qty: +item.qty,
        ref: docId,
        actor: activeUser.name,
        note: reason || 'ยกเลิกเอกสารและดึงสต็อกคืนคลัง',
      }));
      setStockLogs((prev) => [...returnLogs, ...prev]);
    }

    setDocuments((prev) =>
      prev.map((d) =>
        d.id === docId
          ? {
              ...d,
              status: 'ยกเลิก',
              stockDeducted: false,
              voidReason: reason,
            }
          : d
      )
    );

    showToast(
      `ยกเลิกเอกสาร ${docId} แล้ว`,
      shouldReturnStock ? 'บวกสต็อกคืนเข้าคลังเรียบร้อยแล้ว' : 'เปลี่ยนสถานะเป็นยกเลิกแล้ว'
    );
  };

  const handleAddStock = (sku, qty, note, checkerName) => {
    const targetProd = inventory.find((i) => i.id === sku);
    if (!targetProd) return;

    setInventory((prev) =>
      prev.map((item) =>
        item.id === sku
          ? {
              ...item,
              stock: item.stock + qty,
              updatedDate: '15 พ.ย. 2026',
            }
          : item
      )
    );

    const newLog = {
      id: `LOG-IN-${Date.now()}`,
      date: '15 พ.ย. 2026',
      time: '15:35',
      month: 'พ.ย. 2026',
      type: 'รับเข้าคลัง',
      sku,
      productName: targetProd.name,
      qty: +qty,
      ref: 'STOCK-IN',
      actor: checkerName || activeUser.name,
      note: note || 'รับสินค้าเข้าคลัง',
    };
    setStockLogs((prev) => [newLog, ...prev]);
    showToast('รับสินค้าเข้าคลังสำเร็จ', `${targetProd.name} (+${qty})`);
  };

  const handleCreateProduct = (prodData) => {
    const nextIdx = String(inventory.length + 1).padStart(2, '0');
    const newSku = `SKU-E${nextIdx}`;
    setInventory((prev) => [
      { id: newSku, damaged: 0, updatedDate: '15 พ.ย. 2026', ...prodData },
      ...prev,
    ]);
    showToast('เพิ่มสินค้าใหม่สำเร็จ', `${newSku}: ${prodData.name}`);
  };

  // บันทึกการเคลมสินค้า พร้อมเหตุผล และผู้ตรวจเช็ค (ไม่ว่าจะคืนสต็อกหรือตัดเป็นของเสีย)
  const handleRecordClaim = (sku, qty, mode, reason, checkerName) => {
    const targetProd = inventory.find((i) => i.id === sku);
    if (!targetProd) return;

    setInventory((prev) =>
      prev.map((item) => {
        if (item.id !== sku) return item;
        if (mode === 'restock') {
          return { ...item, stock: item.stock + qty, updatedDate: '15 พ.ย. 2026' };
        }
        return {
          ...item,
          stock: Math.max(0, item.stock - qty),
          damaged: (item.damaged || 0) + qty,
          updatedDate: '15 พ.ย. 2026',
        };
      })
    );

    const newLog = {
      id: `LOG-CLAIM-${Date.now()}`,
      date: '15 พ.ย. 2026',
      time: '15:40',
      month: 'พ.ย. 2026',
      type: mode === 'restock' ? 'คืนสต็อกเคลม' : 'ตัดสต็อกเคลม (ของเสีย)',
      sku,
      productName: targetProd.name,
      qty: mode === 'restock' ? +qty : -qty,
      ref: 'CLAIM',
      actor: checkerName || activeUser.name,
      note: reason || (mode === 'restock' ? 'รับคืนสินค้าสภาพดีเข้าสต็อก' : 'ตัดสต็อกสินค้าชำรุดเสียหาย'),
    };
    setStockLogs((prev) => [newLog, ...prev]);
    showToast(
      'บันทึกเคลมสำเร็จ',
      `${targetProd.name} (${mode === 'restock' ? `+${qty}` : `-${qty}`}) โดย ${checkerName || activeUser.name}`
    );
  };

  // แก้ไขยอดสต็อกกรณีคีย์ผิด หรือปรับปรุงจากการตรวจนับสต็อก (Stock Adjustment) พร้อมเหตุผลและผู้เช็คสต็อก
  const handleAdjustStock = (sku, adjustMode, qtyInput, reason, checkerName) => {
    const targetProd = inventory.find((i) => i.id === sku);
    if (!targetProd) return;

    let changeQty = 0;
    let newStock = targetProd.stock;

    if (adjustMode === 'add') {
      changeQty = +qtyInput;
      newStock = targetProd.stock + qtyInput;
    } else if (adjustMode === 'subtract') {
      changeQty = -Math.min(targetProd.stock, qtyInput);
      newStock = Math.max(0, targetProd.stock - qtyInput);
    } else if (adjustMode === 'exact') {
      changeQty = qtyInput - targetProd.stock;
      newStock = Math.max(0, qtyInput);
    }

    if (changeQty === 0) return;

    setInventory((prev) =>
      prev.map((item) =>
        item.id === sku
          ? { ...item, stock: newStock, updatedDate: '15 พ.ย. 2026' }
          : item
      )
    );

    const newLog = {
      id: `LOG-ADJ-${Date.now()}`,
      date: '15 พ.ย. 2026',
      time: '16:00',
      month: 'พ.ย. 2026',
      type: changeQty > 0 ? 'ปรับเพิ่มสต็อก (แก้ไข)' : 'ปรับลดสต็อก (แก้ไข)',
      sku,
      productName: targetProd.name,
      qty: changeQty,
      ref: 'ADJ-CHECK',
      actor: checkerName || activeUser.name,
      note: reason,
    };
    setStockLogs((prev) => [newLog, ...prev]);
    showToast(
      'ปรับปรุงยอดสต็อกเรียบร้อยแล้ว',
      `${targetProd.name}: ${changeQty > 0 ? `+${changeQty}` : changeQty} (คงเหลือใหม่ ${newStock}) • ผู้เช็ค: ${checkerName || activeUser.name}`
    );
  };

  const handleSaveCustomer = (custData, existingId) => {
    if (existingId) {
      setCustomers((prev) =>
        prev.map((c) => (c.id === existingId ? { ...c, ...custData } : c))
      );
      // อัปเดต VAT เฉพาะเอกสารสเต็ป 1 (ใบเสนอราคาที่ยังรอการตัดสินใจ) ส่วนเอกสารสเต็ป 2-4 ที่ยืนยันไปแล้วจะคงข้อมูล VAT เดิมไว้ไม่เปลี่ยนแปลงย้อนหลัง
      setDocuments((prevDocs) =>
        prevDocs.map((doc) => {
          if (doc.customerId === existingId && doc.status === 'รอการตัดสินใจ') {
            const rawSum = (doc.items || []).reduce((s, i) => s + i.qty * i.price, 0);
            const newVatCond = custData.vatCondition || 'vat_out';
            let subtotal = rawSum;
            let vatAmount = rawSum * 0.07;
            let amount = rawSum + vatAmount;
            if (newVatCond === 'vat_in') {
              subtotal = rawSum / 1.07;
              vatAmount = rawSum - subtotal;
              amount = rawSum;
            } else if (newVatCond === 'no_vat') {
              subtotal = rawSum;
              vatAmount = 0;
              amount = rawSum;
            }
            return {
              ...doc,
              customer: custData.name,
              taxId: custData.taxId,
              vatCondition: newVatCond,
              subtotal,
              vatAmount,
              amount,
            };
          }
          return doc;
        })
      );
      showToast(
        'บันทึกข้อมูลลูกค้าแล้ว',
        'เอกสารใหม่จะใช้ VAT ล่าสุด (เอกสารที่ยืนยันแล้วจะคงข้อมูลเดิม)'
      );
    } else {
      const newId = `CUST-${String(customers.length + 1).padStart(3, '0')}`;
      setCustomers((prev) => [{ id: newId, ...custData }, ...prev]);
      showToast('เพิ่มลูกค้าใหม่แล้ว', custData.name);
    }
  };

  const handleSaveUser = (userData, existingId) => {
    if (existingId) {
      setUsers((prev) =>
        prev.map((u) => (u.id === existingId ? { ...u, ...userData } : u))
      );
      showToast('บันทึกข้อมูลผู้ใช้แล้ว', userData.name);
    } else {
      const newId = `U-${String(users.length + 1).padStart(3, '0')}`;
      setUsers((prev) => [
        ...prev,
        { id: newId, status: 'ใช้งานปกติ', ...userData },
      ]);
      showToast('เพิ่มผู้ใช้งานแล้ว', userData.name);
    }
  };

  const handleToggleUserStatus = (userId) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              status: u.status === 'ใช้งานปกติ' ? 'ระงับการใช้งาน' : 'ใช้งานปกติ',
            }
          : u
      )
    );
  };

  // บันทึกเป้าหมายยอดขายรายเดือนที่ผู้บริหารหรือผู้ดูแลระบบกำหนด
  const handleSaveMonthlyTargets = (year, updatedYearMap, noteText) => {
    setMonthlyTargets((prev) => ({
      ...prev,
      updatedBy: `${activeUser.name} (${activeUser.roleLabel})`,
      updatedAt: '15 พ.ย. 2026',
      note: noteText || prev.note,
      targetsByYear: {
        ...prev.targetsByYear,
        [year]: updatedYearMap,
      },
    }));
    showToast(
      `บันทึกเป้าหมายยอดขายปี ${year} สำเร็จ`,
      `กำหนดโดย ${activeUser.name}`
    );
  };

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
          users={users}
          onSelectUser={handleSelectUser}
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
                documents={documents}
                inventory={inventory}
                customers={customers}
                stockLogs={stockLogs}
                activeUser={activeUser}
                monthlyTargets={monthlyTargets}
                onSaveMonthlyTargets={handleSaveMonthlyTargets}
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
