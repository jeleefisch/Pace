"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, CircleDollarSign, Plus, Trash2, Undo2 } from "lucide-react";
import { usePayrollPeriods } from "@/lib/hooks/usePayrollPeriods";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { formatMoney, formatShiftDate } from "@/lib/dashboard-data";
import { roundMoney } from "@/lib/pace-calculations.mjs";
import {
  getPayrollPeriodFinancials,
  getPayrollPeriodForShift,
  getPaydaySuggestions,
  hasPayrollPayments,
  isValidPeriodDate,
} from "@/lib/payroll-periods.mjs";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import PaceDate from "@/components/ui/PaceDate";
import PaceSelect from "@/components/ui/PaceSelect";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";

const EMPTY_PERIOD_DRAFT = { startDate: "", endDate: "", payday: "" };

function createId(prefix) {
  return globalThis.crypto?.randomUUID?.() ?? `${prefix}-${Date.now()}-${Math.random()}`;
}

function statusLabel(status) {
  if (status === "partly-received") return "Partly received";
  if (status === "received") return "Received";
  return "Not received";
}

function isValidAmount(value, allowZero = false) {
  const amount = Number(value);
  return Number.isFinite(amount) &&
    amount <= 100_000_000 &&
    (allowZero ? amount >= 0 : amount > 0) &&
    Math.abs(amount * 100 - Math.round(amount * 100)) < 0.00001;
}

