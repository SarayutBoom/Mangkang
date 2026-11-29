import React, { useState, useRef, useEffect } from 'react';
import { Search, Bell, ChevronDown, AlertTriangle, FileText, Package } from 'lucide-react';
import { getInventoryStatus, getRoleBadgeStyle, roleAccessMap } from '../../utils/helpers';

export default function Header({
  activeUser,
  users,
  onSelectUser,
  searchQuery,
  setSearchQuery,
  inventory,
  documents,
  setCurrentView,
}) {
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const roleRef = useRef(null);
  const notifRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (roleRef.current && !roleRef.current.contains(e.target)) setRoleMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchFocused(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const lowStockItems = inventory.filter(
    (item) => getInventoryStatus(item.stock, item.min) !== 'ปกติ'
  );

  const allowedViews = roleAccessMap[activeUser.role] || ['dashboard'];
  const canViewSales = allowedViews.includes('sales');
  const canViewWarehouse = allowedViews.includes('warehouse');

  const q = searchQuery.trim().toLowerCase();
  const matchedDocs =
    q && canViewSales
      ? documents
          .filter(
            (d) =>
              d.id.toLowerCase().includes(q) ||
              d.customer.toLowerCase().includes(q)
          )
          .slice(0, 3)
      : [];
  const matchedItems =
    q && canViewWarehouse
      ? inventory
          .filter(
            (i) =>
              i.id.toLowerCase().includes(q) ||
              i.name.toLowerCase().includes(q)
          )
          .slice(0, 3)
      : [];

  return (
    <header className="bg-white border-b border-slate-200 h-16 flex items-center justify-between px-8 z-30 shrink-0">
      {/* Global Search */}
      <div className="relative w-80" ref={searchRef}>
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onFocus={() => setSearchFocused(true)}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ค้นหาเอกสาร, สินค้า, ลูกค้า..."
          className="w-full pl-9 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        />

        {searchFocused && q && (
          <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50">
            {matchedDocs.length === 0 && matchedItems.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-500">ไม่พบข้อมูล</div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {matchedDocs.map((doc) => (
                  <button
                    key={doc.id}
                    onClick={() => {
                      setCurrentView('sales');
                      setSearchFocused(false);
                    }}
                    className="w-full flex items-center justify-between p-2.5 hover:bg-slate-50 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-500" />
                      <span><b>{doc.id}</b> - {doc.customer}</span>
                    </div>
                  </button>
                ))}
                {matchedItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setCurrentView('warehouse');
                      setSearchFocused(false);
                    }}
                    className="w-full flex items-center justify-between p-2.5 hover:bg-slate-50 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-emerald-600" />
                      <span><b>{item.id}</b> - {item.name}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-4">
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="relative p-2 text-slate-500 hover:text-indigo-600 rounded-xl hover:bg-slate-100"
          >
            <Bell className="w-5 h-5" />
            {lowStockItems.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full"></span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50">
              <div className="p-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <span className="font-bold text-xs text-slate-800">สินค้าใกล้หมดสต็อก</span>
                <span className="text-[11px] font-bold text-rose-600">{lowStockItems.length} รายการ</span>
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                {lowStockItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">สต็อกปกติทุกรายการ</div>
                ) : (
                  lowStockItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (canViewWarehouse) {
                          setCurrentView('warehouse');
                        }
                        setNotifOpen(false);
                      }}
                      className={`p-3 flex items-center gap-2.5 ${
                        canViewWarehouse ? 'hover:bg-slate-50 cursor-pointer' : ''
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                      <div className="min-w-0 text-xs">
                        <p className="font-semibold text-slate-800 truncate">{item.name}</p>
                        <p className="text-slate-500">เหลือ {item.stock} {item.unit}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-slate-200"></div>

        {/* User / Role Switcher */}
        <div className="relative" ref={roleRef}>
          <button
            onClick={() => setRoleMenuOpen(!roleMenuOpen)}
            className="flex items-center gap-2.5 py-1 px-2 rounded-xl hover:bg-slate-50"
          >
            <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              {activeUser.name.charAt(0)}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-bold text-slate-800">{activeUser.name}</p>
              <p className="text-[11px] text-slate-500">{activeUser.roleLabel}</p>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>

          {roleMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500">
                สลับผู้ใช้งาน
              </div>
              <div className="p-1.5 space-y-0.5">
                {users.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => {
                      onSelectUser(u);
                      setRoleMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs ${
                      u.id === activeUser.id ? 'bg-indigo-50 text-indigo-700 font-bold' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span>{u.name}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded border ${getRoleBadgeStyle(u.role)}`}>
                      {u.roleLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
