"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CreditCard, Pencil, Undo2, X } from "lucide-react";
import { usePaceData } from "@/components/data/PaceDataProvider";
import Card from "@/components/ui/Card";
import OrbitArt from "@/components/ui/OrbitArt";
import PaceDate from "@/components/ui/PaceDate";
import { formatMoney, formatShiftDate, getDeviceDateKey } from "@/lib/dashboard-data";
import {
  getIPhoneFinancingObligations,
  getIPhoneFinancingSummary,
  getIPhoneInstallmentSchedule,
  getIPhoneObligationOutstandingCentavos,
  getIPhoneObligationPaidCentavos,
  getOverdueIPhoneInstallments,
  getLastThreeCompleteMonthAverage,
  getNextIPhonePayment,
  getSavingsAfterNextIPhonePaymentCentavos,
  isFinancingDateKey,
  MAX_FINANCING_FEES,
  MAX_FINANCING_MONTHS,
  validateIPhoneFinancingPlan,
} from "@/lib/iphone-financing.mjs";
import { getSavingsGoalBalance } from "@/lib/savings-ledger.mjs";
import { fromCentavos, toCentavos } from "@/lib/payroll-periods.mjs";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";

function createId(prefix) {
  return globalThis.crypto?.randomUUID?.() ?? `${prefix}-${Date.now()}-${Math.random()}`;
}

function getCurrentTimestamp() {
  return Date.now();
}

function canWriteStorage(status) {
  return status === "ready" || status === "missing";
}

