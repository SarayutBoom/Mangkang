import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit3,
  X,
  Search,
  Building2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  getVatConditionLabel,
  getVatConditionStyle,
  PaginationBar,
} from '../utils/helpers';
import { fetchCustomersPageApi } from '../services/api';

export default function CustomersView({ customers, onSaveCustomer }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [vatTabFilter, setVatTabFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [pagedCustomersState, setPagedCustomersState] = useState(null);

  // ดึงข้อมูลลูกค้าแบบ Server-Side Pagination (ทีละ Page) จาก Backend
  useEffect(() => {
    let cancelled = false;
    fetchCustomersPageApi({
      page: currentPage,
      page_size: pageSize,
      vat_condition: vatTabFilter,
      search: searchQuery,
    })
      .then((res) => {
        if (!cancelled) setPagedCustomersState(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentPage, pageSize, vatTabFilter, searchQuery, customers]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    type: 'นิติบุคคล',
    vatCondition: 'vat_out', // 'vat_out' | 'vat_in' | 'no_vat'
    contactPerson: '',
    contact: '',
    taxId: '',
    address: '',
    creditTerm: 30,
  });

  const handleOpenAdd = () => {
    setEditingCustomer(null);
    setFormData({
      name: '',
      type: 'นิติบุคคล',
      vatCondition: 'vat_out',
      contactPerson: '',
      contact: '',
      taxId: '',
      address: '',
      creditTerm: 30,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleOpenEdit = (cust) => {
    setEditingCustomer(cust);
    setFormData({
      name: cust.company_name ?? cust.name ?? '',
      type: cust.customer_type ?? cust.type ?? 'นิติบุคคล',
      vatCondition: cust.vat_condition ?? cust.vatCondition ?? 'vat_out',
      contactPerson: cust.contact_person ?? cust.contactPerson ?? '',
      contact: cust.phone ?? cust.contact ?? '',
      taxId: cust.tax_id ?? cust.taxId ?? '',
      address: cust.address ?? '',
      creditTerm: cust.credit_term_days ?? cust.creditTerm ?? 30,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim()) {
      setFormError('กรุณาระบุชื่อบริษัทหรือหน่วยงานของลูกค้า');
      return;
    }
    if (!formData.taxId.trim()) {
      setFormError('กรุณาระบุเลขประจำตัวผู้เสียภาษี');
      return;
    }
    if (formData.taxId.trim().length > 13) {
      setFormError('เลขประจำตัวผู้เสียภาษีต้องไม่เกิน 13 หลัก');
      return;
    }
    if (!formData.contact.trim()) {
      setFormError('กรุณาระบุเบอร์ติดต่อ');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSaveCustomer(
        {
          company_name: formData.name.trim(),
          customer_type: formData.type,
          vat_condition: formData.vatCondition,
          tax_id: formData.taxId.trim(),
          phone: formData.contact.trim(),
          contact_person: formData.contactPerson.trim(),
          address: formData.address.trim(),
          credit_term_days: Number(formData.creditTerm) || 0,
        },
        editingCustomer?.id
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูลลูกค้า');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const vatCond = c.vat_condition ?? c.vatCondition;
    if (vatTabFilter !== 'ALL' && vatCond !== vatTabFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    const idStr = (c.customer_id ?? c.id ?? '').toLowerCase();
    const nameStr = (c.company_name ?? c.name ?? '').toLowerCase();
    const taxStr = (c.tax_id ?? c.taxId ?? '').toLowerCase();
    return (
      !q ||
      idStr.includes(q) ||
      nameStr.includes(q) ||
      taxStr.includes(q)
    );
  });

  const vatOptions = [
    { id: 'vat_out', label: 'VAT นอก (7%)', desc: 'ราคาสินค้า + VAT 7%' },
    { id: 'vat_in', label: 'VAT ใน (7%)', desc: 'ราคารวม VAT 7% แล้ว' },
    { id: 'no_vat', label: 'ไม่มี VAT', desc: 'ไม่คิดภาษี (0%)' },
  ];

  const customerTypes = ['นิติบุคคล', 'ราชการ', 'บุคคลธรรมดา'];

  return (
    <div className="space-y-5 animate-in fade-in duration-500">
      {/* Unified Table Header Toolbar (รูปแบบมาตรฐานเดียวกันกับ Mockup) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 pt-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <button
              type="button"
              className="flex items-center gap-2 pb-3.5 text-xs font-bold border-b-2 border-indigo-600 text-indigo-600"
            >
              <Building2 className="w-4 h-4" />
              <span>ฐานข้อมูลลูกค้าทั้งหมด ({customers.length})</span>
            </button>
          </div>
          <div className="pb-3 sm:pb-3.5">
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" /> เพิ่มลูกค้าใหม่
            </button>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
            {[
              { id: 'ALL', label: `ทั้งหมด (${customers.length})` },
              { id: 'vat_out', label: 'VAT นอก (7%)' },
              { id: 'vat_in', label: 'VAT ใน (7%)' },
              { id: 'no_vat', label: 'ไม่มี VAT' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setVatTabFilter(t.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  vatTabFilter === t.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="ค้นหาชื่อลูกค้า, เลขผู้เสียภาษี..."
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100 text-xs text-slate-500">
                <th className="p-4 font-semibold">รหัส</th>
                <th className="p-4 font-semibold">ชื่อลูกค้า / บริษัท</th>
                <th className="p-4 font-semibold">เบอร์ติดต่อ</th>
                <th className="p-4 font-semibold">เลขผู้เสียภาษี</th>
                <th className="p-4 font-semibold text-center">รูปแบบภาษี (VAT)</th>
                <th className="p-4 font-semibold text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {(pagedCustomersState ? pagedCustomersState.items : filteredCustomers.slice((currentPage - 1) * pageSize, currentPage * pageSize)).length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลลูกค้าที่ตรงตามเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                (pagedCustomersState
                  ? pagedCustomersState.items
                  : filteredCustomers.slice((currentPage - 1) * pageSize, currentPage * pageSize)
                ).map((c) => {
                    const custId = c.customer_id ?? c.id;
                    const custName = c.company_name ?? c.name;
                    const custType = c.customer_type ?? c.type ?? 'นิติบุคคล';
                    const custCredit = c.credit_term_days ?? c.creditTerm ?? 30;
                    const custPhone = c.phone ?? c.contact;
                    const custPerson = c.contact_person ?? c.contactPerson;
                    const custTaxId = c.tax_id ?? c.taxId;
                    const custVat = c.vat_condition ?? c.vatCondition;

                    return (
                      <tr key={custId} className="hover:bg-slate-50/60 transition-colors">
                        <td className="p-4 font-bold text-indigo-600 text-xs">{custId}</td>
                        <td className="p-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-slate-900">{custName}</p>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                              {custType} • เครดิต {custCredit} วัน
                            </span>
                          </div>
                          {c.address && (
                            <p className="text-xs text-slate-400 mt-0.5">{c.address}</p>
                          )}
                        </td>
                        <td className="p-4 text-xs text-slate-600">
                          {custPhone} {custPerson ? `(${custPerson})` : ''}
                        </td>
                        <td className="p-4 font-mono text-xs text-slate-600">{custTaxId}</td>
                        <td className="p-4 text-center">
                          <span
                            className={`inline-block text-xs font-bold px-2.5 py-0.5 rounded-full border ${getVatConditionStyle(
                              custVat
                            )}`}
                          >
                            {getVatConditionLabel(custVat)}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => handleOpenEdit(c)}
                            className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-xs font-bold px-2.5 py-1 rounded-lg hover:bg-indigo-50 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                          </button>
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
          totalItems={pagedCustomersState ? pagedCustomersState.total : filteredCustomers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Add/Edit Customer Modal (เชื่อมโครงสร้างตาราง customers ใน database.py ครบทุกคอลัมน์) */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingCustomer
                  ? `แก้ไขข้อมูลลูกค้า (${editingCustomer.id})`
                  : 'เพิ่มลูกค้าใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => !isSubmitting && setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2.5 rounded-xl text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  ชื่อบริษัท / หน่วยงาน
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="เช่น บจก. ภูเก็ตพัฒนา พร็อพเพอร์ตี้"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-semibold focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ประเภทลูกค้า
                  </label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-semibold focus:outline-none focus:border-indigo-500"
                  >
                    {customerTypes.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    เครดิตเทอม (วัน)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={formData.creditTerm}
                    onChange={(e) =>
                      setFormData({ ...formData, creditTerm: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-semibold focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  รูปแบบการคิดภาษีของลูกค้า (3 รูปแบบ)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {vatOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, vatCondition: opt.id })}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        formData.vatCondition === opt.id
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-700 ring-1 ring-indigo-500/20'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <p className="font-bold text-xs">{opt.label}</p>
                      <p className="text-[10px] opacity-75 mt-0.5">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    เลขผู้เสียภาษี (13 หลัก)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={13}
                    value={formData.taxId}
                    onChange={(e) => setFormData({ ...formData, taxId: e.target.value })}
                    placeholder="0835560001234"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    เบอร์ติดต่อ
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={formData.contact}
                    onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                    placeholder="076-211-456"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  ชื่อผู้ติดต่อ
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={formData.contactPerson}
                  onChange={(e) =>
                    setFormData({ ...formData, contactPerson: e.target.value })
                  }
                  placeholder="เช่น คุณวิภาดา"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ที่อยู่</label>
                <textarea
                  rows="2"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="ที่อยู่สำหรับออกเอกสารใบกำกับภาษี / จัดส่งสินค้า"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึก'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
