"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, TrendingUp, WalletCards } from "lucide-react";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import { useShifts } from "@/lib/hooks/useShifts";
import { formatMoney } from "@/lib/dashboard-data";
import { compareWeeklyRecaps, formatWeekRange, getWeekRange, getWeeklyProgressMessage, shiftWeek, summarizeWeeklyRecap } from "@/lib/weekly-recap.mjs";

function PeriodButton({ label, onClick, children, disabled = false }) {
  return <button type="button" disabled={disabled} onClick={onClick} aria-label={label} className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-purple-deep transition-colors hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple"><span aria-hidden="true">{children}</span></button>;
}

function Metric({ label, value, detail }) {
  return <div className="min-w-0 rounded-control border border-line/70 bg-surface/70 p-3"><p className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted">{label}</p><p className="mt-1 break-words font-display text-[1.65rem] font-medium leading-tight tabular-nums">{value}</p>{detail && <p className="mt-0.5 text-xs leading-4 text-muted">{detail}</p>}</div>;
}

function Change({ label, value, percent = null, money = false }) {
  const positive = value > 0;
  const unchanged = value === 0;
  const formatted = money ? formatMoney(Math.abs(value)) : Math.abs(value);
  return <div className="flex items-center justify-between gap-3 text-sm"><span className="text-muted">{label}</span><span className={`${unchanged ? "text-muted" : positive ? "text-purple-deep" : "text-blue-ink"} font-bold tabular-nums`}>{unchanged ? "No change" : `${positive ? "+" : "−"}${formatted}`}{percent != null && !unchanged ? ` · ${positive ? "+" : ""}${percent.toFixed(1)}%` : ""}</span></div>;
}

function DailyChart({ recap }) {
  const max = Math.max(1, ...recap.daily.map((day) => day.totalEarnings));
  return <section aria-label="Daily earnings and work activity" className="rounded-control border border-line/70 bg-surface/70 p-4"><div className="mb-3 flex items-center gap-2 text-sm font-bold text-purple-deep"><TrendingUp aria-hidden="true" size={16} />Daily earnings and work activity</div><div className="grid h-36 grid-cols-7 items-end gap-2 sm:gap-3">{recap.daily.map((day) => <div key={day.dateKey} className="flex h-full min-w-0 flex-col items-center justify-end gap-1"><div className="relative flex h-full w-full items-end"><span title={`${day.label}: ${formatMoney(day.totalEarnings)}`} aria-label={`${day.label}: ${formatMoney(day.totalEarnings)}, ${day.shifts} shifts`} className="mx-auto block w-full max-w-8 rounded-t-md bg-linear-to-t from-[#6c4b9c] to-[#849fcf] transition-[height] duration-300" style={{ height: `${day.totalEarnings > 0 ? Math.max(5, day.totalEarnings / max * 100) : 0}%` }} /></div><span className="text-[10px] font-bold text-muted">{day.label}</span><span className="font-mono text-[10px] text-muted">{day.shifts || "·"}</span></div>)}</div><p className="mt-2 text-[11px] text-muted">Bars show recorded earnings; the number below each day is completed shifts.</p></section>;
}

function Breakdown({ recap }) {
  return <div className="grid gap-3 sm:grid-cols-2"><section className="rounded-control border border-line/70 bg-tint/45 p-4"><div className="flex items-center gap-2 text-sm font-bold text-purple-deep"><WalletCards aria-hidden="true" size={16} />Earnings breakdown</div><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted">Regular earnings</dt><dd className="font-bold tabular-nums">{formatMoney(recap.regularEarnings)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Overtime earnings</dt><dd className="font-bold tabular-nums">{formatMoney(recap.overtimeEarnings)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Other recorded earnings</dt><dd className="font-bold tabular-nums">{formatMoney(recap.otherEarnings)}</dd></div><div className="flex justify-between gap-3 border-t border-line pt-2 font-bold"><dt>Total recorded</dt><dd className="tabular-nums">{formatMoney(recap.totalEarnings)}</dd></div></dl></section><section className="rounded-control border border-line/70 bg-blue-tint/45 p-4"><div className="flex items-center gap-2 text-sm font-bold text-blue-ink"><Clock3 aria-hidden="true" size={16} />Work activity</div><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted">Working hours</dt><dd className="font-bold tabular-nums">{recap.totalHours}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Overtime hours</dt><dd className="font-bold tabular-nums">{recap.overtimeHours}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Active working days</dt><dd className="font-bold tabular-nums">{recap.activeWorkingDays}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Average / shift</dt><dd className="font-bold tabular-nums">{formatMoney(recap.averageEarningsPerShift)}</dd></div></dl></section></div>;
}