export default function PayrollPeriods() {
  const confirm = useConfirmDialog();
  const { nextPayday } = usePreferences();
  const {
    payrollPeriods,
    shifts,
    storageStatus,
    createPayrollPeriod,
    updatePayrollPeriod,
    deletePayrollPeriod,
    addShiftToPayrollPeriod,
    removeShiftFromPayrollPeriod,
    addPayrollPayment,
    updatePayrollPayment,
    undoPayrollPayment,
  } = usePayrollPeriods();
  const [periodDraft, setPeriodDraft] = useState(EMPTY_PERIOD_DRAFT);
  const [editingPeriodId, setEditingPeriodId] = useState("");
  const [editDraft, setEditDraft] = useState(EMPTY_PERIOD_DRAFT);
  const [selectedShifts, setSelectedShifts] = useState({});
  const [paymentDraft, setPaymentDraft] = useState(null);
  const [message, setMessage] = useState("");
  const [suggestedPaydays, setSuggestedPaydays] = useState([]);
  const loading = storageStatus === "loading";

  const assignedShiftIds = useMemo(
    () => new Set(payrollPeriods.flatMap((period) => period.shiftIds)),
    [payrollPeriods],
  );
  const orderedPeriods = useMemo(
    () => [...payrollPeriods].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [payrollPeriods],
  );

  async function submitPeriod(event) {
    event.preventDefault();
    if (!isValidPeriodDate(periodDraft.startDate) || !isValidPeriodDate(periodDraft.endDate) ||
      !isValidPeriodDate(periodDraft.payday) || periodDraft.endDate < periodDraft.startDate) {
      setMessage("Enter valid start, end, and payday dates. The end date must be on or after the start date.");
      return;
    }
    const saved = await createPayrollPeriod({ id: createId("period"), ...periodDraft });
    if (!saved) {
      setMessage("Payroll period was not saved. Check browser storage and try again.");
      return;
    }
    setPeriodDraft(EMPTY_PERIOD_DRAFT);
    setMessage("Payroll period saved. Unpaid, unassigned shifts within its dates were included.");
  }

  function beginEdit(period) {
    setEditingPeriodId(period.id);
    setEditDraft({ startDate: period.startDate, endDate: period.endDate, payday: period.payday });
    setMessage("");
  }

  async function savePeriodDates(period) {
    if (!isValidPeriodDate(editDraft.startDate) || !isValidPeriodDate(editDraft.endDate) ||
      !isValidPeriodDate(editDraft.payday) || editDraft.endDate < editDraft.startDate) {
      setMessage("Enter valid start, end, and payday dates. The end date must be on or after the start date.");
      return;
    }
    if (!await updatePayrollPeriod({ id: period.id, ...editDraft })) {
      setMessage("Period dates were not saved. Undo payments first if this period has payments.");
      return;
    }
    setEditingPeriodId("");
    setMessage("Payroll period dates updated. Existing shift assignments were preserved.");
  }

  async function removePeriod(period) {
    if (hasPayrollPayments(period)) {
      setMessage("Undo this period's payments before deleting it.");
      return;
    }
    if (!await confirm({
      title: "Delete payroll period?",
      message: "Its shifts will remain in the Work Log.",
      confirmLabel: "Delete period",
    })) return;
    if (!await deletePayrollPeriod(period.id)) {
      setMessage("Payroll period could not be deleted or safety-snapshotted. Check its payment history and storage status.");
      return;
    }
    setMessage("Payroll period deleted. Its shifts remain in the Work Log.");
  }

  async function addShift(period) {
    const shiftId = selectedShifts[period.id];
    if (!shiftId) return;
    if (!await addShiftToPayrollPeriod(period.id, shiftId)) {
      setMessage("Shift was not added. It may already belong to a period or this period may have payments.");
      return;
    }
    setSelectedShifts((current) => ({ ...current, [period.id]: "" }));
    setMessage("Shift added to the payroll period.");
  }

  async function removeShift(period, shift) {
    if (hasPayrollPayments(period)) {
      setMessage("Undo this period's payments before changing its shift assignments.");
      return;
    }
    if (!await removeShiftFromPayrollPeriod(period.id, shift.id)) {
      setMessage("Shift could not be removed from this period.");
      return;
    }
    setMessage("Shift removed from the payroll period. It remains in the Work Log.");
  }

  function beginPayment(period, financials) {
    setPaymentDraft({
      periodId: period.id,
      date: "",
      amount: financials.outstandingCentavos > 0
        ? (financials.outstandingCentavos / 100).toFixed(2)
        : "0.00",
      deductions: [],
    });
    setMessage("");
  }

  function beginEditPayment(period, payment) {
    setPaymentDraft({
      periodId: period.id,
      editingPaymentId: payment.id,
      date: payment.date,
      amount: payment.amount.toFixed(2),
      deductions: payment.deductions.map((deduction) => ({
        label: deduction.label,
        amount: deduction.amount.toFixed(2),
      })),
    });
    setMessage("");
  }

  async function submitPayment(event, period) {
    event.preventDefault();
    if (!paymentDraft || paymentDraft.periodId !== period.id) return;
    if (!isValidPeriodDate(paymentDraft.date)) {
      setMessage("Enter a valid payment date.");
      return;
    }
    if (!isValidAmount(paymentDraft.amount)) {
      setMessage("Enter an actual payment amount from PHP 0.01 to PHP 100,000,000, with no more than two decimal places.");
      return;
    }

    const deductions = [];
    for (const deduction of paymentDraft.deductions) {
      const hasLabel = Boolean(deduction.label.trim());
      const hasAmount = Boolean(deduction.amount.trim());
      if (!hasLabel && !hasAmount) continue;
      if (!hasLabel || !isValidAmount(deduction.amount)) {
        setMessage("Each deduction needs a label and a positive amount with no more than two decimal places.");
        return;
      }
      deductions.push({
        id: createId("deduction"),
        label: deduction.label.trim(),
        amount: roundMoney(Number(deduction.amount)),
      });
    }

    const payment = {
      id: paymentDraft.editingPaymentId ?? createId("payment"),
      date: paymentDraft.date,
      amount: roundMoney(Number(paymentDraft.amount)),
      deductions,
    };
    const saved = paymentDraft.editingPaymentId
      ? await updatePayrollPayment(period.id, payment)
      : await addPayrollPayment(period.id, payment);
    if (!saved) {
      setMessage("Payment was not saved. Check the details and browser storage; existing payment records were left unchanged.");
      return;
    }
    setPaymentDraft(null);
    setMessage(paymentDraft.editingPaymentId
      ? "Payment updated. Period status and shift paid states were synchronized."
      : "Payment recorded. It was not added to Pondo or savings.");
  }

  async function undoPayment(period, payment) {
    if (!await confirm({
      title: "Undo payroll payment?",
      message: "The period balance and included shifts' Paid status will be recalculated.",
      confirmLabel: "Undo payment",
    })) return;
    if (!await undoPayrollPayment(period.id, payment.id)) {
      setMessage("Payment could not be undone or safety-snapshotted. Check browser storage and try again.");
      return;
    }
    setMessage("Payment undone. The period balance and shift statuses were recalculated.");
  }

  function updatePaymentDraft(key, value) {
    setPaymentDraft((current) => current && ({ ...current, [key]: value }));
  }

  function updateDeduction(index, key, value) {
    setPaymentDraft((current) => current && ({
      ...current,
      deductions: current.deductions.map((deduction, deductionIndex) =>
        deductionIndex === index ? { ...deduction, [key]: value } : deduction
      ),
    }));
  }

  return (
    <div className="pace-stagger space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and payroll periods cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      <Card className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple"><CalendarDays aria-hidden="true" size={18} /></span>
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-medium">Payroll periods</h2>
            <p className="mt-1 text-sm leading-6 text-muted">Enter each period&apos;s dates and payday yourself. Pace does not generate cutoffs. Payments are tracked here only, not in Pondo or savings.</p>
          </div>
        </div>
        <form onSubmit={submitPeriod} className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
          <PaceDate id="pay-period-start" label="Start date" value={periodDraft.startDate} required onChange={(value) => setPeriodDraft((current) => ({ ...current, startDate: value }))} />
          <PaceDate id="pay-period-end" label="End date" value={periodDraft.endDate} required onChange={(value) => setPeriodDraft((current) => ({ ...current, endDate: value }))} />
          <PaceDate id="pay-period-payday" label="Payday" value={periodDraft.payday} required onChange={(value) => setPeriodDraft((current) => ({ ...current, payday: value }))} />
          {nextPayday && <div className="sm:col-span-2">
            <button type="button" onClick={() => setSuggestedPaydays(getPaydaySuggestions(nextPayday, new Date(), 3))} className="min-h-9 rounded-full border border-line bg-surface px-3 text-xs font-bold text-purple-deep hover:bg-tint">Suggest dates from 14-day cycle</button>
            {suggestedPaydays.length > 0 && <p className="mt-2 text-xs leading-5 text-muted">Choose a suggested payday; period start and end dates remain manual. No cutoff dates are inferred.</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {suggestedPaydays.map((date) => <button key={date} type="button" onClick={() => setPeriodDraft((current) => ({ ...current, payday: date }))} aria-pressed={periodDraft.payday === date} className={`min-h-9 rounded-full border px-3 text-xs font-bold transition-colors ${periodDraft.payday === date ? "border-purple bg-selection text-purple-deep" : "border-line bg-surface text-purple-deep hover:bg-tint"}`}>{formatShiftDate(date)}</button>)}
            </div>
          </div>}
          <div className="flex items-end"><button type="submit" disabled={loading || storageStatus === "corrupt" || storageStatus === "unavailable"} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep disabled:cursor-not-allowed disabled:opacity-50"><Plus aria-hidden="true" size={17} />Create period</button></div>
        </form>
        {message && <p role="status" aria-live="polite" className="mt-4 rounded-control bg-tint px-4 py-3 text-sm leading-5 text-purple-deep">{message}</p>}
      </Card>

      {orderedPeriods.length === 0
        ? <EmptyStatePanel icon={CalendarDays} title="No payroll periods yet." description="Enter a start date, end date, and payday above. No cutoff dates are assumed." />
        : orderedPeriods.map((period) => {
          const financials = getPayrollPeriodFinancials(period, shifts);
          const locked = hasPayrollPayments(period);
          const includedShifts = period.shiftIds
            .map((id) => shifts.find((shift) => shift.id === id))
            .filter(Boolean)
            .sort((a, b) => b.date.localeCompare(a.date));
          const availableShifts = shifts
            .filter((shift) => !assignedShiftIds.has(shift.id))
            .sort((a, b) => b.date.localeCompare(a.date));
          const periodEditing = editingPeriodId === period.id;
          const periodPaying = paymentDraft?.periodId === period.id;
          const badgeTone = financials.status === "received" ? "blue" : financials.status === "partly-received" ? "purple" : "neutral";

          return (
            <Card key={period.id} className="min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
                <div className="min-w-0">
                  <h2 className="break-words font-display text-xl font-medium tracking-tight sm:text-2xl">{formatShiftDate(period.startDate)} – {formatShiftDate(period.endDate)}</h2>
                  <p className="mt-1 text-sm leading-6 text-muted">Payday: {formatShiftDate(period.payday)}</p>
                </div>
                <Badge tone={badgeTone} className="gap-1.5 border border-line/70 px-3 py-1.5 shadow-sm">
                  <span aria-hidden="true" className={`size-1.5 rounded-full ${financials.status === "received" ? "bg-blue-ink" : financials.status === "partly-received" ? "bg-purple" : "bg-muted"}`} />
                  {statusLabel(financials.status)}
                </Badge>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-y border-line bg-(image:--pace-pearl) p-5 sm:grid-cols-4 sm:gap-4 sm:px-6">
                <div className="min-w-0"><dt className="text-xs font-bold tracking-wide text-muted">Expected</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums sm:text-2xl">{formatMoney(financials.expected)}</dd></div>
                <div className="min-w-0"><dt className="text-xs font-bold tracking-wide text-muted">Received</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums sm:text-2xl">{formatMoney(financials.received)}</dd></div>
                <div className="min-w-0"><dt className="text-xs font-bold tracking-wide text-muted">Deductions</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums sm:text-2xl">{formatMoney(financials.deductions)}</dd></div>
                <div className="min-w-0"><dt className="text-xs font-bold tracking-wide text-muted">Outstanding</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums text-purple-deep sm:text-2xl">{formatMoney(financials.outstanding)}</dd></div>
              </dl>
              {financials.overpaymentCentavos > 0 && <p className="border-t border-line px-5 py-3 text-sm font-semibold text-blue-ink sm:px-6">Overpaid by {formatMoney(financials.overpayment)}.</p>}

              <div className="grid gap-3 border-t border-line px-5 py-4 sm:grid-cols-2 sm:px-6">
                <button type="button" disabled={locked} onClick={() => beginEdit(period)} className="min-h-10 rounded-full border border-line px-4 text-sm font-bold text-purple-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50">Edit dates</button>
                <button type="button" onClick={() => removePeriod(period)} className="min-h-10 rounded-full border border-line px-4 text-sm font-bold text-red-700 hover:bg-red-50">Delete period</button>
                {locked && <p className="text-xs leading-5 text-muted sm:col-span-2">Undo this period&apos;s payments before editing its dates or shift assignments, or deleting it or its shifts.</p>}
              </div>

              {periodEditing && <form onSubmit={(event) => { event.preventDefault(); savePeriodDates(period); }} className="grid gap-4 border-t border-line bg-paper px-5 py-4 sm:grid-cols-2 sm:px-6">
                <PaceDate id={`edit-start-${period.id}`} label="Start date" value={editDraft.startDate} required onChange={(value) => setEditDraft((current) => ({ ...current, startDate: value }))} />
                <PaceDate id={`edit-end-${period.id}`} label="End date" value={editDraft.endDate} required onChange={(value) => setEditDraft((current) => ({ ...current, endDate: value }))} />
                <PaceDate id={`edit-payday-${period.id}`} label="Payday" value={editDraft.payday} required onChange={(value) => setEditDraft((current) => ({ ...current, payday: value }))} />
                <div className="flex items-end gap-2"><button type="button" onClick={() => setEditingPeriodId("")} className="min-h-11 flex-1 rounded-full border border-line px-3 text-sm font-bold">Cancel</button><button type="submit" className="min-h-11 flex-1 rounded-full bg-accent px-3 text-sm font-bold text-white">Save dates</button></div>
              </form>}

              <section aria-label={`Shifts in period ${period.id}`} className="border-t border-line bg-paper/55">
                <div className="px-5 py-4 sm:px-6">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold">Included shifts <span className="inline-flex min-w-7 justify-center rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-muted ring-1 ring-line">{includedShifts.length}</span></h3>
                  {includedShifts.length ? <ul className="mt-3 divide-y divide-line/80">
                    {includedShifts.map((shift) => <li key={shift.id} className="flex min-w-0 items-center gap-3 py-3 first:pt-1">
                      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl border border-line/70 bg-surface text-purple shadow-sm"><CalendarDays size={15} /></span>
                      <div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{formatShiftDate(shift.date)} <span className="font-medium text-muted">· {shift.shiftType === "night" ? "Night" : "Day"}</span></p><div className="mt-1 flex flex-wrap items-center gap-2"><Badge tone={shift.paid ? "blue" : "purple"} className="px-2 py-0.5">{shift.paid ? "Paid" : "Unpaid"}</Badge><span className="text-xs font-semibold tabular-nums text-muted">{formatMoney(shift.amount)}</span></div></div>
                      <button type="button" disabled={locked} onClick={() => removeShift(period, shift)} aria-label={`Remove ${shift.shiftType} shift on ${formatShiftDate(shift.date)} from period`} className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-red-700 transition-colors hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 aria-hidden="true" size={15} /></button>
                    </li>)}
                  </ul> : <p className="mt-2 text-sm text-muted">No shifts included yet.</p>}
                  {!locked && <div className="mt-3 flex min-w-0 flex-col gap-2 rounded-control border border-line/70 bg-surface/75 p-3 sm:flex-row">
                    <PaceSelect id={`available-shifts-${period.id}`} label="Available shifts" hideLabel className="min-w-0 flex-1" value={selectedShifts[period.id] ?? ""} onChange={(value) => setSelectedShifts((current) => ({ ...current, [period.id]: value }))} placeholder="Choose a shift to add" options={availableShifts.map((shift) => ({ value: shift.id, label: `${formatShiftDate(shift.date)} · ${shift.shiftType === "night" ? "Night" : "Day"} · ${formatMoney(shift.amount)}${shift.paid ? " · Paid" : ""}` }))} />
                    <button type="button" disabled={!selectedShifts[period.id]} onClick={() => addShift(period)} className="min-h-11 rounded-full border border-line px-4 text-sm font-bold text-purple-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50">Add shift</button>
                  </div>}
                </div>
              </section>

              <section aria-label={`Payments for period ${period.id}`} className="border-t border-line px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold">Payment history <span className="inline-flex min-w-7 justify-center rounded-full bg-paper px-2 py-0.5 text-xs font-bold text-muted ring-1 ring-line">{period.payments.length}</span></h3>
                  <button type="button" onClick={() => beginPayment(period, financials)} disabled={storageStatus === "corrupt" || storageStatus === "unavailable" || loading} className="min-h-10 rounded-full bg-accent px-4 text-sm font-bold text-white hover:bg-purple-deep disabled:cursor-not-allowed disabled:opacity-50">{financials.status === "received" ? "Record additional payment" : "Mark as Received"}</button>
                </div>
                {period.payments.length ? <ul className="mt-3 divide-y divide-line/80">
                  {[...period.payments].sort((a, b) => b.date.localeCompare(a.date)).map((payment) => <li key={payment.id} className="flex min-w-0 flex-wrap items-start gap-3 py-3 first:pt-1">
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl border border-line/70 bg-pace-mist-blue text-blue-ink"><CircleDollarSign size={17} /></span>
                    <div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{formatShiftDate(payment.date)} <span className="font-medium text-muted">· {formatMoney(payment.amount)} received</span></p>
                      {payment.deductions.length > 0 && <ul className="mt-1 space-y-1 text-xs text-muted">{payment.deductions.map((deduction) => <li key={deduction.id}>{deduction.label}: {formatMoney(deduction.amount)} deducted</li>)}</ul>}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button type="button" onClick={() => beginEditPayment(period, payment)} className="min-h-10 rounded-full border border-line bg-surface px-3 text-xs font-bold text-purple-deep transition-colors hover:bg-tint">Edit amount</button>
                      <button type="button" onClick={() => undoPayment(period, payment)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-purple-deep transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple"><Undo2 aria-hidden="true" size={14} />Undo</button>
                    </div>
                  </li>)}
                </ul> : <div className="mt-3 flex items-center gap-3 rounded-control border border-dashed border-line bg-paper px-4 py-3"><span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-muted"><CircleDollarSign size={17} /></span><p className="text-sm text-muted">No payments recorded.</p></div>}
                {periodPaying && <form onSubmit={(event) => submitPayment(event, period)} className="mt-4 grid min-w-0 gap-4 rounded-control border border-line bg-paper p-4 sm:p-5">
                  <h4 className="text-sm font-bold">{paymentDraft.editingPaymentId ? "Edit payment record" : financials.status === "received" ? "Record additional payment" : "Mark as Received"}</h4>
                  <PaceDate id={`payment-date-${period.id}`} label="Payment date" value={paymentDraft.date} required onChange={(value) => updatePaymentDraft("date", value)} />
                  <label htmlFor={`payment-amount-${period.id}`} className="grid min-w-0 gap-1.5 text-sm font-bold">Actual amount received
                    <input id={`payment-amount-${period.id}`} type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" value={paymentDraft.amount} onChange={(event) => updatePaymentDraft("amount", event.target.value)} className="min-h-11 min-w-0 rounded-control border border-line bg-surface px-3 font-normal" />
                    <span className="text-xs font-normal text-muted">{paymentDraft.editingPaymentId ? "Update the amount or date to match your payslip." : "The current outstanding amount is prefilled; edit it to match the actual payment."}</span>
                  </label>
                  <div className="grid min-w-0 gap-3">
                    <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-bold">Deductions</h4><button type="button" onClick={() => updatePaymentDraft("deductions", [...paymentDraft.deductions, { label: "", amount: "" }])} className="min-h-9 rounded-full border border-line px-3 text-xs font-bold text-purple-deep">Add deduction</button></div>
                    {paymentDraft.deductions.map((deduction, index) => <div key={index} className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(6rem,0.5fr)_auto]">
                      <label className="grid min-w-0 gap-1 text-xs font-bold text-muted">Label<input maxLength="80" value={deduction.label} onChange={(event) => updateDeduction(index, "label", event.target.value)} className="min-h-10 min-w-0 rounded-control border border-line bg-surface px-2 text-sm font-normal text-ink" /></label>
                      <label className="grid min-w-0 gap-1 text-xs font-bold text-muted">Amount<input type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" value={deduction.amount} onChange={(event) => updateDeduction(index, "amount", event.target.value)} className="min-h-10 min-w-0 rounded-control border border-line bg-surface px-2 text-sm font-normal text-ink" /></label>
                      <button type="button" onClick={() => updatePaymentDraft("deductions", paymentDraft.deductions.filter((_, deductionIndex) => deductionIndex !== index))} aria-label={`Remove deduction ${index + 1}`} className="min-h-10 rounded-full border border-line px-3 text-xs font-bold text-red-700 sm:self-end">Remove</button>
                    </div>)}
                    <p className="text-xs leading-5 text-muted">Enter deductions manually. Pace does not calculate them.</p>
                  </div>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setPaymentDraft(null)} className="min-h-10 rounded-full border border-line px-4 text-sm font-bold">Cancel</button><button type="submit" className="min-h-10 rounded-full bg-accent px-4 text-sm font-bold text-white">{paymentDraft.editingPaymentId ? "Save payment changes" : "Save payment"}</button></div>
                </form>}
              </section>
            </Card>
          );
        })}
    </div>
  );
}