function PlanForm({ existingPlan, storageStatus, onSave, onCancel }) {
  const [devicePrice, setDevicePrice] = useState(String(existingPlan?.devicePrice ?? ""));
  const [downPayment, setDownPayment] = useState(String(existingPlan?.downPayment ?? ""));
  const [months, setMonths] = useState(String(existingPlan?.months ?? ""));
  const [firstDueDate, setFirstDueDate] = useState(existingPlan?.firstDueDate ?? "");
  const [interestMode, setInterestMode] = useState(existingPlan?.interestMode ?? "");
  const [quotedInstallment, setQuotedInstallment] = useState(String(existingPlan?.quotedInstallment ?? ""));
  const [fees, setFees] = useState(() => (existingPlan?.fees ?? []).map((fee) => ({ ...fee })));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function updateFee(index, changes) {
    setFees((current) => current.map((fee, feeIndex) =>
      feeIndex === index ? { ...fee, ...changes } : fee,
    ));
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (!devicePrice.trim() || !downPayment.trim() || !months.trim() || !firstDueDate) {
      setError("Enter the device price, down payment, number of months, and first due date.");
      return;
    }
    if (!interestMode) {
      setError("Choose the lender's quoted installment or explicitly choose 0% interest.");
      return;
    }
    if (interestMode === "quoted" && !quotedInstallment.trim()) {
      setError("Enter the monthly amount quoted by the lender.");
      return;
    }
    const enteredFees = [];
    for (const fee of fees) {
      if (!fee.label.trim() || !String(fee.amount ?? "").trim()) {
        setError("Each optional fee needs both a label and an amount, or remove the empty row.");
        return;
      }
      enteredFees.push({
        id: fee.id ?? createId("fee"),
        label: fee.label.trim(),
        amount: Number(fee.amount),
      });
    }
    const plan = {
      id: existingPlan?.id ?? createId("iphone-plan"),
      devicePrice: Number(devicePrice),
      downPayment: Number(downPayment),
      months: Number(months),
      firstDueDate,
      interestMode,
      quotedInstallment: interestMode === "quoted" ? Number(quotedInstallment) : null,
      fees: enteredFees,
      payments: existingPlan?.payments ?? [],
      savingsBufferAmount: existingPlan?.savingsBufferAmount ?? null,
      incomeOverride: existingPlan?.incomeOverride ?? null,
    };
    if (
      !Number.isInteger(plan.months) ||
      plan.months < 1 ||
      plan.months > MAX_FINANCING_MONTHS ||
      !isFinancingDateKey(plan.firstDueDate) ||
      !validateIPhoneFinancingPlan(plan, [])
    ) {
      setError(`Check the entered amounts and date. Amounts must be valid centavos, the down payment cannot exceed the device price, and the term must be 1–${MAX_FINANCING_MONTHS} months.`);
      return;
    }

    setSaving(true);
    const accepted = await onSave(plan);
    if (!accepted) {
      setSaving(false);
      setError("The plan was not saved. Check storage availability and try again; existing payment history was left unchanged.");
    }
  }

  return <form onSubmit={submit} className="space-y-4">
    <p className="text-sm leading-6 text-muted">Enter the terms you were given. Pace does not supply a device price, interest rate, or loan term.</p>
    <label htmlFor="iphone-device-price" className="grid gap-1.5 text-sm font-bold">Device price
      <input id="iphone-device-price" type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" required value={devicePrice} onChange={(event) => { setDevicePrice(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
    </label>
    <label htmlFor="iphone-down-payment" className="grid gap-1.5 text-sm font-bold">Down payment
      <input id="iphone-down-payment" type="number" min="0" max="100000000" step="0.01" inputMode="decimal" required value={downPayment} onChange={(event) => { setDownPayment(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
    </label>
    <label htmlFor="iphone-months" className="grid gap-1.5 text-sm font-bold">Number of months
      <input id="iphone-months" type="number" min="1" max={MAX_FINANCING_MONTHS} step="1" inputMode="numeric" required value={months} onChange={(event) => { setMonths(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
    </label>
    <PaceDate id="iphone-first-due-date" label="First installment due date" value={firstDueDate} required onChange={(value) => { setFirstDueDate(value); setError(""); }} />
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-bold">Installment amount</legend>
      <label className="flex items-start gap-2 rounded-control border border-line p-3 text-sm">
        <input type="radio" name="iphone-interest-mode" value="quoted" checked={interestMode === "quoted"} onChange={() => { setInterestMode("quoted"); setError(""); }} className="mt-1 accent-purple" />
        <span>Lender-quoted monthly amount</span>
      </label>
      <label className="flex items-start gap-2 rounded-control border border-line p-3 text-sm">
        <input type="radio" name="iphone-interest-mode" value="zero-interest" checked={interestMode === "zero-interest"} onChange={() => { setInterestMode("zero-interest"); setError(""); }} className="mt-1 accent-purple" />
        <span>Explicitly choose 0% interest and divide the remaining device price</span>
      </label>
      {interestMode === "quoted" && <label htmlFor="iphone-quoted-installment" className="grid gap-1.5 text-sm font-bold">Quoted monthly installment
        <input id="iphone-quoted-installment" type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" required value={quotedInstallment} onChange={(event) => { setQuotedInstallment(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
      </label>}
    </fieldset>
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold">Optional fees</legend>
      {fees.map((fee, index) => <div key={fee.id ?? index} className="grid gap-2 rounded-control border border-line p-3">
        <label className="grid gap-1 text-sm font-semibold">Fee label
          <input maxLength="80" value={fee.label} onChange={(event) => updateFee(index, { label: event.target.value })} className="min-h-10 rounded-control border border-line bg-surface px-3 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Fee amount
          <input type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" value={fee.amount} onChange={(event) => updateFee(index, { amount: event.target.value })} className="min-h-10 rounded-control border border-line bg-surface px-3 font-normal" />
        </label>
        <button type="button" onClick={() => setFees((current) => current.filter((_, feeIndex) => feeIndex !== index))} className="min-h-9 justify-self-start rounded-full border border-line px-3 text-xs font-bold hover:bg-tint">Remove fee</button>
      </div>)}
      {fees.length < MAX_FINANCING_FEES && <button type="button" onClick={() => setFees((current) => [...current, { label: "", amount: "" }])} className="min-h-10 rounded-full border border-line px-4 text-sm font-bold hover:bg-tint">Add a fee</button>}
      {!fees.length && <p className="text-xs text-muted">No fee is assumed. Add only fees you were quoted.</p>}
    </fieldset>
    {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
      {onCancel && <button type="button" onClick={onCancel} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold hover:bg-tint">Cancel</button>}
      <button type="submit" disabled={saving || !canWriteStorage(storageStatus)} className="min-h-11 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep disabled:opacity-60">{saving ? "Saving…" : existingPlan ? "Save plan" : "Save financing plan"}</button>
    </div>
  </form>;
}

function PaymentDialog({ plan, obligation, iPhoneGoal, storageStatus, onClose, onSave }) {
  const dialog = useRef(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getDeviceDateKey());
  const [note, setNote] = useState("");
  const [fromSavings, setFromSavings] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const numericAmount = Number(amount);
  const outstandingCentavos = getIPhoneObligationOutstandingCentavos(plan, obligation);
  const availableSavings = iPhoneGoal ? getSavingsGoalBalance(iPhoneGoal) : 0;
  const dueLabel = obligation.type === "down-payment"
    ? "down payment"
    : `installment ${obligation.installmentNumber}`;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return undefined;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (!date || !isFinancingDateKey(date)) {
      setError("Choose a valid payment date.");
      return;
    }
    if (!amount.trim() || !Number.isFinite(numericAmount) || Math.round(numericAmount * 100) <= 0 ||
      numericAmount > fromCentavos(outstandingCentavos)) {
      setError(`Enter a payment from PHP 0.01 up to the remaining ${formatMoney(fromCentavos(outstandingCentavos))}.`);
      return;
    }
    setSaving(true);
    const accepted = await onSave({
      id: createId("iphone-payment"),
      type: obligation.type,
      installmentNumber: obligation.installmentNumber,
      date,
      amount: fromCentavos(toCentavos(numericAmount)),
      note: note.trim(),
      createdAt: getCurrentTimestamp(),
    }, fromSavings);
    if (!accepted) {
      setSaving(false);
      setError(fromSavings
        ? "No payment or withdrawal was saved. Check that the iPhone savings goal has enough balance on this date and that storage is available."
        : "The payment was not saved. Check the remaining amount and storage availability.");
    }
  }

  return <dialog ref={dialog} data-pace-dialog="" aria-labelledby="iphone-payment-title" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) onClose(); }} className="fixed inset-0 z-50 m-auto max-h-[min(92dvh,42rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-panel border border-line bg-surface p-0 text-ink shadow-panel backdrop:bg-ink/40">
    <div className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3"><div><h3 id="iphone-payment-title" className="font-display text-2xl font-medium">Record {dueLabel} payment</h3><p className="mt-1 text-sm text-muted">Remaining for this item: {formatMoney(fromCentavos(outstandingCentavos))}</p></div><button type="button" onClick={onClose} aria-label="Close payment form" className="grid size-10 shrink-0 place-items-center rounded-full border border-line hover:bg-tint"><X aria-hidden="true" size={18} /></button></div>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <PaceDate id="iphone-payment-date" label="Payment date" value={date} required onChange={(value) => { setDate(value); setError(""); }} />
        <label htmlFor="iphone-payment-amount" className="grid gap-1.5 text-sm font-bold">Amount paid
          <input id="iphone-payment-amount" type="number" min="0.01" max={fromCentavos(outstandingCentavos)} step="0.01" inputMode="decimal" required value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
        </label>
        <label htmlFor="iphone-payment-note" className="grid gap-1.5 text-sm font-bold">Note <span className="font-normal text-muted">(optional)</span>
          <input id="iphone-payment-note" maxLength="160" value={note} onChange={(event) => { setNote(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
        </label>
        <label className={`flex items-start gap-3 rounded-control border border-line p-3 text-sm ${iPhoneGoal ? "" : "opacity-60"}`}>
          <input type="checkbox" checked={fromSavings} disabled={!iPhoneGoal} onChange={(event) => { setFromSavings(event.target.checked); setError(""); }} className="mt-1 accent-purple" />
          <span>Also withdraw this amount from iPhone savings{iPhoneGoal ? ` (available ${formatMoney(availableSavings)})` : " (set up the iPhone savings goal first)"}</span>
        </label>
        {fromSavings && numericAmount > availableSavings && <p className="text-sm text-amber-900">The iPhone savings balance is lower than this payment. The linked action will be rejected rather than creating a negative balance.</p>}
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold hover:bg-tint">Cancel</button>
          <button type="submit" disabled={saving || !canWriteStorage(storageStatus)} className="min-h-11 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep disabled:opacity-60">{saving ? "Saving…" : "Save payment"}</button>
        </div>
      </form>
    </div>
  </dialog>;
}

function FinanceSettings({ plan, average, comparisonAmount, onSave }) {
  const [buffer, setBuffer] = useState(plan.savingsBufferAmount == null ? "" : String(plan.savingsBufferAmount));
  const [income, setIncome] = useState(plan.incomeOverride == null ? "" : String(plan.incomeOverride));
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const comparisonInstallment = getIPhoneInstallmentSchedule(plan)[0]?.amount ?? 0;
  const comparisonDifference = comparisonAmount == null
    ? 0
    : fromCentavos(toCentavos(comparisonAmount) - toCentavos(comparisonInstallment));

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (!buffer.trim() || !Number.isFinite(Number(buffer)) || Number(buffer) < 0 || Number(buffer) > 100_000_000) {
      setMessage("Enter your savings buffer from PHP 0 to PHP 100,000,000.");
      return;
    }
    if (income.trim() && (!Number.isFinite(Number(income)) || Number(income) < 0 || Number(income) > 100_000_000)) {
      setMessage("Enter a comparison income from PHP 0 to PHP 100,000,000, or leave it blank to use the shift average.");
      return;
    }
    setSaving(true);
    const accepted = await onSave({
      savingsBufferAmount: fromCentavos(toCentavos(Number(buffer))),
      incomeOverride: income.trim() ? fromCentavos(toCentavos(Number(income))) : null,
    });
    setSaving(false);
    setMessage(accepted ? "Comparison settings saved." : "Settings could not be saved. Existing data was left unchanged.");
  }

  return <Card className="bg-(image:--pace-pearl) p-5 sm:p-6">
    <h3 className="font-display text-xl font-medium tracking-tight">Savings buffer and income comparison</h3>
    <p className="mt-1 text-sm leading-6 text-muted">These are comparison figures only. Pace does not give an affordability verdict.</p>
    <form onSubmit={submit} className="mt-4 space-y-4">
      <label htmlFor="iphone-buffer" className="grid gap-1.5 text-sm font-bold">Savings buffer amount
        <input id="iphone-buffer" type="number" min="0" max="100000000" step="0.01" inputMode="decimal" required value={buffer} onChange={(event) => { setBuffer(event.target.value); setMessage(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
      </label>
      <label htmlFor="iphone-income-override" className="grid gap-1.5 text-sm font-bold">Use a different monthly income figure <span className="font-normal text-muted">(optional)</span>
        <input id="iphone-income-override" type="number" min="0" max="100000000" step="0.01" inputMode="decimal" value={income} onChange={(event) => { setIncome(event.target.value); setMessage(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
      </label>
      <p className="text-xs leading-5 text-muted">{average.available
        ? `Shift average basis: ${average.monthlyTotals.map((month) => `${month.month}: ${formatMoney(month.earnings)} (${month.shiftCount} shift${month.shiftCount === 1 ? "" : "s"})`).join(" · ")} · ${formatMoney(average.average)} per month.`
        : `Not enough data for a 3-complete-month shift average (${average.monthlyTotals.map((month) => `${month.month}: ${month.shiftCount} shifts`).join(" · ")}). Enter a figure above if you want to compare against another monthly amount.`}</p>
      <div className="rounded-control border border-line bg-surface/75 p-3 text-sm leading-6 shadow-sm">
        {comparisonAmount == null
          ? <p>Installment comparison: not enough data.</p>
          : <p>Monthly comparison figure {plan.incomeOverride == null ? "from saved shifts" : "entered by you"}: {formatMoney(comparisonAmount)}. Installment: {formatMoney(comparisonInstallment)}. Difference (figure minus installment): {formatMoney(comparisonDifference)}.</p>}
      </div>
      {message && <p role="status" aria-live="polite" className="text-sm text-purple-deep">{message}</p>}
      <button type="submit" disabled={saving} className="min-h-10 rounded-full bg-accent bg-(image:--pace-action) px-4 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98] disabled:cursor-wait disabled:opacity-60">{saving ? "Saving…" : "Save comparison settings"}</button>
    </form>
  </Card>;
}

export default function IPhoneFinancingManager() {
  const confirm = useConfirmDialog();
  const {
    iphoneFinancingPlan: plan,
    savingsGoals,
    shifts,
    storageStatus,
    saveIPhoneFinancingPlan,
    saveIPhoneFinancingSettings,
    addIPhoneFinancingPayment,
    undoIPhoneFinancingPayment,
  } = usePaceData();
  const [editing, setEditing] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [message, setMessage] = useState("");
  const [today, setToday] = useState("");

  useEffect(() => {
    // Keep date-dependent comparisons stable across server rendering and hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(getDeviceDateKey());
  }, []);

  const iPhoneGoal = savingsGoals.find((goal) => goal.kind === "iphone" && !goal.archived) ?? null;
  const average = useMemo(
    () => getLastThreeCompleteMonthAverage(shifts, today),
    [shifts, today],
  );
  const comparisonAmount = plan?.incomeOverride ?? (average.available ? average.average : null);
  const summary = plan ? getIPhoneFinancingSummary(plan) : null;
  const bufferProjection = plan ? getSavingsAfterNextIPhonePaymentCentavos(savingsGoals, plan) : null;
  const overdue = plan && today ? getOverdueIPhoneInstallments(plan, today) : [];
  const obligations = plan ? getIPhoneFinancingObligations(plan) : [];
  const paymentHistory = plan ? [...plan.payments].sort((a, b) =>
    b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0),
  ) : [];
  const bufferMet = plan?.savingsBufferAmount != null && bufferProjection &&
    bufferProjection.remainingCentavos >= toCentavos(plan.savingsBufferAmount);

  async function savePlan(nextPlan) {
    const accepted = await saveIPhoneFinancingPlan(nextPlan);
    if (accepted) {
      setEditing(false);
      setMessage("");
    } else {
      setMessage("Plan not saved. Recorded payments, if any, remain unchanged.");
    }
    return accepted;
  }

  async function savePayment(payment, fromSavings) {
    const accepted = await addIPhoneFinancingPayment(payment, fromSavings);
    if (accepted) {
      setPaymentTarget(null);
      setMessage("");
    }
    return accepted;
  }

  async function undoPayment(payment) {
    const label = payment.type === "down-payment" ? "down-payment" : `installment ${payment.installmentNumber}`;
    if (!await confirm({
      title: `Undo ${label} payment?`,
      message: "If it used iPhone savings, the linked withdrawal will also be reversed.",
      confirmLabel: "Undo payment",
    })) return;
    if (!await undoIPhoneFinancingPayment(payment.id)) {
      setMessage("Payment remains recorded. A safety snapshot may have failed; the payment and linked savings history were left unchanged.");
    } else {
      setMessage("Payment undone. The linked iPhone savings withdrawal was reversed with it.");
    }
  }

  async function saveSettings(settings) {
    const accepted = await saveIPhoneFinancingSettings(settings);
    if (!accepted) setMessage("Comparison settings could not be saved. Existing data was left unchanged.");
    else setMessage("");
    return accepted;
  }

  if (storageStatus === "loading") return <Card className="h-52 animate-pulse bg-surface" aria-label="Loading iPhone financing plan" />;

  return <section aria-labelledby="iphone-financing-heading" className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="flex items-center gap-2 text-sm font-bold text-muted"><CreditCard aria-hidden="true" size={17} />iPhone financing</p><h2 id="iphone-financing-heading" className="mt-1 font-display text-2xl font-medium">Plan and payments</h2></div>
      {plan && !editing && plan.payments.length === 0 && <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-bold hover:bg-tint"><Pencil aria-hidden="true" size={14} />Edit plan</button>}
    </div>
    {message && <p role="alert" className="rounded-control bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">{message}</p>}
    {!plan || editing
      ? <Card className="bg-(image:--pace-pearl) p-5 sm:p-6">
        <h3 className="mb-4 font-display text-xl font-medium">{plan ? "Edit financing terms" : "Enter your financing terms"}</h3>
        <PlanForm key={plan?.id ?? "new-iphone-financing"} existingPlan={plan} storageStatus={storageStatus} onSave={savePlan} onCancel={plan ? () => setEditing(false) : null} />
      </Card>
      : <>
        <Card className="overflow-hidden">
          <div className="relative isolate overflow-hidden bg-pace-velvet-blue p-5 text-white sm:p-6">
            <OrbitArt className="absolute -right-12 -bottom-14 -z-10 w-[min(68%,18rem)] text-white/30 motion-safe:animate-pace-orbit" />
            <p className="text-sm font-bold text-white/80">Remaining scheduled balance</p>
            <p className="mt-2 break-words font-display text-[clamp(2.5rem,5vw,3.5rem)] leading-none font-medium tracking-tight tabular-nums">{formatMoney(summary.outstanding)}</p>
            <p className="mt-1 text-sm text-white/75">Paid to date · {formatMoney(summary.totalPaid)}</p>
          </div>
          <dl className="grid gap-3 bg-surface p-5 sm:grid-cols-2 sm:p-6">
            <div className="rounded-control bg-(image:--pace-pearl) p-4"><dt className="text-sm font-bold text-muted">Device price</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums">{formatMoney(plan.devicePrice)}</dd></div>
            <div className="rounded-control bg-(image:--pace-pearl) p-4"><dt className="text-sm font-bold text-muted">Down payment progress</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums">{formatMoney(summary.downPaymentPaid)} of {formatMoney(plan.downPayment)}</dd></div>
            <div className="rounded-control bg-(image:--pace-pearl) p-4"><dt className="text-sm font-bold text-muted">Scheduled installments</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums">{formatMoney(summary.totalInstallments)}</dd></div>
            <div className="rounded-control bg-(image:--pace-pearl) p-4"><dt className="text-sm font-bold text-muted">Fees entered</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums">{formatMoney(summary.fees)}</dd></div>
            <div className="rounded-control bg-(image:--pace-mist-blue) p-4 sm:col-span-2"><dt className="text-sm font-bold text-muted">Total financing cost</dt><dd className="mt-1 break-words font-display text-xl font-medium tabular-nums">{formatMoney(summary.totalFinancingCost)}</dd><p className="mt-1 text-xs text-muted">Down payment + scheduled installments + fees − device price.</p></div>
          </dl>
          <p className="border-t border-line px-5 py-3 text-xs leading-5 text-muted sm:px-6">The iPhone savings balance counts only money still saved. Payments linked to that goal reduce its balance and appear once in its history; plan progress is shown separately.</p>
          {plan.fees.length > 0 && <ul className="border-t border-line px-5 py-3 text-sm sm:px-6">{plan.fees.map((fee) => <li key={fee.id} className="flex justify-between gap-3 py-1"><span>{fee.label}</span><span className="tabular-nums">{formatMoney(fee.amount)}</span></li>)}</ul>}
        </Card>

        {plan.payments.length > 0 && <p className="rounded-control border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Plan terms are locked because payments have been recorded. Undo payments before changing terms.</p>}

        <Card className="bg-(image:--pace-pearl) p-5 sm:p-6">
          <h3 className="font-display text-xl font-medium tracking-tight">Payment schedule</h3>
          <p className="mt-1 text-sm text-muted">{plan.interestMode === "quoted" ? "Monthly amounts use the lender's quote you entered." : "0% interest was explicitly selected; any centavo remainder is in the final installment."}</p>
          {overdue.length > 0 && <div role="status" className="mt-4 rounded-control border border-red-200 bg-red-50 p-3 text-sm text-red-900"><p className="font-bold">{overdue.length} overdue installment{overdue.length === 1 ? "" : "s"}</p><p className="mt-1">Outstanding overdue amount · {formatMoney(fromCentavos(overdue.reduce((sum, item) => sum + item.outstandingCentavos, 0)))}</p></div>}
          <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto rounded-control">
            {obligations.map((obligation) => {
              const outstandingCentavos = getIPhoneObligationOutstandingCentavos(plan, obligation);
              const paid = getIPhoneObligationPaidCentavos(plan, obligation.type, obligation.installmentNumber);
              const isOverdue = obligation.type === "installment" && today && obligation.dueDate < today && outstandingCentavos > 0;
              return <li key={`${obligation.type}-${obligation.installmentNumber ?? "all"}`} className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface p-3 shadow-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{obligation.type === "down-payment" ? "Down payment" : `Installment ${obligation.installmentNumber}`}{obligation.dueDate ? ` · ${formatShiftDate(obligation.dueDate)}` : " · no due date entered"}</p>
                  <p className="text-sm text-muted">{formatMoney(fromCentavos(paid))} paid of {formatMoney(obligation.amount)}{isOverdue ? " · Overdue" : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold tabular-nums">{formatMoney(fromCentavos(outstandingCentavos))} left</span>
                  {outstandingCentavos > 0 && <button type="button" onClick={() => setPaymentTarget(obligation)} className="min-h-9 rounded-full bg-accent bg-(image:--pace-action) px-3 text-xs font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98]">Record payment</button>}
                </div>
              </li>;
            })}
          </ul>
        </Card>

        <FinanceSettings plan={plan} average={average} comparisonAmount={comparisonAmount} onSave={saveSettings} />

        <Card className="bg-(image:--pace-pearl) p-5 sm:p-6">
          <h3 className="font-display text-xl font-medium tracking-tight">Payment history</h3>
          {paymentHistory.length ? <ul className="mt-3 divide-y divide-line">{paymentHistory.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line/80 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{payment.type === "down-payment" ? "Down payment" : `Installment ${payment.installmentNumber}`} · {formatShiftDate(payment.date)}</p>
                <p className="text-sm text-muted">{payment.note || "No note"}{payment.savingsTransactionId ? " · From iPhone savings" : ""}</p>
              </div>
              <div className="flex items-center gap-2"><span className="font-semibold tabular-nums">{formatMoney(payment.amount)}</span><button type="button" onClick={() => undoPayment(payment)} aria-label="Undo payment" className="grid size-9 place-items-center rounded-full border border-line bg-surface text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"><Undo2 aria-hidden="true" size={15} /></button></div>
            </li>
          ))}</ul> : <p className="mt-2 text-sm text-muted">No payments recorded yet.</p>}
        </Card>

        <Card className="bg-(image:--pace-mist-blue) p-5 sm:p-6">
          <h3 className="font-display text-xl font-medium tracking-tight">Savings after the next payment</h3>
          {bufferProjection.nextPayment ? <>
            <p className="mt-1 text-sm text-muted">{bufferProjection.nextPayment.type === "down-payment" ? "Next item: remaining down payment (no due date was entered)." : `Next item: installment ${bufferProjection.nextPayment.installmentNumber}, due ${formatShiftDate(bufferProjection.nextPayment.dueDate)}.`}</p>
            <p className="mt-3 break-words font-display text-3xl font-medium tracking-tight tabular-nums">{formatMoney(fromCentavos(bufferProjection.remainingCentavos))}</p>
            <p className="mt-1 text-sm text-muted">Saved balances across active goals, minus this item&apos;s outstanding amount. Pondo is excluded.</p>
            {plan.savingsBufferAmount == null
              ? <p className="mt-2 text-sm font-semibold text-amber-900">Set your savings buffer amount to see whether it is met.</p>
              : <p className="mt-2 text-sm font-semibold">{bufferMet ? "Meets" : "Below"} your {formatMoney(plan.savingsBufferAmount)} buffer.</p>}
          </> : <p className="mt-2 text-sm text-muted">No scheduled payments remain.</p>}
        </Card>
      </>}
    {paymentTarget && plan && <PaymentDialog key={`${paymentTarget.type}-${paymentTarget.installmentNumber ?? "down"}`} plan={plan} obligation={paymentTarget} iPhoneGoal={iPhoneGoal} storageStatus={storageStatus} onClose={() => setPaymentTarget(null)} onSave={savePayment} />}
  </section>;
}
