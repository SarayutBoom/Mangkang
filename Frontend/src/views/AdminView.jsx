import React, { useState } from 'react';
import {
  Plus,
  Power,
  Edit3,
  X,
  Shield,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  getRoleBadgeStyle,
  getStatusColor,
  getStatusIcon,
  PaginationBar,
} from '../utils/helpers';

export default function AdminView({
  users,
  activeUser,
  onSaveUser,
  onToggleUserStatus,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Sales',
  });

  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormData({ name: '', email: '', password: '', role: 'Sales' });
    setShowPassword(false);
    setFormError('');
    setModalOpen(true);
  };

  const handleOpenEdit = (u) => {
    setEditingUser(u);
    setFormData({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
    });
    setShowPassword(false);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim() || !formData.email.trim()) {
      setFormError('กรุณากรอกชื่อ-นามสกุลและอีเมลให้ครบถ้วน');
      return;
    }

    if (!editingUser && formData.password.trim().length < 4) {
      setFormError('กรุณาตั้งรหัสผ่านสำหรับเข้าสู่ระบบอย่างน้อย 4 ตัวอักษร');
      return;
    }

    if (editingUser && formData.password.trim() && formData.password.trim().length < 4) {
      setFormError('รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSaveUser(
        {
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: formData.password.trim() || null,
          role: formData.role,
        },
        editingUser?.id
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = users.filter(
    (u) => roleFilter === 'ALL' || u.role === roleFilter
  );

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
              <Shield className="w-4 h-4" />
              <span>จัดการบัญชีผู้ใช้งานระบบ ({users.length})</span>
            </button>
          </div>
          <div className="pb-3 sm:pb-3.5">
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm transition-colors"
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
                .map((user) => {
                  const isSelf = activeUser?.id === user.id;
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-4 font-bold text-slate-700 text-xs">{user.id}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                            {user.name.charAt(0)}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{user.name}</span>
                            {isSelf && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600">
                                คุณ
                              </span>
                            )}
                          </div>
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
                      <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => handleOpenEdit(user)}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:bg-indigo-50 text-xs font-bold px-2.5 py-1 rounded-lg transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                        </button>
                        <button
                          disabled={isSelf}
                          onClick={() => onToggleUserStatus(user.id)}
                          title={
                            isSelf
                              ? 'ไม่สามารถระงับบัญชีของตนเองที่กำลังใช้งานอยู่ได้'
                              : undefined
                          }
                          className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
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
                  );
                })}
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

      {/* Add/Edit User Modal (เชื่อมกับตาราง users และระบบ Login ของ Backend) */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? 'แก้ไขผู้ใช้งาน' : 'เพิ่มผู้ใช้งาน'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-rose-600 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">ชื่อ - นามสกุล</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData({ ...formData, name: e.target.value });
                    if (formError) setFormError('');
                  }}
                  placeholder="เช่น คุณสมศักดิ์ ใจดี"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-semibold focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  อีเมล (ใช้สำหรับ Login)
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value });
                    if (formError) setFormError('');
                  }}
                  placeholder="name@mangkang.com"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {editingUser
                    ? 'ตั้งรหัสผ่านใหม่ (เว้นว่างหากใช้รหัสเดิม)'
                    : 'รหัสผ่านสำหรับเข้าสู่ระบบ'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => {
                      setFormData({ ...formData, password: e.target.value });
                      if (formError) setFormError('');
                    }}
                    placeholder={
                      editingUser
                        ? 'เว้นว่างไว้หากไม่ต้องการเปลี่ยนรหัส'
                        : 'อย่างน้อย 4 ตัวอักษร'
                    }
                    className="w-full pl-3 pr-9 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">สิทธิ์การใช้งาน</label>
                <select
                  value={formData.role}
                  disabled={editingUser?.id === activeUser?.id}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-slate-700 bg-slate-50 disabled:opacity-60"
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
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>บันทึก</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
