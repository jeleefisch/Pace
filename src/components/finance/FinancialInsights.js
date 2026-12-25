"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ChartNoAxesCombined, Clock3, PiggyBank, Wallet } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import ProgressBar from "@/components/ui/ProgressBar";
import { useShifts } from "@/lib/hooks/useShifts";
import { useSavingsGoals } from "@/lib/hooks/useSavingsGoals";
import { formatMoney } from "@/lib/dashboard-data";
import { getMonthlyFinancialSummary, getYearlyFinancialSummary, projectSavingsGoal, shiftMonth, shiftYear } from "@/lib/financial-insights.mjs";

const monthLabel = (year, month) => new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1, 12));
const shortMonth = (year, month) => new Intl.DateTimeFormat("en-PH", { month: "short" }).format(new Date(year, month - 1, 1, 12));

function PeriodButton({ label, onClick, children }) {
  return <button type="button" onClick={onClick} aria-label={label} className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-purple-deep transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple"><span aria-hidden="true">{children}</span></button>;
}

function Metric({ label, value, detail }) {
  return <div className="min-w-0 rounded-control border border-line/80 bg-surface/70 p-3.5 sm:p-4"><p className="text-xs font-bold text-muted">{label}</p><p className="mt-1 break-words font-display text-2xl font-medium leading-tight tabular-nums">{value}</p>{detail && <p className="mt-1 text-xs leading-5 text-muted">{detail}</p>}</div>;
}

function Comparison({ current, previous, available, periodLabel }) {
  if (!available) return <p className="text-sm text-muted">No earlier shift or payment records are available for the comparison period ({periodLabel}).</p>;
  const positive = current.change >= 0;
  const signedChange = `${positive ? "+" : "−"}${formatMoney(Math.abs(current.change))}`;
  return <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><Badge tone={positive ? "purple" : "blue"}>{signedChange}{current.percent == null ? " vs. ₱0" : ` · ${positive ? "+" : ""}${current.percent.toFixed(1)}%`}</Badge><span className="text-muted">vs. {formatMoney(previous)} earned in {periodLabel}</span></div>;
}

function SavingsProjectionCard({ goal, today }) {
  const projection = projectSavingsGoal(goal, today);
  const iconLabel = goal.kind === "iphone" ? "iPhone savings goal" : "Savings goal";
  return <Card className="min-w-0 bg-pace-pearl p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-bold"><PiggyBank aria-hidden="true" size={17} className="text-purple" />{goal.name}</h3><Badge>{projection.progressPercent}%</Badge></div>
    <p className="sr-only">{iconLabel}</p>
    <div className="mt-3 grid grid-cols-2 gap-2 text-sm"><p><span className="block text-xs text-muted">Saved</span><strong className="tabular-nums">{formatMoney(projection.saved)}</strong></p><p className="text-right"><span className="block text-xs text-muted">Target</span><strong className="tabular-nums">{formatMoney(projection.target)}</strong></p></div>
    <ProgressBar value={projection.progressPercent} label={`${goal.name}: ${projection.progressPercent}% saved`} className="mt-3" />
    <p className="mt-2 text-xs text-muted">Remaining: <strong className="text-ink">{formatMoney(projection.remaining)}</strong></p>
    <p className="mt-2 text-sm leading-5 text-purple-deep">{projection.status === "reached"
      ? "Goal reached. Any amount above target remains in your saved balance."
      : projection.status === "estimated"
        ? `Estimate: about ${projection.monthsToGoal} ${projection.monthsToGoal === 1 ? "month" : "months"} at the recent net pace of ${formatMoney(projection.averageMonthlyNet)} per month (${projection.historyMonths} completed months).`
        : projection.status === "no-positive-pace"
          ? `No time estimate: net savings were not positive across the last ${projection.historyMonths} completed months.`
          : "No time estimate yet. Pace needs at least 3 completed months of saved transaction history."}</p>
  </Card>;
}

