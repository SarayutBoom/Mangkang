import React, { useState } from 'react';
import { Plus, Power, Edit3, X, Shield } from 'lucide-react';
import { getRoleBadgeStyle, getStatusColor, getStatusIcon, PaginationBar } from '../utils/helpers';

export default function AdminView({ users, onSaveUser, onToggleUserStatus }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    role: 'Sales',
  });

  const roleLabels = {
    Admin: 'ผู้ดูแลระบบ',
    Executive: 'ผู้บริหาร',
    Sales: 'ฝ่ายขาย',
    Warehouse: 'ฝ่ายคลังสินค้า',
  };

  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormData({ name: '', email: '', role: 'Sales' });
    setModalOpen(true);
  };

  const handleOpenEdit = (u) => {
    setEditingUser(u);
    setFormData({ name: u.name, email: u.email, role: u.role });
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    onSaveUser(
      {
        ...formData,
        roleLabel: roleLabels[formData.role],
      },
      editingUser?.id
    );
    setModalOpen(false);
  };

  const filteredUsers = users.filter((u) => roleFilter === 'ALL' || u.role === roleFilter);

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
              <Shield className="w-4 h-4" />
              <span>จัดการบัญชีผู้ใช้งานระบบ ({users.length})</span>
            </button>
          </div>
          <div className="pb-3 sm:pb-3.5">
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm"
            >
              <Plus className="w-4 h-4" /> เพิ่มผู้ใช้งาน
            </button>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-slate-50/60 flex items-center justify-between">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
            {[
              { id: 'ALL', label: `ทั้งหมด (${users.length})` },
              { id: 'Admin', label: 'ผู้ดูแลระบบ' },
              { id: 'Executive', label: 'ผู้บริหาร' },
              { id: 'Sales', label: 'ฝ่ายขาย' },
              { id: 'Warehouse', label: 'ฝ่ายคลังสินค้า' },
            ].map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setRoleFilter(r.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  roleFilter === r.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100 text-xs text-slate-500">
                <th className="p-4 font-semibold">รหัส</th>
                <th className="p-4 font-semibold">ชื่อผู้ใช้งาน</th>
                <th className="p-4 font-semibold">อีเมล</th>
                <th className="p-4 font-semibold">สิทธิ์การใช้งาน</th>
                <th className="p-4 font-semibold text-center">สถานะ</th>
                <th className="p-4 font-semibold text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredUsers
                .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                .map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="p-4 font-bold text-slate-700 text-xs">{user.id}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                        {user.name.charAt(0)}
                      </div>
                      <span className="font-semibold text-slate-900">{user.name}</span>
                    </div>
                  </td>
                  <td className="p-4 text-xs text-slate-600">{user.email}</td>
                  <td className="p-4">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold border ${getRoleBadgeStyle(
                        user.role
                      )}`}
                    >
                      {user.roleLabel}
                    </span>
                  </td>
                  <td className="p-4 text-center">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ring-1 ring-inset ${getStatusColor(
                        user.status
                      )}`}
                    >
                      {getStatusIcon(user.status)}
                      {user.status}
                    </span>
                  </td>
                  <td className="p-4 text-right space-x-1.5">
                    <button
                      onClick={() => handleOpenEdit(user)}
                      className="inline-flex items-center gap-1 text-indigo-600 hover:bg-indigo-50 text-xs font-bold px-2.5 py-1 rounded-lg"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                    </button>
                    <button
                      onClick={() => onToggleUserStatus(user.id)}
                      className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg ${
                        user.status === 'ใช้งานปกติ'
                          ? 'text-rose-600 hover:bg-rose-50'
                          : 'text-emerald-600 hover:bg-emerald-50'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {user.status === 'ใช้งานปกติ' ? 'ระงับ' : 'เปิดใช้'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={currentPage}
          totalItems={filteredUsers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Add/Edit User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? 'แก้ไขผู้ใช้งาน' : 'เพิ่มผู้ใช้งาน'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">ชื่อ - นามสกุล</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">อีเมล</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">สิทธิ์การใช้งาน</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-slate-700 bg-slate-50"
                >
                  <option value="Admin">ผู้ดูแลระบบ (Admin)</option>
                  <option value="Executive">ผู้บริหาร (Executive)</option>
                  <option value="Sales">ฝ่ายขาย (Sales)</option>
                  <option value="Warehouse">ฝ่ายคลังสินค้า (Warehouse)</option>
                </select>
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
