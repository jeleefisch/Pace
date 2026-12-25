"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { PAY_RATES, SHIFT_HOURS } from "@/config/pay-rates";
import { formatDateKey, formatMoney, formatShiftDate, getDeviceDateKey, parseLocalDate } from "@/lib/dashboard-data";
import PaceDate from "@/components/ui/PaceDate";
import { calculateShiftPayBreakdown } from "@/lib/pace-calculations.mjs";
import { getAppliedRates, getPayRatesForDate } from "@/lib/pay-rate-history.mjs";
import { detectShiftDateConflicts } from "@/lib/work-log.mjs";

function getYesterdayKey() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return getDeviceDateKey(yesterday);
}

export default function ShiftDialog({ shift = null, initialValues = null, preventDuplicate = false, existingShifts = [], payRateHistory, onClose, onSave }) {
  const dialog = useRef(null);
  const submitting = useRef(false);
  const [date, setDate] = useState(() => shift?.date ?? initialValues?.date ?? getDeviceDateKey());
  const [shiftType, setShiftType] = useState(() => shift?.shiftType ?? initialValues?.shiftType ?? "day");
  const [overtimeHours, setOvertimeHours] = useState(() => String(shift?.overtimeHours ?? initialValues?.overtimeHours ?? 0));
  const [error, setError] = useState("");
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return undefined;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  const isEditing = Boolean(shift);
  const hasMatchingSnapshot = isEditing && shift.shiftType === shiftType;
  const missingRateSnapshot = isEditing && (
    !Number.isFinite(shift.appliedRate) ||
    !Number.isFinite(shift.overtimeHours) ||
    (shift.overtimeHours > 0 && !Number.isFinite(shift.appliedOvertimeRate))
  );
  const currentRateEntry = getPayRatesForDate(payRateHistory, date);
  const preserveSavedRate = hasMatchingSnapshot && shift.date === date && Number.isFinite(shift.appliedRate);
  const selectedRates = preserveSavedRate
    ? {
      appliedRate: shift.appliedRate,
      appliedBasicRate: shift.appliedBasicRate ?? (
        shift.shiftType === "night" ? shift.appliedRate - PAY_RATES.nightDifferential : shift.appliedRate
      ),
      appliedOvertimeRate: shift.appliedOvertimeRate,
    }
    : getAppliedRates(currentRateEntry, shiftType);
  const appliedRate = selectedRates?.appliedRate;
  const appliedBasicRate = selectedRates?.appliedBasicRate;
  const appliedOvertimeRate = selectedRates?.appliedOvertimeRate;
  const parsedOvertime = Number(overtimeHours);
  const validOvertime = Number.isFinite(parsedOvertime) && parsedOvertime >= 0 && parsedOvertime <= 24;
  const effectiveOvertime = validOvertime ? parsedOvertime : 0;
  const missingOvertimeRate = effectiveOvertime > 0 && !Number.isFinite(appliedOvertimeRate);
  const payBreakdown = missingRateSnapshot || !selectedRates || missingOvertimeRate
    ? null
    : calculateShiftPayBreakdown(shiftType, effectiveOvertime, {
      ...PAY_RATES,
      day: appliedRate,
      night: appliedRate,
      dayOvertime: appliedOvertimeRate ?? 0,
      nightOvertime: appliedOvertimeRate ?? 0,
    });
  const conflicts = detectShiftDateConflicts(existingShifts, { id: shift?.id, date, shiftType });

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    if (!selectedRates) {
      setError("No confirmed rates are effective for this date. Add a rate history entry in Settings before saving.");
      return;
    }
    if (effectiveOvertime > 0 && !Number.isFinite(appliedOvertimeRate)) {
      setError(`No confirmed ${shiftType} overtime rate is effective for this date. Add a rate history entry in Settings before saving.`);
      return;
    }
    if (missingRateSnapshot) {
      setError("This shift is missing saved pay details and cannot be edited without changing its recorded earnings.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parseLocalDate(date).getTime()) || formatDateKey(parseLocalDate(date)) !== date) {
      setError("Choose a valid work date.");
      return;
    }
    if (!validOvertime || parsedOvertime > 24) {
      setError("Overtime hours must be between 0 and 24.");
      return;
    }
    if (conflicts.sameType && !duplicateConfirmed) {
      if (preventDuplicate) {
        setError(`A ${shiftType} shift is already saved for ${formatShiftDate(date)}. Edit the existing shift instead of creating a duplicate.`);
        return;
      }
      setDuplicateConfirmed(true);
      return;
    }
    submitting.current = true;
    const saved = await onSave({
      id: shift?.id ?? globalThis.crypto?.randomUUID?.(),
      date,
      shiftType,
      hours: SHIFT_HOURS,
      appliedRate,
      appliedBasicRate,
      overtimeHours: effectiveOvertime,
      appliedOvertimeRate,
      amount: payBreakdown.total,
      paid: shift?.paid ?? false,
    });
    if (!saved) {
      submitting.current = false;
      setError("Shift not saved. Browser storage is unavailable or the saved data could not be read. Your existing data was left untouched.");
    }
  }

  return (
    <dialog
      ref={dialog}
      data-pace-dialog=""
      aria-labelledby="shift-dialog-title"
      onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
      className="fixed inset-0 m-auto max-h-[min(92dvh,48rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-panel border border-line bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/40 sm:w-[calc(100%-2rem)]"
    >
      <div className="p-5 sm:p-6">
        <div className="-mx-5 -mt-5 mb-5 flex items-start justify-between gap-3 border-b border-line bg-(image:--pace-pearl) px-5 py-5 sm:-mx-6 sm:-mt-6 sm:px-6">
          <div>
            <h2 id="shift-dialog-title" className="font-display text-2xl font-medium">{isEditing ? "Edit Shift" : "Add Shift"}</h2>
            <p className="mt-1 text-sm leading-5 text-muted">Each shift is {SHIFT_HOURS} hours. Night shifts count on their start date.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close shift dialog" className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface/80 transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple"><X aria-hidden="true" size={18} /></button>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <PaceDate id="shift-date" label="Work date" value={date} required onChange={(value) => { setDate(value); setError(""); setDuplicateConfirmed(false); }} />
            <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => { setDate(getDeviceDateKey()); setError(""); setDuplicateConfirmed(false); }} className="min-h-9 rounded-full border border-line px-4 text-xs font-bold text-purple-deep hover:bg-tint">Today</button>
            <button type="button" onClick={() => { setDate(getYesterdayKey()); setError(""); setDuplicateConfirmed(false); }} className="min-h-9 rounded-full border border-line px-4 text-xs font-bold text-purple-deep hover:bg-tint">Yesterday</button>
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-bold">Shift type</legend>
            <div className="grid grid-cols-2 gap-2">
              {["day", "night"].map((type) => (
              <button key={type} type="button" aria-pressed={shiftType === type} onClick={() => { setShiftType(type); setError(""); setDuplicateConfirmed(false); }} className={`min-h-11 rounded-control border px-3 text-sm font-bold capitalize transition-[translate,background-color,border-color,box-shadow] duration-200 ease-pace motion-safe:active:scale-[.98] ${shiftType === type ? "border-purple bg-selection text-purple-deep shadow-sm" : "border-line bg-surface text-muted hover:bg-tint"}`}>
                  {type} · {(() => {
                    const rate = shift && shift.date === date && shift.shiftType === type && Number.isFinite(shift.appliedRate)
                      ? shift.appliedRate
                      : currentRateEntry?.[type];
                    return Number.isFinite(rate) ? formatMoney(rate) : "Rate unavailable";
                  })()}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="grid gap-1.5 text-sm font-bold" htmlFor="shift-overtime">Overtime hours
            <input id="shift-overtime" type="number" inputMode="decimal" min="0" max="24" step="any" value={overtimeHours} onChange={(event) => { setOvertimeHours(event.target.value); setError(""); }} aria-describedby="shift-ot-help" className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
            <span id="shift-ot-help" className="text-xs font-normal leading-5 text-muted">{Number.isFinite(appliedOvertimeRate) ? `${shiftType === "day" ? "Day" : "Night"} OT: ${formatMoney(appliedOvertimeRate)} per hour.` : `${shiftType === "day" ? "Day" : "Night"} OT rate not confirmed yet.`}</span>
          </label>

          <div className="rounded-control bg-tint px-4 py-3">
            <p className="text-xs font-bold text-muted">Salary breakdown</p>
            {missingRateSnapshot
              ? <p className="mt-1 font-display text-2xl font-medium tabular-nums">{formatMoney(shift.amount)}</p>
              : !selectedRates
                ? <p className="mt-1 text-sm font-semibold text-amber-900">No confirmed rates are effective for this date. Add a rate history entry in Settings before saving.</p>
              : validOvertime
                ? <dl className="mt-2 space-y-1.5 text-sm">
                  <div className="flex justify-between gap-4"><dt>Base pay</dt><dd className="font-bold tabular-nums">{formatMoney(payBreakdown.basePay)}</dd></div>
                  {shiftType === "night" && <div className="flex justify-between gap-4"><dt>Night differential</dt><dd className="font-bold tabular-nums">{formatMoney(payBreakdown.nightDifferential)}</dd></div>}
                  <div className="flex justify-between gap-4"><dt>OT pay</dt><dd className="font-bold tabular-nums">{formatMoney(payBreakdown.overtimePay)}</dd></div>
                  <div className="flex justify-between gap-4 border-t border-line pt-1.5 font-display text-xl font-medium"><dt>Total</dt><dd className="tabular-nums">{formatMoney(payBreakdown.total)}</dd></div>
                </dl>
                : <p className="mt-1 font-display text-2xl font-medium">Check OT hours</p>}
            {missingRateSnapshot && <p className="mt-1 text-xs text-muted">Saved pay details are incomplete; recorded earnings are preserved and this shift cannot be edited.</p>}
          </div>
          {conflicts.sameType && <p role="status" className="text-sm text-amber-900">A {shiftType} shift is already recorded on this date. Select “Save anyway” to create a duplicate.</p>}
          {conflicts.oppositeType && <p role="note" className="text-sm text-muted">A {shiftType === "day" ? "night" : "day"} shift is also recorded on this date. Both shift types may be logged.</p>}
          {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold hover:bg-tint">Cancel</button>
            <button type="submit" disabled={!validOvertime || !selectedRates || missingOvertimeRate} className="min-h-11 rounded-full bg-accent bg-(image:--pace-action) px-5 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50">{conflicts.sameType && duplicateConfirmed ? "Save anyway" : isEditing ? "Save changes" : "Save shift"}</button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