export default function FinancialInsights() {
  const { shifts, payrollPeriods, storageStatus } = useShifts();
  const { savingsGoals } = useSavingsGoals();
  const [today, setToday] = useState(null);
  const [month, setMonth] = useState(null);
  const [year, setYear] = useState(null);

  useEffect(() => {
    const current = new Date();
    // Initialize local calendar selections after hydration to avoid a server/client date mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(current);
    setMonth({ year: current.getFullYear(), month: current.getMonth() + 1 });
    setYear(current.getFullYear());
  }, []);

  if (!today || !month || year == null) return <div aria-busy="true" aria-label="Loading financial insights" className="space-y-5"><div className="h-36 rounded-panel border border-line bg-surface" /><div className="h-64 rounded-panel border border-line bg-surface" /></div>;
  const monthly = getMonthlyFinancialSummary(shifts, payrollPeriods, month.year, month.month);
  const yearly = getYearlyFinancialSummary(shifts, payrollPeriods, year, today);
  const maxBar = Math.max(1, ...yearly.months.map((item) => item.earnings));
  const activeGoals = savingsGoals.filter((goal) => !goal.archived);

  return <div className="pace-stagger space-y-5 sm:space-y-6">
    {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Stored Pace data could not be read; insights below may be incomplete.</p>}
    <section className="rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-2xl bg-tint text-purple"><ChartNoAxesCombined aria-hidden="true" size={20} /></span><div><h2 className="font-display text-2xl font-medium">A clearer view of your progress</h2><p className="mt-1 text-sm leading-5 text-muted">Earned pay follows shift dates. Recorded pay follows payment dates in Pay Periods. Savings stays separate from Pondo.</p></div></div></section>

    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-2xl font-medium">Monthly summary</h2><p className="mt-1 text-sm text-muted">Recorded shift earnings and payments by calendar month.</p></div><div className="flex items-center gap-2"><PeriodButton label="Previous month" onClick={() => setMonth((current) => shiftMonth(current.year, current.month, -1))}><ArrowLeft size={17} /></PeriodButton><p aria-live="polite" className="min-w-32 text-center text-sm font-bold">{monthLabel(month.year, month.month)}</p><PeriodButton label="Next month" onClick={() => setMonth((current) => shiftMonth(current.year, current.month, 1))}><ArrowRight size={17} /></PeriodButton></div></div>
      <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"><Metric label="Shifts worked" value={monthly.shifts} /><Metric label="Regular hours" value={monthly.regularHours} /><Metric label="Overtime hours" value={monthly.overtimeHours} /><Metric label="Earned" value={formatMoney(monthly.earnings)} detail="By shift date" /><Metric label="Received" value={formatMoney(monthly.received)} detail="By payment date" /></dl>
      <div className="mt-4 rounded-control bg-tint/45 px-4 py-3"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Earnings compared with previous month</p><Comparison current={monthly.comparison} previous={monthly.previous.earnings} available={monthly.previousAvailable} periodLabel={monthLabel(monthly.previous.year, monthly.previous.month)} /></div>
    </Card>

    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-2xl font-medium">Yearly overview</h2><p className="mt-1 text-sm text-muted">A calendar-year view of shifts, earnings, and recorded payments.</p></div><div className="flex items-center gap-2"><PeriodButton label="Previous year" onClick={() => setYear((current) => shiftYear(current, -1))}><ArrowLeft size={17} /></PeriodButton><p aria-live="polite" className="min-w-16 text-center text-sm font-bold">{year}</p><PeriodButton label="Next year" onClick={() => setYear((current) => shiftYear(current, 1))}><ArrowRight size={17} /></PeriodButton></div></div>
      <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3"><Metric label="Shifts worked" value={yearly.shifts} /><Metric label="Regular hours" value={yearly.regularHours} /><Metric label="Overtime hours" value={yearly.overtimeHours} /><Metric label="Earned" value={formatMoney(yearly.earnings)} detail="By shift date" /><Metric label="Year to date" value={formatMoney(yearly.yearToDateEarnings)} detail={year === today.getFullYear() ? "Through today" : year < today.getFullYear() ? "Full selected year" : "No shifts in a future year"} /><Metric label="Received" value={formatMoney(yearly.received)} detail="By payment date" /></dl>
      <div className="mt-4 rounded-control bg-tint/45 px-4 py-3"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Earnings compared with previous year</p><Comparison current={yearly.comparison} previous={yearly.previousEarnings} available={yearly.previousAvailable} periodLabel={String(year - 1)} /></div>
      <section aria-label={`Monthly earnings chart for ${year}`} className="mt-5 rounded-control border border-line/80 bg-surface/70 p-4"><div className="mb-3 flex items-center gap-2 text-sm font-bold text-purple-deep"><Wallet aria-hidden="true" size={16} />Monthly earned pay</div><div className="grid h-36 grid-cols-12 items-end gap-1.5 sm:gap-2">{yearly.months.map((item) => <div key={item.month} className="flex h-full min-w-0 flex-col items-center justify-end gap-1" title={`${shortMonth(year, item.month)}: ${formatMoney(item.earnings)}`}><div className="flex h-full w-full items-end"><span aria-label={`${shortMonth(year, item.month)} earned ${formatMoney(item.earnings)}`} className="mx-auto block w-full max-w-8 rounded-t-md bg-linear-to-t from-[#6c4b9c] to-[#849fcf] transition-[height] duration-300" style={{ height: `${Math.max(item.earnings > 0 ? 3 : 0, item.earnings / maxBar * 100)}%` }} /></div><span className="text-[10px] text-muted sm:text-xs">{shortMonth(year, item.month)}</span></div>)}</div></section>
    </Card>

    <section aria-labelledby="insights-goals-title"><div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 id="insights-goals-title" className="font-display text-2xl font-medium">Savings goal outlook</h2><p className="mt-1 text-sm text-muted">Estimates use up to 6 completed months of net transactions; withdrawals and transfers out reduce the pace.</p></div><Link href="/savings" className="text-sm font-bold text-purple-deep underline decoration-purple/30 underline-offset-4 hover:decoration-purple">Manage goals</Link></div>{activeGoals.length ? <div className="grid gap-3 sm:grid-cols-2">{activeGoals.map((goal) => <SavingsProjectionCard key={goal.id} goal={goal} today={today} />)}</div> : <EmptyStatePanel icon={Clock3} title="No active savings goals yet." description="Create a goal to see saved progress and a history-based estimate here." action={<Link href="/savings" className="inline-flex min-h-10 items-center rounded-full border border-line px-4 text-sm font-bold text-purple-deep hover:bg-tint">Create a savings goal</Link>} />}</section>
  </div>;
}
