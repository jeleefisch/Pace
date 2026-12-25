"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { useShifts } from "@/lib/hooks/useShifts";
import { SHIFT_HOURS } from "@/config/pay-rates";
import { formatMoney, formatShiftDate, formatShiftWeekday } from "@/lib/dashboard-data";
import { sumShiftEarnings } from "@/lib/pace-calculations.mjs";
import { filterWorkLogShifts, getShiftRowWarnings, nextOpenSwipeRow, resolveSwipeReveal, restoreDeletedShift } from "@/lib/work-log.mjs";
import { getPayrollPeriodForShift, hasPayrollPayments } from "@/lib/payroll-periods.mjs";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import ShiftDialog from "@/components/work-log/ShiftDialog";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import PaceSelect from "@/components/ui/PaceSelect";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";
import { createWorkLogCsv, getCsvFilename } from "@/lib/csv-export.mjs";
import { downloadText } from "@/lib/download-text.js";

export default function WorkLog() {
  const confirm = useConfirmDialog();
  const { shifts, payrollPeriods, payRateHistory, storageStatus, addShift, restoreShift, updateShift, deleteShift, setShiftPaid, playSound, celebrate } = useShifts();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [currentMonth, setCurrentMonth] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [deletedShifts, setDeletedShifts] = useState([]);
  const [saveError, setSaveError] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [openSwipeId, setOpenSwipeId] = useState(null);
  const swipeStart = useRef(null);
  const deleteToken = useRef(0);
  const undoInProgress = useRef(false);

  useEffect(() => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    // Choose the month after hydration so the server and browser cannot disagree around midnight.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentMonth(month);
    setMonthFilter(month);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const timers = deletedShifts.filter((entry) => !entry.error).map((entry) =>
      window.setTimeout(() => {
        setDeletedShifts((current) => current.filter((item) => item.token !== entry.token));
      }, Math.max(0, entry.expiresAt - Date.now()))
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [deletedShifts]);

  function openAdd() {
    setEditingShift(null);
    setDialogOpen(true);
  }

  function openEdit(shift) {
    const period = getPayrollPeriodForShift(payrollPeriods, shift.id);
    if (hasPayrollPayments(period)) {
      setSaveError("This shift belongs to a payroll period with payments. Undo those payments before editing it.");
      return;
    }
    setEditingShift(shift);
    setDialogOpen(true);
  }

  async function saveShift(shift) {
    const isFirstShift = !editingShift && shifts.length === 0;
    const saved = await (editingShift ? updateShift(shift) : addShift(shift));
    if (!saved) return false;
    playSound("shift");
    if (isFirstShift) celebrate("shift");
    setDialogOpen(false);
    return true;
  }

  async function setPaid(shift, paid) {
    if (getPayrollPeriodForShift(payrollPeriods, shift.id)) {
      setSaveError("This shift is assigned to a payroll period. Remove it from the period before changing its Paid status.");
      return;
    }
    const saved = await setShiftPaid(shift.id, paid);
    if (!saved) return;
    setOpenSwipeId(null);
    if (paid) {
      playSound("paid");
      celebrate("paid");
    }
  }

  async function exportCsv() {
    setExportBusy(true);
    const filename = getCsvFilename("work-log", { records: orderedShifts, month: selectedMonth === "all" ? "" : selectedMonth });
    const saved = await downloadText(filename, createWorkLogCsv(orderedShifts, payrollPeriods), {
      mimeType: "text/csv;charset=utf-8",
      shareTitle: "Pace Work Log CSV",
      shareText: filename,
      shareDialogTitle: "Save or share Work Log CSV",
    });
    setExportBusy(false);
    setExportMessage(saved ? `${filename} is ready to save or share.` : "CSV export failed. Your Work Log was not changed.");
  }

  async function confirmDelete(shift) {
    const period = getPayrollPeriodForShift(payrollPeriods, shift.id);
    if (hasPayrollPayments(period)) {
      setSaveError("This shift belongs to a payroll period with payments. Undo those payments before deleting it.");
      return;
    }
    if (!await confirm({
      title: "Delete shift?",
      message: `Delete the ${shift.shiftType} shift on ${formatShiftDate(shift.date)}? You can undo this for 8 seconds.`,
      confirmLabel: "Delete shift",
    })) return;
    const deleted = await deleteShift(shift.id);
    if (!deleted) {
      setSaveError("Shift could not be deleted or safety-snapshotted. It remains available in the list so you can retry.");
      return;
    }
    setSaveError("");
    const undoEntry = {
      token: ++deleteToken.current,
      shift,
      periodId: period?.id,
      expiresAt: Date.now() + 8000,
      error: "",
    };
    setDeletedShifts((current) => [
      ...current,
      undoEntry,
    ]);
  }

  async function undoDelete(entry) {
    if (undoInProgress.current) return;
    undoInProgress.current = true;
    const restoredShifts = restoreDeletedShift(shifts, entry.shift);
    if (!restoredShifts) {
      setDeletedShifts((current) => current.map((item) => item.token === entry.token
        ? { ...item, error: "Undo could not be applied because this shift ID is already in use. The deleted shift remains available here." }
        : item));
      undoInProgress.current = false;
      return;
    }

    const restored = await restoreShift(restoredShifts[0], entry.periodId);
    undoInProgress.current = false;
    if (!restored) {
      setDeletedShifts((current) => current.map((item) => item.token === entry.token
        ? { ...item, error: "Undo could not be saved. The shift remains available here; retry Undo when storage is ready." }
        : item));
      return;
    }
    setDeletedShifts((current) => current.filter((item) => item.token !== entry.token));
  }

  const selectedMonth = monthFilter || currentMonth || "all";
  const monthOptions = [...new Set([
    currentMonth,
    ...shifts.map((shift) => typeof shift.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(shift.date) ? shift.date.slice(0, 7) : ""),
  ].filter(Boolean))].sort().reverse();
  const orderedShifts = filterWorkLogShifts(shifts, { month: selectedMonth, paymentStatus: paymentFilter });
  const selectedTotal = sumShiftEarnings(orderedShifts);

  return (
    <div className="pace-stagger space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new shifts cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      {saveError && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">{saveError}</p>}
      <Card className="overflow-hidden bg-paper">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
          <div><h2 className="font-display text-2xl font-medium tracking-tight">Work Shifts</h2><p className="mt-1 text-sm text-muted">Add and manage your 8-hour shifts.</p></div>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={exportBusy || storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} onClick={exportCsv} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep hover:bg-tint disabled:cursor-wait disabled:opacity-60"><Download aria-hidden="true" size={16} />{exportBusy ? "Exporting…" : "Export filtered CSV"}</button><button type="button" disabled={storageStatus === "loading"} onClick={openAdd} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98] disabled:cursor-wait disabled:opacity-60"><Plus aria-hidden="true" size={17} />Add Shift</button></div>
        </div>
        {exportMessage && <p role="status" aria-live="polite" className="border-t border-line bg-tint/55 px-5 py-2.5 text-sm text-purple-deep sm:px-6">{exportMessage}</p>}
        <div className="grid gap-3 border-y border-line bg-(image:--pace-pearl) px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:px-6">
          <PaceSelect id="work-log-month-filter" label="Month" value={selectedMonth} onChange={setMonthFilter} options={[
            { value: "all", label: "All" },
            ...monthOptions.map((month) => {
              const [year, monthNumber] = month.split("-").map(Number);
              const label = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric" }).format(new Date(year, monthNumber - 1, 1, 12));
              return { value: month, label };
            }),
          ]} />
          <PaceSelect id="work-log-payment-filter" label="Payment status" value={paymentFilter} onChange={setPaymentFilter} options={[
            { value: "all", label: "All" }, { value: "unpaid", label: "Unpaid" }, { value: "paid", label: "Paid" },
          ]} />
          <p role="status" className="text-sm font-semibold tabular-nums text-muted sm:col-span-2">{orderedShifts.length} {orderedShifts.length === 1 ? "shift" : "shifts"} · {formatMoney(selectedTotal)} total</p>
        </div>
        {orderedShifts.length ? <ul>{orderedShifts.map((shift) => {
          const warnings = getShiftRowWarnings(shift);
          const assignedPeriod = getPayrollPeriodForShift(payrollPeriods, shift.id);
          const paymentLocked = hasPayrollPayments(assignedPeriod);
          return (
          <li key={shift.id} onPointerDown={(event) => { swipeStart.current = event.pointerType === "touch" ? { id: shift.id, pointerId: event.pointerId, x: event.clientX, y: event.clientY } : null; }} onPointerUp={(event) => { const start = swipeStart.current; swipeStart.current = null; if (start?.id === shift.id && start.pointerId === event.pointerId && resolveSwipeReveal(start, { x: event.clientX, y: event.clientY })) setOpenSwipeId((current) => nextOpenSwipeRow(current, shift.id)); }} onPointerCancel={() => { swipeStart.current = null; }} className="relative overflow-hidden border-t border-line/80 touch-pan-y">
            <div aria-hidden={openSwipeId !== shift.id} inert={openSwipeId !== shift.id} className={`absolute inset-y-0 right-0 flex w-40 items-center justify-center gap-1 bg-(image:--pace-pearl) px-2 transition-opacity duration-200 ${openSwipeId === shift.id ? "opacity-100" : "pointer-events-none opacity-0"}`}>
              <button type="button" disabled={Boolean(assignedPeriod) || shift.paid} aria-label={`Mark shift on ${formatShiftDate(shift.date)} as paid`} onClick={() => setPaid(shift, true)} className="min-h-10 rounded-full border border-line bg-surface px-2 text-xs font-bold text-purple-deep disabled:opacity-50">Mark paid</button>
              <button type="button" disabled={Boolean(assignedPeriod) || !shift.paid} aria-label={`Mark shift on ${formatShiftDate(shift.date)} as unpaid`} onClick={() => setPaid(shift, false)} className="min-h-10 rounded-full border border-line bg-surface px-2 text-xs font-bold text-purple-deep disabled:opacity-50">Mark unpaid</button>
            </div>
            <div className={`relative flex flex-wrap items-center gap-3 bg-paper px-5 py-4 transition-transform duration-200 ease-out hover:bg-surface/70 sm:flex-nowrap sm:px-6 ${openSwipeId === shift.id ? "-translate-x-40" : "translate-x-0"}`}>
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl border border-line/70 bg-surface text-purple shadow-sm"><CalendarDays aria-hidden="true" size={17} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{formatShiftDate(shift.date)}</p>
              <p className="text-sm text-muted">{formatShiftWeekday(shift.date)} · {shift.shiftType === "night" ? "Night" : "Day"} · {SHIFT_HOURS} hours · {Number.isFinite(shift.overtimeHours) ? shift.overtimeHours : "OT hours not saved"} OT hours</p>
            </div>
            <div className="min-w-24 text-left sm:text-right"><p className="font-bold tabular-nums">{formatMoney(shift.amount)}</p><div className="flex flex-wrap gap-1 sm:justify-end"><Badge>{shift.paid ? "Paid" : "Unpaid"}</Badge>{warnings.map((warning) => <Badge key={warning.id} tone={warning.id === "fields" ? "blue" : "purple"}><span title={warning.detail} aria-label={`${warning.label}. ${warning.detail}`}>{warning.label}</span></Badge>)}</div></div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
              <button type="button" disabled={Boolean(assignedPeriod)} title={assignedPeriod ? "Paid status is managed by the payroll period." : undefined} onClick={() => setPaid(shift, !shift.paid)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold text-purple-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50 sm:hidden"><Check aria-hidden="true" size={14} />Mark {shift.paid ? "unpaid" : "paid"}</button>
              <button type="button" disabled={Boolean(assignedPeriod) || shift.paid} title={assignedPeriod ? "Paid status is managed by the payroll period." : undefined} onClick={() => setPaid(shift, true)} className="hidden min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold text-purple-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"><Check aria-hidden="true" size={14} />Mark paid</button>
              <button type="button" disabled={Boolean(assignedPeriod) || !shift.paid} title={assignedPeriod ? "Paid status is managed by the payroll period." : undefined} onClick={() => setPaid(shift, false)} className="hidden min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold text-purple-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"><Check aria-hidden="true" size={14} />Mark unpaid</button>
              <button type="button" disabled={paymentLocked} onClick={() => openEdit(shift)} aria-label={`Edit shift on ${formatShiftDate(shift.date)}`} className="grid size-10 place-items-center rounded-full border border-line text-purple-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50"><Pencil aria-hidden="true" size={15} /></button>
              <button type="button" disabled={paymentLocked} onClick={() => confirmDelete(shift)} aria-label={`Delete shift on ${formatShiftDate(shift.date)}`} className="grid size-10 place-items-center rounded-full border border-line text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 aria-hidden="true" size={15} /></button>
            </div>
            </div>
            {assignedPeriod && <p className="w-full text-xs leading-5 text-muted">{paymentLocked ? "Undo period payments before editing or deleting this shift." : "Remove this shift from its payroll period before changing its Paid status."}</p>}
          </li>
          );
        })}</ul> : shifts.length
          ? <div className="border-t border-line p-4 sm:p-5"><EmptyStatePanel icon={CalendarDays} title="No shifts match these filters." description="Change the month or payment status to see other shifts." action={<button type="button" onClick={() => { setMonthFilter("all"); setPaymentFilter("all"); }} className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple">Clear filters</button>} className="border-dashed bg-(image:--pace-pearl) shadow-none" /></div>
          : <div className="border-t border-line p-3 sm:p-4"><EmptyStatePanel icon={CalendarDays} title="Start your work log." description="Add a day or night shift and Pace will keep your applied rates and pay together here." className="shadow-none" /></div>}
      </Card>
      {deletedShifts.length > 0 && <div aria-live="polite" className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2">
        {deletedShifts.map((entry) => <div key={entry.token} role={entry.error ? "alert" : "status"} aria-live={entry.error ? "assertive" : "polite"} aria-atomic="true" className="flex items-center gap-4 rounded-control border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink shadow-panel motion-safe:animate-pace-reveal">
          <span>{entry.error || "Shift deleted"}</span>
          <button type="button" onClick={() => undoDelete(entry)} className="min-h-9 rounded-full border border-line px-4 font-bold text-purple-deep hover:bg-tint">Undo</button>
        </div>)}
      </div>}
      {dialogOpen && <ShiftDialog key={editingShift?.id ?? "new-shift"} shift={editingShift} existingShifts={shifts} payRateHistory={payRateHistory} onClose={() => setDialogOpen(false)} onSave={saveShift} />}
    </div>
  );
}
