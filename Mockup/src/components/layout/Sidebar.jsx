import React from 'react';
import { LayoutDashboard, FileText, Package, Shield, Building2, FileSpreadsheet } from 'lucide-react';
import { roleAccessMap, getInventoryStatus } from '../../utils/helpers';

export default function Sidebar({ currentView, setCurrentView, activeUser, inventory }) {
  const allowedViews = roleAccessMap[activeUser.role] || ['dashboard'];

  const lowStockCount = inventory.filter(
    (item) => getInventoryStatus(item.stock, item.min) !== 'ปกติ'
  ).length;

  const menuItems = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'แดชบอร์ด' },
    { id: 'sales', icon: FileText, label: 'จัดการเอกสารธุรกิจ' },
    { id: 'customers', icon: Building2, label: 'ข้อมูลลูกค้า' },
    { id: 'warehouse', icon: Package, label: 'คลังสินค้า', badge: lowStockCount > 0 ? lowStockCount : null },
    { id: 'reports', icon: FileSpreadsheet, label: 'รายงาน' },
    { id: 'admin', icon: Shield, label: 'ผู้ใช้งานระบบ' },
  ];

  // สำหรับผู้บริหาร (Executive) เมนูหลักด้านซ้ายแสดงเฉพาะ แดชบอร์ด และ รายงาน (แต่สามารถกดคลิกจากการ์ดในแดชบอร์ดเข้าไปดูเอกสารและคลังสินค้าแบบ Read-Only ได้)
  const visibleMenuItems = menuItems.filter((item) => {
    if (activeUser.role === 'Executive') {
      return item.id === 'dashboard' || item.id === 'reports';
    }
    return allowedViews.includes(item.id);
  });

  return (
    <aside className="w-64 bg-white border-r border-slate-200 flex flex-col z-20 select-none">
      {/* Brand */}
      <div className="h-16 px-6 border-b border-slate-100 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm">
          <Package className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900 leading-none">Mangkang</h1>
          <p className="text-[11px] text-slate-400 mt-0.5 font-medium">เจริญทรัพย์ มั่งคั่ง</p>
        </div>
      </div>

      {/* Navigation (แสดงเฉพาะเมนูตามสิทธิ์จริง) */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {visibleMenuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentView === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setCurrentView(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>

              {item.badge && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
