import React, { useState } from 'react';
import { Plus, Edit3, X, Search, Building2 } from 'lucide-react';
import { getVatConditionLabel, getVatConditionStyle, PaginationBar } from '../utils/helpers';

export default function CustomersView({ customers, onSaveCustomer }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [vatTabFilter, setVatTabFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [formData, setFormData] = useState({
    name: '',
    type: 'นิติบุคคล',
    vatCondition: 'vat_out', // 'vat_out' | 'vat_in' | 'no_vat'
    contactPerson: '',
    contact: '',
    taxId: '',
    address: '',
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
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (cust) => {
    setEditingCustomer(cust);
    setFormData({
      vatCondition: 'vat_out',
      ...cust,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    onSaveCustomer(formData, editingCustomer?.id);
    setModalOpen(false);
  };

  const filteredCustomers = customers.filter((c) => {
    if (vatTabFilter !== 'ALL' && c.vatCondition !== vatTabFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      c.id.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.taxId.toLowerCase().includes(q)
    );
  });

  const vatOptions = [
    { id: 'vat_out', label: 'VAT นอก (7%)', desc: 'ราคาสินค้า + VAT 7%' },
    { id: 'vat_in', label: 'VAT ใน (7%)', desc: 'ราคารวม VAT 7% แล้ว' },
    { id: 'no_vat', label: 'ไม่มี VAT', desc: 'ไม่คิดภาษี (0%)' },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-500">
      {/* Unified Table Header Toolbar (รูปแบบมาตรฐานเดียวกันทั้งโปรแกรม) */}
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
              className="flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm"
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
              {filteredCustomers
                .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                .map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="p-4 font-bold text-indigo-600 text-xs">{c.id}</td>
                  <td className="p-4">
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-400">{c.address}</p>
                  </td>
                  <td className="p-4 text-xs text-slate-600">
                    {c.contact} {c.contactPerson ? `(${c.contactPerson})` : ''}
                  </td>
                  <td className="p-4 font-mono text-xs text-slate-600">{c.taxId}</td>
                  <td className="p-4 text-center">
                    <span
                      className={`inline-block text-xs font-bold px-2.5 py-0.5 rounded-full border ${getVatConditionStyle(
                        c.vatCondition
                      )}`}
                    >
                      {getVatConditionLabel(c.vatCondition)}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => handleOpenEdit(c)}
                      className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-xs font-bold px-2.5 py-1 rounded-lg hover:bg-indigo-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={currentPage}
          totalItems={filteredCustomers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingCustomer ? 'แก้ไขข้อมูลลูกค้า' : 'เพิ่มลูกค้าใหม่'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">ชื่อบริษัท / หน่วยงาน</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-semibold"
                />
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
                  <label className="block font-bold text-slate-700 mb-1">เลขผู้เสียภาษี</label>
                  <input
                    type="text"
                    required
                    value={formData.taxId}
                    onChange={(e) => setFormData({ ...formData, taxId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">เบอร์ติดต่อ</label>
                  <input
                    type="text"
                    required
                    value={formData.contact}
                    onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ชื่อผู้ติดต่อ</label>
                <input
                  type="text"
                  value={formData.contactPerson}
                  onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ที่อยู่</label>
                <textarea
                  rows="2"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