export default function WeeklyRecap() {
  const { shifts, storageStatus } = useShifts();
  const [today, setToday] = useState(null);
  const [weekDate, setWeekDate] = useState(null);

  useEffect(() => {
    const current = new Date();
    // Initialize local week selection after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(current);
    setWeekDate(getWeekRange(current).start);
  }, []);

  const recap = useMemo(() => today && weekDate ? summarizeWeeklyRecap(shifts, weekDate, today) : null, [shifts, today, weekDate]);
  const previous = useMemo(() => recap && today ? summarizeWeeklyRecap(shifts, shiftWeek(recap.start, -1), today) : null, [shifts, today, recap]);
  const comparison = recap && previous ? compareWeeklyRecaps(recap, previous) : null;
  const message = recap && previous ? getWeeklyProgressMessage(recap, previous) : null;
  const currentWeekStart = today ? getWeekRange(today).startKey : "";
  const recentWeeks = today ? Array.from({ length: 6 }, (_, index) => summarizeWeeklyRecap(shifts, shiftWeek(getWeekRange(today).start, -index), today)) : [];

  if (!recap || !today) return <div aria-busy="true" aria-label="Loading weekly recap" className="h-72 rounded-panel border border-line bg-surface" />;
  return <section aria-labelledby="weekly-recap-title" className="pace-stagger space-y-4">
    {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Stored Pace data could not be read; this recap may be incomplete.</p>}
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.1em] text-purple">Weekly recap</p><h2 id="weekly-recap-title" className="mt-1 font-display text-[2rem] font-medium leading-none tracking-tight">Your week at a glance</h2><p className="mt-1.5 text-sm text-muted">Monday–Sunday · {formatWeekRange(recap)}{recap.isCurrentWeek && <Badge className="ml-2 align-middle">Current week</Badge>}</p></div><div className="flex items-center gap-2"><PeriodButton label="Previous week" onClick={() => setWeekDate((current) => shiftWeek(current, -1))}><ArrowLeft size={17} /></PeriodButton><PeriodButton label="Next week" disabled={recap.startKey >= currentWeekStart} onClick={() => setWeekDate((current) => shiftWeek(current, 1))}><ArrowRight size={17} /></PeriodButton></div></div>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Recent weekly recaps">{recentWeeks.map((week) => <button key={week.startKey} type="button" aria-current={week.startKey === recap.startKey ? "page" : undefined} onClick={() => setWeekDate(week.start)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${week.startKey === recap.startKey ? "border-purple bg-selection text-purple-deep" : "border-line bg-surface text-muted hover:bg-tint"}`}>{week.startKey === currentWeekStart ? "This week" : formatWeekRange(week).replace(/, \d{4}$/, "")}</button>)}</div>
    </Card>
    {!recap.hasData ? <Card className="p-4"><EmptyStatePanel icon={CalendarDays} title={recap.isCurrentWeek ? "No shifts recorded this week yet." : "No records in this week."} description={recap.isCurrentWeek ? "Your recap will fill in as you log work from Monday through Sunday." : "Choose another week to review recorded work and earnings."} className="shadow-none" /></Card> : <>
      {message && <div className="rounded-control border border-purple/15 bg-pace-mist px-4 py-3 text-sm font-bold leading-5 text-purple-deep">{message}</div>}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Shifts" value={recap.shifts} detail={`${recap.activeWorkingDays} active days`} /><Metric label="Working hours" value={recap.totalHours} detail={`${recap.overtimeHours} overtime`} /><Metric label="Recorded earnings" value={formatMoney(recap.totalEarnings)} detail="By shift date" /><Metric label="Average / shift" value={formatMoney(recap.averageEarningsPerShift)} /></dl>
      <Breakdown recap={recap} /><DailyChart recap={recap} />
      {comparison && <Card className="p-4"><div className="mb-3 flex items-center gap-2 text-sm font-bold text-purple-deep"><CalendarDays aria-hidden="true" size={16} />Compared with {formatWeekRange(previous)}</div><div className="grid gap-2 sm:grid-cols-3"><Change label="Earnings" value={comparison.earningsDifference} percent={comparison.earningsPercent} money /><Change label="Completed shifts" value={comparison.shiftsDifference} /><Change label="Working hours" value={comparison.hoursDifference} /></div>{!comparison.previousAvailable && <p className="mt-3 text-xs leading-5 text-muted">No earlier work records were available, so percentage change is not shown.</p>}</Card>}
    </>}
  </section>;
}
