"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, CircleDollarSign, X } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import { usePaceData } from "@/components/data/PaceDataProvider";
import { calculatePayrollPeriodPayBreakdown } from "@/lib/pace-calculations.mjs";
import { formatDateKey, formatMoney, formatShiftDate, getNextPayday } from "@/lib/dashboard-data";
import { getPayrollPeriodFinancials, isValidPeriodDate } from "@/lib/payroll-periods.mjs";

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `payment-${Date.now()}-${Math.random()}`;
}

function statusLabel(status) {
  if (status === "received") return "Received";
  if (status === "partly-received") return "Partly received";
  return "Not received";
}

function isValidMoneyInput(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && amount <= 100_000_000 &&
    Math.abs(amount * 100 - Math.round(amount * 100)) < 0.00001;
}

export default function PaydaySummary({ today, weeklyEarnings = [] }) {
  const {
    nextPayday,
    payrollPeriods,
    shifts,
    storageStatus,
    addPayrollPayment,
  } = usePaceData();
  const dialog = useRef(null);
  const submitting = useRef(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (paymentOpen && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [paymentOpen]);

  const todayKey = formatDateKey(today);
  const period = useMemo(() => {
    const upcoming = payrollPeriods
      .filter((item) => item.payday >= todayKey)
      .sort((left, right) => left.payday.localeCompare(right.payday));
    if (upcoming.length) return upcoming[0];

    return payrollPeriods
      .filter((item) => getPayrollPeriodFinancials(item, shifts).status !== "received")
      .sort((left, right) => right.payday.localeCompare(left.payday))[0] ?? null;
  }, [payrollPeriods, shifts, todayKey]);

  const recurringPayday = nextPayday ? getNextPayday(nextPayday, today) : null;
  const payday = period?.payday ?? (recurringPayday ? formatDateKey(recurringPayday) : "");
  const financials = period ? getPayrollPeriodFinancials(period, shifts) : null;
  const breakdown = period ? calculatePayrollPeriodPayBreakdown(period, shifts) : null;
  const difference = financials?.difference ?? null;

  function openPaymentForm() {
    if (!period || !financials) return;
    setPaymentDate(todayKey);
    setAmount(financials.outstanding > 0 ? financials.outstanding.toFixed(2) : "");
    setMessage("");
    setPaymentOpen(true);
  }

  async function submitPayment(event) {
    event.preventDefault();
    if (!period || submitting.current) return;
    if (!isValidPeriodDate(paymentDate)) {
      setMessage("Enter a valid payment date.");
      return;
    }
    if (!isValidMoneyInput(amount)) {
      setMessage("Enter the actual amount received, from PHP 0.01 to PHP 100,000,000, with no more than two decimal places.");
      return;
    }

    submitting.current = true;
    setSaving(true);
    const payment = {
      id: createId(),
      date: paymentDate,
      amount: Math.round(Number(amount) * 100) / 100,
      deductions: [],
    };
    const saved = await addPayrollPayment(period.id, payment);
    submitting.current = false;
    setSaving(false);
    if (!saved) {
      setMessage("Payment was not saved. The period and existing payment records were left unchanged.");
      return;
    }
    dialog.current?.close();
    setPaymentOpen(false);
    setMessage("Payment recorded. Payday status and the payslip comparison were updated.");
  }

  const canSave = storageStatus === "ready" && !saving;

  return <>
    <Card className="relative overflow-hidden bg-pace-pearl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-tint text-blue-ink"><CircleDollarSign aria-hidden="true" size={19} /></span>
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-medium tracking-tight">Payday summary</h2>
            <p className="mt-1 text-sm text-muted">Compare your recorded earnings with the amount on your payslip.</p>
          </div>
        </div>
        {financials && <Badge tone={financials.status === "received" ? "blue" : "purple"}>{statusLabel(financials.status)}</Badge>}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><p className="text-xs font-bold uppercase tracking-wide text-muted">Payday</p><p className="mt-1 text-sm font-bold">{payday ? formatShiftDate(payday) : "Not configured"}</p></div>
        <div><p className="text-xs font-bold uppercase tracking-wide text-muted">Pay period</p><p className="mt-1 text-sm font-bold">{period ? `${formatShiftDate(period.startDate)} – ${formatShiftDate(period.endDate)}` : "Not linked yet"}</p></div>
        <div><p className="text-xs font-bold uppercase tracking-wide text-muted">Expected salary</p><p className="mt-1 font-display text-xl font-medium tabular-nums">{financials ? formatMoney(financials.expected) : "—"}</p></div>
        <div><p className="text-xs font-bold uppercase tracking-wide text-muted">Actual received</p><p className="mt-1 font-display text-xl font-medium tabular-nums">{financials ? formatMoney(financials.received) : "—"}</p></div>
      </div>

      {financials && breakdown ? <>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
          <span className="font-semibold">Difference (actual − expected)</span>
          <span className={`font-bold tabular-nums ${difference < 0 ? "text-amber-900" : "text-purple-deep"}`}>{difference > 0 ? "+" : ""}{formatMoney(difference)}</span>
        </div>
        <details className="mt-4 rounded-control border border-line bg-surface/80 px-4 py-3">
          <summary className="cursor-pointer text-sm font-bold text-purple-deep">Payslip breakdown and deductions</summary>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt>Basic pay</dt><dd className="font-semibold tabular-nums">{formatMoney(breakdown.basicPay)}</dd></div>
            <div className="flex justify-between gap-4"><dt>Overtime (saved shift rates)</dt><dd className="font-semibold tabular-nums">{formatMoney(breakdown.overtimePay)}</dd></div>
            {breakdown.nightDifferential > 0 && <div className="flex justify-between gap-4"><dt>Night differential</dt><dd className="font-semibold tabular-nums">{formatMoney(breakdown.nightDifferential)}</dd></div>}
            {breakdown.nightDifferentialOvertime === null && <div className="flex justify-between gap-4"><dt>Night differential on overtime</dt><dd className="max-w-[60%] text-right text-muted">Not separately stored; saved night overtime rate is included above.</dd></div>}
            {breakdown.otherEarnings !== 0 && <div className="flex justify-between gap-4"><dt>Other / unitemized recorded earnings</dt><dd className="font-semibold tabular-nums">{formatMoney(breakdown.otherEarnings)}</dd></div>}
            <div className="flex justify-between gap-4 border-t border-line pt-2 font-bold"><dt>Expected from shifts</dt><dd className="tabular-nums">{formatMoney(breakdown.expected)}</dd></div>
            <div className="flex justify-between gap-4"><dt>Recorded deductions</dt><dd className="font-semibold tabular-nums">{formatMoney(financials.deductions)}</dd></div>
            {period.payments.flatMap((payment) => payment.deductions.map((deduction) => ({ payment, deduction }))).map(({ payment, deduction }) => <div key={`${payment.id}-${deduction.id}`} className="flex justify-between gap-4 text-xs text-muted"><dt>{deduction.label}</dt><dd className="tabular-nums">−{formatMoney(deduction.amount)}</dd></div>)}
            {period.payments.length > 0 && <div className="border-t border-line pt-2 text-xs leading-5 text-muted">{period.payments.length} payment {period.payments.length === 1 ? "record" : "records"} saved for this period. Deductions affect period status separately from cash received.</div>}
          </dl>
        </details>
      </> : <p className="mt-4 rounded-control border border-line bg-surface/80 px-4 py-3 text-sm leading-6 text-muted">{nextPayday ? "No pay period is linked to this payday yet. Add a period with dates you confirm; Pace will not infer cutoff dates." : "Set your payday in Settings, then create a pay period with the dates you confirm."}</p>}

      <section aria-labelledby="weekly-cutoff-title" className="mt-5 border-t border-line pt-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 id="weekly-cutoff-title" className="text-sm font-extrabold text-purple-deep">Weekly cut-off earnings</h3>
            <p className="mt-1 text-sm text-muted">Monday–Sunday periods, with the current week first.</p>
          </div>
          <span className="text-xs font-bold uppercase tracking-wide text-muted">{weeklyEarnings.length} {weeklyEarnings.length === 1 ? "week" : "weeks"}</span>
        </div>
        <div className="mt-3 divide-y divide-line overflow-hidden rounded-control border border-line bg-surface/80">
          {weeklyEarnings.map((week) => (
            <div key={week.startDate} className={`flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 ${week.isCurrent ? "bg-tint/70" : ""}`}>
              <div className="min-w-0">
                <p className="text-sm font-bold">{formatShiftDate(week.startDate)} – {formatShiftDate(week.endDate)}{week.isCurrent && <span className="ml-2 text-xs font-extrabold uppercase tracking-wide text-purple">Current</span>}</p>
                <p className="mt-0.5 text-xs text-muted">{week.shiftCount} {week.shiftCount === 1 ? "shift" : "shifts"}</p>
              </div>
              <p className="font-display text-xl font-medium tabular-nums">{formatMoney(week.total)}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {period && financials?.status !== "received" && <button type="button" onClick={openPaymentForm} disabled={!canSave} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-white hover:bg-purple-deep disabled:cursor-not-allowed disabled:opacity-50"><CalendarDays aria-hidden="true" size={16} />{financials?.status === "partly-received" ? "Record another payment" : "Mark as Received"}</button>}
        <Link href="/payroll-periods" className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep hover:bg-tint">Review pay periods</Link>
        {message && <p role="status" aria-live="polite" className="text-sm text-muted">{message}</p>}
      </div>
    </Card>

    <dialog ref={dialog} data-pace-dialog="" aria-labelledby="payday-payment-title" onClose={() => setPaymentOpen(false)} className="fixed inset-0 m-auto max-h-[min(90dvh,34rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-panel border border-line bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/50">
      <form onSubmit={submitPayment} className="p-5 sm:p-6">
        <div className="-mx-5 -mt-5 mb-5 flex items-start justify-between gap-3 border-b border-line bg-(image:--pace-pearl) px-5 py-5 sm:-mx-6 sm:-mt-6 sm:px-6">
          <div><h2 id="payday-payment-title" className="font-display text-2xl font-medium">Record pay received</h2><p className="mt-1 text-sm leading-5 text-muted">{period ? `Pay period ending ${formatShiftDate(period.endDate)}` : ""}</p></div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close payment form" className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface/80 hover:bg-tint"><X aria-hidden="true" size={18} /></button>
        </div>
        <div className="space-y-4">
          <label htmlFor="payday-payment-date" className="grid gap-1.5 text-sm font-bold">Date received<input id="payday-payment-date" type="date" required value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" /></label>
          <label htmlFor="payday-payment-amount" className="grid gap-1.5 text-sm font-bold">Actual amount received<input id="payday-payment-amount" type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" required value={amount} onChange={(event) => setAmount(event.target.value)} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" /></label>
          <p className="text-xs leading-5 text-muted">This records an actual payment. It will not mark pay received until you submit this form.</p>
          {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold hover:bg-tint">Cancel</button>
            <button type="submit" disabled={!canSave} className="min-h-11 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep disabled:opacity-50">{saving ? "Saving…" : "Save payment"}</button>
          </div>
        </div>
      </form>
    </dialog>
  </>;
}
