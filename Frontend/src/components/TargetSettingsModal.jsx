import React, { useState, useEffect } from 'react';
import { X, Target, Sparkles, Check, AlertCircle, Loader2 } from 'lucide-react';
import { salesData as fallbackSalesData } from '../data/mockData';
import { formatCurrency } from '../utils/helpers';

export default function TargetSettingsModal({
  isOpen,
  onClose,
  initialYear = '2026',
  monthlyTargets,
  salesSeries,
  onSaveTargets,
}) {
  const activeSalesSeries =
    salesSeries && salesSeries.length > 0 ? salesSeries : fallbackSalesData;

  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [draftTargets, setDraftTargets] = useState({});
  const [note, setNote] = useState(monthlyTargets?.note || '');
  const [uniformVal, setUniformVal] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelectedYear(initialYear);
      setDraftTargets({
        ...(monthlyTargets?.targetsByYear?.[initialYear] || {}),
      });
      setNote(monthlyTargets?.note || 'กำหนดเป้าหมายโดยฝ่ายบริหาร');
      setFormError('');
    }
  }, [isOpen, initialYear, monthlyTargets]);

  const handleYearSwitch = (yr) => {
    setSelectedYear(yr);
    setDraftTargets({
      ...(monthlyTargets?.targetsByYear?.[yr] || {}),
    });
    setFormError('');
  };

  if (!isOpen) return null;

  const getRefPrevYearSales = (monthRow, yr) => {
    if (yr === '2026') return monthRow.y2025;
    if (yr === '2025') return monthRow.y2024;
    return monthRow.y2024;
  };

  // ปุ่มช่วยคำนวณเป้าหมายอัตโนมัติจากยอดขายจริงปีก่อนหน้า (เช่น +10%)
  const handleAutoGrowthFromPrevYear = (pct) => {
    const updated = {};
    activeSalesSeries.forEach((m) => {
      const refVal = getRefPrevYearSales(m, selectedYear);
      updated[m.name] = Math.round((refVal * (1 + pct / 100)) / 1000) * 1000;
    });
    setDraftTargets(updated);
    setNote(`ตั้งเป้าเติบโต +${pct}% จากฐานยอดขายจริงปีก่อนหน้า`);
  };

  const handleApplyUniform = () => {
    const val = Number(uniformVal);
    if (!val || val <= 0) return;
    const updated = {};
    activeSalesSeries.forEach((m) => {
      updated[m.name] = val;
    });
    setDraftTargets(updated);
    setNote(`กำหนดเป้ายอดขายคงที่เดือนละ ฿${formatCurrency(val)}`);
  };

  const totalAnnualTarget = activeSalesSeries.reduce(
    (sum, m) => sum + Number(draftTargets[m.name] || 0),
    0
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setIsSubmitting(true);
    try {
      await onSaveTargets(selectedYear, draftTargets, note.trim());
      onClose();
    } catch (err) {
      setFormError(err.message || 'ไม่สามารถบันทึกเป้าหมายยอดขายได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-indigo-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                ตั้งค่าเป้าหมายยอดขายรายเดือน (สำหรับผู้บริหาร)
              </h3>
              <p className="text-[11px] text-slate-500">
                กำหนดโดย: <b>{monthlyTargets?.updatedBy}</b> • อัปเดตล่าสุด:{' '}
                <b>{monthlyTargets?.updatedAt}</b>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !isSubmitting && onClose()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Row 1: เลือกปี + เครื่องมือช่วยตั้งเป้าอย่างมีที่มา */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">เลือกปีที่ต้องการตั้งเป้า:</span>
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                {['2026', '2025', '2024'].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => handleYearSwitch(yr)}
                    className={`px-3 py-1 rounded-lg font-extrabold transition-all ${
                      selectedYear === yr
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    ปี {yr}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => handleAutoGrowthFromPrevYear(10)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold hover:bg-indigo-100"
              >
                <Sparkles className="w-3.5 h-3.5" /> +10% จากปีก่อน
              </button>
              <button
                type="button"
                onClick={() => handleAutoGrowthFromPrevYear(15)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold hover:bg-emerald-100"
              >
                <Sparkles className="w-3.5 h-3.5" /> +15% จากปีก่อน
              </button>
            </div>
          </div>

          {/* Row 2: ตั้งยอดเท่ากันทุกเดือน หรือระบุที่มาของเป้าหมาย */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block font-bold text-slate-700 mb-1">
                ที่มา / เกณฑ์การตั้งเป้าหมายปี {selectedYear}
              </label>
              <input
                type="text"
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น อ้างอิงยอดขายปีก่อน +10% และเพิ่มเป้าช่วงเปิดเทอม"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-medium text-slate-800"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block font-bold text-slate-700 mb-1">
                หรือกรอกยอดเท่ากันทุกเดือน (บาท)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="1000"
                  step="1000"
                  value={uniformVal}
                  onChange={(e) => setUniformVal(e.target.value)}
                  placeholder="เช่น 100000"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold"
                />
                <button
                  type="button"
                  onClick={handleApplyUniform}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-white font-bold hover:bg-slate-700 shrink-0"
                >
                  ใช้ทุกเดือน
                </button>
              </div>
            </div>
          </div>

          {/* Grid กรอกเป้าหมายแยกแต่ละเดือน พร้อมแสดงฐานยอดขายปีก่อนให้อ้างอิง */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {activeSalesSeries.map((m) => {
              const prevSales = getRefPrevYearSales(m, selectedYear);
              return (
                <div
                  key={m.name}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900">เดือน {m.name}</span>
                    <span className="text-[10px] text-slate-400">
                      ฐานปีก่อน: ฿{formatCurrency(prevSales)}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    required
                    value={draftTargets[m.name] ?? 0}
                    onChange={(e) =>
                      setDraftTargets({
                        ...draftTargets,
                        [m.name]: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-extrabold text-indigo-700 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
              );
            })}
          </div>

          {/* Footer Summary & Submit */}
          <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs">
              <span className="text-slate-500 font-semibold">รวมเป้ายอดขายทั้งปี {selectedYear}: </span>
              <span className="text-base font-black text-indigo-700">
                ฿{formatCurrency(totalAnnualTarget)}
              </span>
            </div>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>
                  {isSubmitting
                    ? 'กำลังบันทึก...'
                    : `บันทึกเป้าหมายปี ${selectedYear}`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
