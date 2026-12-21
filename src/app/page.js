"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  CalendarDays,
  Clock3,
  PiggyBank,
  Smartphone,
  Sparkles,
  TrendingUp,
  Plus,
} from "lucide-react";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import ProgressBar from "@/components/ui/ProgressBar";
import OrbitArt from "@/components/ui/OrbitArt";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import {
  deriveDashboardData,
  formatAxisAmount,
  formatDateKey,
  formatLongDate,
  formatMoney,
  formatShiftDate,
  formatShiftWeekday,
  getNextPayday,
} from "@/lib/dashboard-data";
import { useShifts } from "@/lib/hooks/useShifts";
import { useSavingsGoals } from "@/lib/hooks/useSavingsGoals";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { getSavingsGoalBalance } from "@/lib/savings-ledger.mjs";
import ShiftDialog from "@/components/work-log/ShiftDialog";

const axisDate = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });

function EarningsChart({ today, total, chart, shiftCount }) {
  const width = 560;
  const bottom = 108;
  const days = Math.max(1, chart.monthDays);
  const axisMaximum = chart.interval * 3;
  const points = [
    { x: 0, y: bottom },
    ...chart.cumulativeEarnings.map((amount, index) => ({
      x: ((index + 1) * width) / days,
      y: bottom - Math.min(1, amount / axisMaximum) * bottom,
    })),
  ];
  const line = points.slice(1).reduce((path, point, index) => {
    const previous = points[index];
    const midpoint = (previous.x + point.x) / 2;
    return `${path} C${midpoint} ${previous.y} ${midpoint} ${point.y} ${point.x} ${point.y}`;
  }, `M0 ${bottom}`);
  const end = points[points.length - 1];
  const dateTicks = [...new Set([1, Math.ceil(days / 2), days])];

  return (
    <Card className="min-w-0 bg-linear-to-br from-surface to-[#faf6ff] p-5 transition-[translate,box-shadow] duration-200 ease-pace [@media(hover:hover)]:hover:-translate-y-px [@media(hover:hover)]:hover:shadow-[0_8px_24px_#32234314] sm:px-7 sm:pt-6 sm:pb-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-purple-deep">
            <TrendingUp aria-hidden="true" size={17} />
            Monthly Earnings
          </h2>
          <p className="mt-2 break-words font-display text-[clamp(2.65rem,5.2vw,4rem)] leading-none font-medium tracking-[-0.055em] tabular-nums">
            {formatMoney(total)}
          </p>
        </div>
        <Badge>{shiftCount ? "This month" : "No shifts this month"}</Badge>
      </div>

      {shiftCount > 0 ? (
        <figure
          aria-label={`Monthly earnings for the month containing ${formatLongDate(today)}: ${formatMoney(total)}`}
          className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5"
        >
          <div aria-hidden="true" className="flex h-28 flex-col justify-between text-right font-mono text-xs leading-none text-muted">
            {[3, 2, 1, 0].map((tick) => (
              <span key={tick}>₱{formatAxisAmount(tick * chart.interval)}</span>
            ))}
          </div>
          <div className="min-w-0 py-1.5 pr-1">
            <svg
              aria-hidden="true"
              className="block h-[100px] w-full overflow-visible"
              viewBox={`0 0 ${width} ${bottom}`}
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="pace-earnings-fill" x2="0" y2="1" gradientUnits="objectBoundingBox">
                  <stop stopColor="#b8a4df" stopOpacity=".52" />
                  <stop offset="1" stopColor="#e9def7" stopOpacity=".15" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3].map((tick) => (
                <path
                  key={tick}
                  d={`M0 ${(tick * bottom) / 3}H${width}`}
                  fill="none"
                  stroke="#ddd3e9"
                  strokeDasharray={tick === 3 ? undefined : "3 5"}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <g className="motion-safe:animate-pace-reveal">
                <path d={`${line} V${bottom} H0 Z`} fill="url(#pace-earnings-fill)" />
                <path
                  d={line}
                  pathLength="1"
                  fill="none"
                  stroke="#7657a6"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className="motion-safe:animate-pace-chart-line"
                />
                <path
                  d={`M${end.x} ${end.y}h.01`}
                  fill="none"
                  stroke="#7657a6"
                  strokeWidth="7"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            </svg>
          </div>
          <div aria-hidden="true" className="col-start-2 flex justify-between gap-2 pr-1 font-mono text-xs text-muted">
            {dateTicks.map((day) => (
              <span key={day}>{axisDate.format(new Date(today.getFullYear(), today.getMonth(), day))}</span>
            ))}
          </div>
        </figure>
      ) : <p className="mt-4 text-sm text-muted">Log a shift to see your monthly earnings.</p>}
    </Card>
  );
}

function PayoutCard({ amount, date, hasPayday }) {
  return (
    <section className="relative isolate flex min-w-0 flex-col overflow-hidden rounded-panel border border-[#5f5085] bg-[linear-gradient(130deg,#392d54_4%,#514170_62%,#4b557d_100%)] p-5 text-white shadow-panel transition-[translate,box-shadow] duration-200 ease-pace [@media(hover:hover)]:hover:-translate-y-px [@media(hover:hover)]:hover:shadow-[0_8px_24px_#32234324] sm:p-6">
      <OrbitArt className="absolute -right-9 -bottom-12 -z-10 w-[min(104%,20rem)] text-[#c7b9ec]/35 lg:-right-12 lg:w-[min(120%,22rem)]" />
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold">Outstanding payout estimate</h2>
        <span className="grid size-9 place-items-center rounded-full border border-white/30 bg-white/10">
          <CalendarDays aria-hidden="true" size={17} />
        </span>
      </div>
      <p className="mt-3 mb-7 break-words font-display text-[clamp(2.5rem,4.6vw,3.65rem)] leading-none font-medium tracking-[-0.045em] tabular-nums">
        {formatMoney(amount)}
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-white/25 pt-3.5 text-sm">
        <span className="text-[#eee7f8]">{hasPayday ? "Expected date" : "Payday"}</span>
        {hasPayday && date ? (
          <time dateTime={formatDateKey(date)} className="font-bold">{formatLongDate(date)}</time>
        ) : <span className="font-bold">Set your payday</span>}
      </div>
    </section>
  );
}

function OverviewMetrics({ data }) {
  const metrics = [
    {
      label: "Pending Salary",
      value: formatMoney(data.pendingSalary),
      detail: data.pendingShiftCount
        ? `From ${data.pendingShiftCount} work ${data.pendingShiftCount === 1 ? "shift" : "shifts"}`
        : "No unpaid shifts",
      icon: Clock3,
      tone: "bg-tint text-purple",
    },
    {
      label: "Received Salary",
      value: formatMoney(data.receivedSalary),
      detail: data.receivedPaymentCount
        ? `${data.receivedPaymentCount} actual ${data.receivedPaymentCount === 1 ? "payment" : "payments"} dated this month`
        : "No payment records dated this month",
      secondary: `${data.legacyPaidShiftCount} Paid ${data.legacyPaidShiftCount === 1 ? "shift" : "shifts"} with no payment date · ${formatMoney(data.legacyPaidShiftSalary)} saved amount`,
      icon: ArrowDownLeft,
      tone: "bg-blue-tint text-blue-ink",
    },
    {
      label: "Total Shifts This Month",
      value: data.totalShiftCount,
      detail: data.weeklyShiftCount
        ? `${data.weeklyShiftCount} ${data.weeklyShiftCount === 1 ? "shift" : "shifts"} this week`
        : "No shifts this week",
      icon: CalendarDays,
      tone: "bg-[#f3ede2] text-[#735435]",
    },
  ];

  return (
    <dl aria-label="Work and pay overview" className="grid divide-y divide-line rounded-panel border border-line bg-surface shadow-panel min-[660px]:grid-cols-3 min-[660px]:divide-x min-[660px]:divide-y-0">
      {metrics.map(({ label, value, detail, secondary, icon: Icon, tone }) => (
        <div key={label} className="min-w-0 px-5 py-4 sm:px-6">
          <dt className="flex items-center gap-2.5 text-sm font-bold leading-snug text-muted">
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${tone}`}>
              <Icon aria-hidden="true" size={16} />
            </span>
            {label}
          </dt>
          <dd className="mt-1.5 break-words font-display text-[2rem] font-medium leading-none tracking-[-0.03em] tabular-nums">{value}</dd>
          <dd className="mt-1 text-sm text-muted">{detail}</dd>
          {secondary && <dd className="mt-1 text-xs leading-5 text-muted">{secondary}</dd>}
        </div>
      ))}
    </dl>
  );
}

function GoalCard({ goal }) {
  const Icon = goal.kind === "iphone" ? Smartphone : PiggyBank;
  const saved = getSavingsGoalBalance(goal);
  const percentage = goal.target > 0 ? Math.round((saved / goal.target) * 100) : 0;
  const safePercentage = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  const tone = goal.kind === "iphone" ? "bg-[#edf2fa] text-blue-ink" : "bg-[#f4eef9] text-purple-deep";
  const track = goal.kind === "iphone" ? "bg-[#dce6f5]" : "bg-[#e6dbf0]";
  const fill = goal.kind === "iphone"
    ? "bg-linear-to-r from-[#5272a7] to-[#839dc6]"
    : "bg-linear-to-r from-[#765ca7] to-[#a18ac9]";

  return (
    <section className={`group min-w-0 rounded-panel border border-line p-5 transition-[translate,box-shadow] duration-200 ease-pace [@media(hover:hover)]:hover:-translate-y-px [@media(hover:hover)]:hover:shadow-[0_8px_24px_#32234314] sm:px-6 ${tone}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="flex items-center gap-2 text-sm font-extrabold">
          <Icon aria-hidden="true" size={17} />
          {goal.name}
        </h3>
        <Badge tone={goal.kind === "iphone" ? "blue" : "purple"} className="border border-current/15 bg-surface/70 font-mono font-medium">{percentage}% saved</Badge>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <p className="font-display text-[2rem] font-medium leading-none tracking-tight tabular-nums">{formatMoney(saved)}</p>
        <p className="text-sm text-muted">of {formatMoney(goal.target)} goal</p>
      </div>
      <ProgressBar
        value={safePercentage}
        label={`${goal.name}: ${formatMoney(saved)} of ${formatMoney(goal.target)} saved`}
        className="mt-4 h-2.5"
        fillClassName={fill}
        trackClassName={track}
      />
    </section>
  );
}

function SavingsGoals({ goals }) {
  const activeGoals = goals.filter((goal) => !goal.archived);
  return (
    <section aria-labelledby="savings-goals-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <h2 id="savings-goals-title" className="font-display text-[2rem] font-medium leading-none tracking-[-0.025em]">Savings goals</h2>
        <p className="text-sm text-muted">A little closer with every shift.</p>
      </div>
      {activeGoals.length ? <div className="grid gap-4 min-[660px]:grid-cols-2">{activeGoals.map((goal) => <GoalCard key={goal.id} goal={goal} />)}</div> : <EmptyStatePanel icon={PiggyBank} title="Your savings goals start here." description="Create a goal to track contributions and progress alongside your shift earnings." action={<Link href="/savings" className="inline-flex min-h-10 items-center rounded-full border border-line px-4 text-sm font-bold text-purple-deep transition-[background-color,border-color,color] duration-200 hover:border-purple/35 hover:bg-tint">Create a savings goal</Link>} />}
    </section>
  );
}

function RecentShifts({ shifts, onAdd, disabled }) {
  return (
    <section aria-labelledby="recent-shifts-title" className="min-w-0 overflow-hidden rounded-panel border border-line bg-surface shadow-panel motion-safe:animate-pace-reveal">
      <div className="px-5 py-5 sm:px-6">
        <div>
          <h2 id="recent-shifts-title" className="font-display text-[2rem] font-medium leading-none tracking-[-0.025em]">Recent Work Shifts</h2>
          <p className="mt-2 text-sm text-muted">Your latest logged hours</p>
        </div>
        <button type="button" disabled={disabled} onClick={onAdd} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-white transition-colors hover:bg-purple-deep disabled:cursor-wait disabled:opacity-60"><Plus aria-hidden="true" size={16} />Add Shift</button>
      </div>
      {shifts.length > 0 ? (
        <ul>
          {shifts.map((shift) => (
            <li key={shift.id} className="flex min-w-0 items-center gap-3 border-t border-line px-5 py-4 text-sm transition-colors duration-200 sm:px-6">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple">
                <CalendarDays aria-hidden="true" size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <time dateTime={shift.date} className="font-bold">{formatShiftDate(shift.date)}</time>
                <p className="text-muted">{formatShiftWeekday(shift.date)} · {shift.hours} {shift.hours === 1 ? "hour" : "hours"}</p>
              </div>
              <span className="max-w-[40%] break-words text-right font-bold tabular-nums">{formatMoney(shift.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="border-t border-line p-3 sm:p-4"><EmptyStatePanel icon={CalendarDays} title="Your first shift starts here." description="Log a day or night shift to see your month-to-date earnings and unpaid shift total grow." className="shadow-none" /></div>
      )}
    </section>
  );
}

function ProgressNote() {
  return (
    <section className="rounded-panel border border-[#e7dfd6] bg-paper p-5 motion-safe:animate-pace-reveal sm:p-6">
      <p className="flex items-center gap-2 text-sm font-bold text-purple">
        <Sparkles aria-hidden="true" size={17} />
        A little progress adds up
      </p>
      <h2 className="mt-4 font-display text-[1.85rem] font-medium leading-[1.06] tracking-tight">
        You&apos;re building steady habits, <em>one shift at a time.</em>
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted">
        Keep your work and savings in one place to see how far you&apos;ve come.
      </p>
    </section>
  );
}

function DashboardContent() {
  const { shifts, payrollPeriods, storageStatus, addShift, playSound, celebrate } = useShifts();
  const { savingsGoals } = useSavingsGoals();
  const { nextPayday } = usePreferences();
  const [today, setToday] = useState(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  useEffect(() => {
    // Initialize client time after hydration to avoid a server/client mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date());
  }, []);
  if (!today) return <DashboardLoading />;
  const dashboard = deriveDashboardData(shifts, today, payrollPeriods, nextPayday);
  const payoutDate = getNextPayday(nextPayday, today);

  return (
    <div className="pace-stagger space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new changes cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      {dashboard.hasPaydayDisagreement && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">A payroll-period payday does not match the saved 14-day payday schedule. Neither date was changed; review Pay Periods and Settings.</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <EarningsChart today={today} total={dashboard.monthlyEarnings} chart={dashboard.chart} shiftCount={dashboard.totalShiftCount} />
        <PayoutCard amount={dashboard.pendingSalary} date={payoutDate} hasPayday={Boolean(nextPayday)} />
      </div>
      <OverviewMetrics data={dashboard} />
      <SavingsGoals goals={savingsGoals} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <RecentShifts shifts={dashboard.recentShifts} onAdd={() => setAddDialogOpen(true)} disabled={storageStatus === "loading"} />
        <ProgressNote />
      </div>
      {addDialogOpen && <ShiftDialog existingShifts={shifts} onClose={() => setAddDialogOpen(false)} onSave={async (shift) => { const first = shifts.length === 0; const saved = await addShift(shift); if (saved) { playSound("shift"); if (first) celebrate("shift"); setAddDialogOpen(false); } return saved; }} />}
    </div>
  );
}

function DashboardLoading() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="space-y-5 sm:space-y-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="min-h-64 rounded-panel border border-line bg-surface shadow-panel" />
        <div className="min-h-64 rounded-panel border border-line bg-tint" />
      </div>
      <div className="h-32 rounded-panel border border-line bg-surface shadow-panel" />
      <div className="grid gap-4 min-[660px]:grid-cols-2"><div className="h-36 rounded-panel border border-line bg-surface" /><div className="h-36 rounded-panel border border-line bg-surface" /></div>
    </div>
  );
}

export default function Home() {
  return <DashboardContent />;
}
