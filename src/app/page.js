"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  CalendarDays,
  Check,
  Clock3,
  Pencil,
  PiggyBank,
  Smartphone,
  Sparkles,
  Trash2,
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
import { usePaceData } from "@/components/data/PaceDataProvider";
import { getSavingsGoalBalance } from "@/lib/savings-ledger.mjs";
import { isBackupReminderDue } from "@/lib/pace-storage";
import { createShiftCopyPreset, detectShiftDateConflicts } from "@/lib/work-log.mjs";
import { getPayrollPeriodForShift, hasPayrollPayments } from "@/lib/payroll-periods.mjs";
import ShiftDialog from "@/components/work-log/ShiftDialog";
import PaydaySummary from "@/components/finance/PaydaySummary";
import PaceCompanion from "@/components/finance/PaceCompanion";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";

const axisDate = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });

function AnimatedMoney({ value, animations }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const from = current.current;
    if (from === value) return undefined;
    if (!animations || motion.matches) {
      current.current = value;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShown(value);
      return undefined;
    }

    const start = performance.now();
    let frame = 0;
    const tick = (time) => {
      const progress = Math.min(1, (time - start) / 440);
      const next = progress === 1 || motion.matches
        ? value
        : from + (value - from) * (1 - (1 - progress) ** 3);
      current.current = next;
      setShown(next);
      if (progress < 1 && !motion.matches) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, animations]);

  return <><span className="sr-only">{formatMoney(value)}</span><span aria-hidden="true" className="tabular-nums">{formatMoney(animations ? shown : value)}</span></>;
}

function EarningsChart({ today, total, chart, shiftCount, animations, counterKey }) {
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
    <Card className="min-w-0 bg-pace-pearl p-5 sm:px-7 sm:pt-6 sm:pb-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-purple-deep">
            <TrendingUp aria-hidden="true" size={17} />
            Current-month earnings
          </h2>
          <p className="mt-1 text-xs text-muted">Recorded shifts dated this month</p>
          <p className="mt-1.5 break-words font-display text-[clamp(2.65rem,5.2vw,4rem)] leading-none font-medium tracking-[-0.055em] tabular-nums">
            <AnimatedMoney key={counterKey} value={total} animations={animations} />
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
                  <stop stopColor="#b49bdc" stopOpacity=".58" />
                  <stop offset="1" stopColor="#dce9fc" stopOpacity=".25" />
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

function PayoutCard({ amount, date, hasPayday, animations, counterKey }) {
  return (
    <section className="relative isolate flex min-w-0 flex-col overflow-hidden rounded-panel border border-[#5f5085] bg-[#382b50] bg-pace-velvet p-5 text-white shadow-panel sm:p-6">
      <OrbitArt className="absolute -right-9 -bottom-12 -z-10 w-[min(104%,20rem)] text-[#c7b9ec]/42 motion-safe:animate-pace-orbit lg:-right-12 lg:w-[min(120%,22rem)]" />
      <div className="flex items-center justify-between gap-2">
        <div><h2 className="text-sm font-extrabold">Unpaid earnings</h2><p className="mt-0.5 text-xs text-[#eee7f8]/75">All unpaid shifts in your work log</p></div>
        <span className="grid size-9 place-items-center rounded-full border border-white/30 bg-white/10">
          <CalendarDays aria-hidden="true" size={17} />
        </span>
      </div>
      <p className="mt-2 mb-5 break-words font-display text-[clamp(2.5rem,4.6vw,3.65rem)] leading-none font-medium tracking-[-0.045em] tabular-nums">
        <AnimatedMoney key={counterKey} value={amount} animations={animations} />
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

function OverviewMetrics({ data, animations, counterKey }) {
  const metrics = [
    {
      label: "Unpaid earnings",
      value: data.pendingSalary,
      isMoney: true,
      detail: data.pendingShiftCount
        ? `From ${data.pendingShiftCount} unpaid work ${data.pendingShiftCount === 1 ? "shift" : "shifts"}`
        : "No unpaid shifts",
      icon: Clock3,
      tone: "bg-tint text-purple",
    },
    {
      label: "Received this month",
      value: data.receivedSalary,
      isMoney: true,
      detail: data.receivedPaymentCount
        ? `${data.receivedPaymentCount} actual ${data.receivedPaymentCount === 1 ? "payment" : "payments"} dated this month`
        : "No payment records dated this month",
      secondary: { count: data.legacyPaidShiftCount, amount: data.legacyPaidShiftSalary },
      icon: ArrowDownLeft,
      tone: "bg-blue-tint text-blue-ink",
    },
    {
      label: "Total Shifts This Month",
      value: data.totalShiftCount,
      isMoney: false,
      detail: data.weeklyShiftCount
        ? `${data.weeklyShiftCount} ${data.weeklyShiftCount === 1 ? "shift" : "shifts"} this week`
        : "No shifts this week",
      icon: CalendarDays,
      tone: "bg-[#f3ede2] text-[#735435]",
    },
  ];

  return (
    <dl aria-label="Work and pay overview" className="grid divide-y divide-line rounded-panel border border-line bg-surface shadow-panel min-[660px]:grid-cols-3 min-[660px]:divide-x min-[660px]:divide-y-0">
      {metrics.map(({ label, value, isMoney, detail, secondary, icon: Icon, tone }) => (
        <div key={label} className="min-w-0 px-5 py-4 sm:px-6">
          <dt className="flex items-center gap-2.5 text-sm font-bold leading-snug text-muted">
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${tone}`}>
              <Icon aria-hidden="true" size={16} />
            </span>
            {label}
          </dt>
          <dd className="mt-1.5 break-words font-display text-[2rem] font-medium leading-none tracking-[-0.03em] tabular-nums">{isMoney ? <AnimatedMoney key={counterKey} value={value} animations={animations} /> : value}</dd>
          <dd className="mt-1 text-sm text-muted">{detail}</dd>
          {secondary && <dd className="mt-1 text-xs leading-5 text-muted">{secondary.count} Paid {secondary.count === 1 ? "shift" : "shifts"} with no payment date · <AnimatedMoney key={counterKey} value={secondary.amount} animations={animations} /> saved amount</dd>}
        </div>
      ))}
    </dl>
  );
}

function GoalCard({ goal, animations, counterKey }) {
  const Icon = goal.kind === "iphone" ? Smartphone : PiggyBank;
  const saved = getSavingsGoalBalance(goal);
  const percentage = goal.target > 0 ? Math.round((saved / goal.target) * 100) : 0;
  const safePercentage = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  const tone = goal.kind === "iphone"
    ? "bg-pace-mist-blue text-blue-ink"
    : "bg-pace-mist text-purple-deep";
  const track = goal.kind === "iphone" ? "bg-[#dce6f5]" : "bg-[#e6dbf0]";
  const fill = goal.kind === "iphone"
    ? "bg-linear-to-r from-[#4d659b] via-[#6681b6] to-[#849fcf]"
    : "bg-linear-to-r from-[#6c4b9c] via-[#8669b6] to-[#8a93cb]";

  return (
    <section className={`min-w-0 rounded-panel border border-line p-5 sm:px-6 ${tone}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="flex items-center gap-2 text-sm font-extrabold">
          <Icon aria-hidden="true" size={17} />
          {goal.name}
        </h3>
        <Badge tone={goal.kind === "iphone" ? "blue" : "purple"} className="border border-current/15 bg-surface/70 font-mono font-medium">{percentage}% saved</Badge>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <p className="font-display text-[2rem] font-medium leading-none tracking-tight tabular-nums"><AnimatedMoney key={counterKey} value={saved} animations={animations} /></p>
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

function SavingsGoals({ goals, animations, counterKey }) {
  const activeGoals = goals.filter((goal) => !goal.archived);
  return (
    <section aria-labelledby="savings-goals-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <h2 id="savings-goals-title" className="font-display text-[2rem] font-medium leading-none tracking-[-0.025em]">Savings goals</h2>
        <p className="text-sm text-muted">A little closer with every shift.</p>
      </div>
      {activeGoals.length ? <div className="grid gap-4 min-[660px]:grid-cols-2">{activeGoals.map((goal) => <GoalCard key={goal.id} goal={goal} animations={animations} counterKey={counterKey} />)}</div> : <EmptyStatePanel icon={PiggyBank} title="Your savings goals start here." description="Create a goal to track contributions and progress alongside your shift earnings." action={<Link href="/savings" className="inline-flex min-h-10 items-center rounded-full border border-line px-4 text-sm font-bold text-purple-deep transition-[background-color,border-color,color] duration-200 hover:border-purple/35 hover:bg-tint">Create a savings goal</Link>} />}
    </section>
  );
}

function RecentShifts({ shifts, onAdd, onCopyYesterday, onRepeatLast, onEdit, onDelete, quickMessage, message, disabled, highlightedShiftId, celebrations, animations }) {
  return (
    <section aria-labelledby="recent-shifts-title" className="min-w-0 overflow-hidden rounded-panel border border-line bg-surface shadow-panel motion-safe:animate-pace-page">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id="recent-shifts-title" className="font-display text-[2rem] font-medium leading-none tracking-[-0.025em]">Recent Work Shifts</h2>
          <p className="mt-2 text-sm text-muted">Your latest logged hours</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <button type="button" disabled={disabled} onClick={onCopyYesterday} className="min-h-9 rounded-full border border-line bg-surface px-3 text-xs font-bold text-purple-deep transition-colors hover:bg-tint disabled:cursor-wait disabled:opacity-60">Same as Yesterday</button>
          <button type="button" disabled={disabled} onClick={onRepeatLast} className="min-h-9 rounded-full border border-line bg-surface px-3 text-xs font-bold text-purple-deep transition-colors hover:bg-tint disabled:cursor-wait disabled:opacity-60">Repeat Last Shift</button>
          <button type="button" disabled={disabled} onClick={onAdd} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-accent bg-(image:--pace-action) px-3 text-xs font-bold text-white shadow-sm transition duration-200 ease-pace hover:brightness-110 disabled:cursor-wait disabled:opacity-60"><Plus aria-hidden="true" size={14} />Add Shift</button>
        </div>
      </div>
      {(quickMessage || message) && <p role="status" aria-live="polite" className="border-t border-line bg-tint/60 px-5 py-2.5 text-sm leading-5 text-purple-deep sm:px-6">{message || quickMessage}</p>}
      {shifts.length > 0 ? (
        <ul>
          {shifts.map((shift) => (
            <li key={shift.id} className={`flex min-w-0 items-center gap-3 border-t border-line px-5 py-4 text-sm transition-colors duration-200 sm:px-6 ${celebrations && shift.id === highlightedShiftId ? animations ? "motion-safe:animate-pace-new-shift motion-reduce:bg-selection" : "bg-selection" : ""}`}>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple">
                <CalendarDays aria-hidden="true" size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <time dateTime={shift.date} className="font-bold">{formatShiftDate(shift.date)}</time>
                <p className="text-muted">{formatShiftWeekday(shift.date)}{shift.shiftType ? ` · ${shift.shiftType === "night" ? "Night" : "Day"}` : ""} · {shift.hours} {shift.hours === 1 ? "hour" : "hours"}{shift.overtimeHours > 0 ? ` · ${shift.overtimeHours} OT` : ""}</p>
              </div>
              <span className="max-w-[35%] break-words text-right font-bold tabular-nums">{formatMoney(shift.amount)}</span>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" disabled={disabled} onClick={() => onEdit(shift)} aria-label={`Edit ${shift.shiftType} shift on ${formatShiftDate(shift.date)}`} className="grid size-9 place-items-center rounded-full border border-line text-purple-deep transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple disabled:cursor-not-allowed disabled:opacity-50"><Pencil aria-hidden="true" size={15} /></button>
                <button type="button" disabled={disabled} onClick={() => onDelete(shift)} aria-label={`Delete ${shift.shiftType} shift on ${formatShiftDate(shift.date)}`} className="grid size-9 place-items-center rounded-full border border-line text-red-700 transition-colors hover:border-red-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple disabled:cursor-not-allowed disabled:opacity-50"><Trash2 aria-hidden="true" size={15} /></button>
              </div>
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

function ShiftSavedToast({ animated }) {
  return (
    <div role="status" className={`pointer-events-none fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-panel border border-line bg-surface/95 px-4 py-3.5 text-ink shadow-lift backdrop-blur-md sm:right-7 ${animated ? "motion-safe:animate-pace-feedback" : ""}`}>
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-pace-active text-purple shadow-[0_0_14px_#a7bbdc66]"><Check size={21} strokeWidth={1.9} /></span>
      <span><span className="block font-display text-2xl font-medium leading-none text-purple-deep">Shift added!</span><span className="mt-0.5 block text-sm leading-snug text-muted">Another step forward.</span></span>
    </div>
  );
}

function DashboardContent() {
  const confirm = useConfirmDialog();
  const { shifts, payRateHistory, payrollPeriods, storageStatus, addShift, updateShift, deleteShift, playSound, celebrate } = useShifts();
  const { savingsGoals } = useSavingsGoals();
  const { nextPayday, preferences } = usePreferences();
  const [today, setToday] = useState(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [shiftPrefill, setShiftPrefill] = useState(null);
  const [preventDuplicate, setPreventDuplicate] = useState(false);
  const [quickMessage, setQuickMessage] = useState("");
  const [recentMessage, setRecentMessage] = useState("");
  const [savedToast, setSavedToast] = useState(null);
  const [highlightedShiftId, setHighlightedShiftId] = useState(null);
  const { lastSuccessfulBackup, createUserBackup } = usePaceData();
  const [backupMessage, setBackupMessage] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const savedToastId = savedToast?.id;
  useEffect(() => {
    // Initialize client time after hydration to avoid a server/client mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date());
  }, []);
  useEffect(() => {
    if (!savedToastId) return undefined;
    const timeout = window.setTimeout(() => {
      setSavedToast(null);
      setHighlightedShiftId(null);
    }, 1750);
    return () => window.clearTimeout(timeout);
  }, [savedToastId]);
  if (!today) return <DashboardLoading />;
  const dashboard = deriveDashboardData(shifts, today, payrollPeriods, nextPayday);
  const payoutDate = getNextPayday(nextPayday, today);
  const counterKey = storageStatus === "loading" ? "loading" : "loaded";
  const backupDue = isBackupReminderDue(lastSuccessfulBackup);

  function openAddShift() {
    setEditingShift(null);
    setShiftPrefill(null);
    setPreventDuplicate(false);
    setQuickMessage("");
    setAddDialogOpen(true);
  }

  function openQuickCopy(mode) {
    const preset = createShiftCopyPreset(shifts, mode, new Date());
    if (!preset) {
      setQuickMessage(mode === "yesterday"
        ? "No shift was recorded yesterday. You can add a shift manually."
        : "Your Work Log is empty. Add your first shift manually.");
      return;
    }
    const conflict = detectShiftDateConflicts(shifts, {
      id: undefined,
      date: preset.date,
      shiftType: preset.shiftType,
    });
    if (conflict.sameType) {
      setQuickMessage(`A ${preset.shiftType} shift is already recorded today. Edit it from Recent Work Shifts instead of creating a duplicate.`);
      return;
    }
    setEditingShift(null);
    setShiftPrefill(preset);
    setPreventDuplicate(true);
    setQuickMessage("");
    setAddDialogOpen(true);
  }

  function openEditShift(shift) {
    const period = getPayrollPeriodForShift(payrollPeriods, shift.id);
    if (hasPayrollPayments(period)) {
      setRecentMessage("This shift belongs to a payroll period with payments. Undo those payments before editing it.");
      return;
    }
    setRecentMessage("");
    setEditingShift(shift);
    setShiftPrefill(null);
    setPreventDuplicate(false);
    setAddDialogOpen(true);
  }

  async function deleteRecentShift(shift) {
    const period = getPayrollPeriodForShift(payrollPeriods, shift.id);
    if (hasPayrollPayments(period)) {
      setRecentMessage("This shift belongs to a payroll period with payments. Undo those payments before deleting it.");
      return;
    }
    if (!await confirm({
      title: "Delete shift?",
      message: `Delete the ${shift.shiftType} shift on ${formatShiftDate(shift.date)}? This will also remove it from any unpaid payroll period.`,
      confirmLabel: "Delete shift",
    })) return;
    if (!await deleteShift(shift.id)) {
      setRecentMessage("Shift could not be deleted. Its record was left unchanged; check storage and try again.");
      return;
    }
    setRecentMessage("");
  }

  async function saveDashboardShift(shift) {
    const isFirstShift = !editingShift && shifts.length === 0;
    const saved = await (editingShift ? updateShift(shift) : addShift(shift));
    if (!saved) return false;
    if (!editingShift) {
      playSound("shift");
      if (isFirstShift) celebrate("shift");
      const animatedCelebration = preferences.celebrations && preferences.animations;
      setHighlightedShiftId(preferences.celebrations ? shift.id : null);
      setSavedToast({ id: shift.id, animatedCelebration });
    }
    setAddDialogOpen(false);
    setEditingShift(null);
    setShiftPrefill(null);
    setPreventDuplicate(false);
    setQuickMessage("");
    setRecentMessage("");
    return true;
  }

  return (
    <div className="pace-stagger space-y-4 sm:space-y-5">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new changes cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      {dashboard.hasPaydayDisagreement && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">A payroll-period payday does not match the saved 14-day payday schedule. Neither date was changed; review Pay Periods and Settings.</p>}
      {backupDue && <section className="flex items-center gap-3 rounded-control border border-purple/10 bg-tint/45 px-3 py-2.5" aria-label="Backup reminder"><div className="min-w-0 flex-1 text-xs leading-4"><p className="font-bold text-purple-deep">{lastSuccessfulBackup ? "Backup reminder" : "Keep a copy of your Pace data."}</p><p className="mt-0.5 truncate text-muted">{lastSuccessfulBackup ? `Last saved ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(lastSuccessfulBackup)}` : "Your records stay safer with a local backup."}</p>{backupMessage && <p role="status" className="mt-1 text-muted">{backupMessage}</p>}</div><button type="button" disabled={backupBusy || storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} onClick={async () => { setBackupBusy(true); const ok = await createUserBackup(); setBackupBusy(false); setBackupMessage(ok ? "Backup saved or shared successfully." : "Backup failed. Your backup date was not changed."); }} className="min-h-9 shrink-0 rounded-full bg-accent bg-(image:--pace-action) px-3 text-xs font-bold text-white disabled:opacity-50">{backupBusy ? "Saving…" : "Back Up"}</button></section>}
      <PaceCompanion />
      <EarningsChart today={today} total={dashboard.monthlyEarnings} chart={dashboard.chart} shiftCount={dashboard.totalShiftCount} animations={preferences.animations} counterKey={counterKey} />
      <PayoutCard amount={dashboard.pendingSalary} date={payoutDate} hasPayday={Boolean(nextPayday)} animations={preferences.animations} counterKey={counterKey} />
      <PaydaySummary today={today} weeklyEarnings={dashboard.weeklyEarnings} />
      <OverviewMetrics data={dashboard} animations={preferences.animations} counterKey={counterKey} />
      <SavingsGoals goals={savingsGoals} animations={preferences.animations} counterKey={counterKey} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <RecentShifts shifts={dashboard.recentShifts} onAdd={openAddShift} onCopyYesterday={() => openQuickCopy("yesterday")} onRepeatLast={() => openQuickCopy("last")} onEdit={openEditShift} onDelete={deleteRecentShift} quickMessage={quickMessage} message={recentMessage} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} highlightedShiftId={highlightedShiftId} celebrations={preferences.celebrations} animations={preferences.animations} />
        <ProgressNote />
      </div>
      {addDialogOpen && <ShiftDialog key={editingShift?.id ?? (shiftPrefill ? `${shiftPrefill.date}-${shiftPrefill.shiftType}-${shiftPrefill.overtimeHours}` : "new-shift")} shift={editingShift} initialValues={shiftPrefill} preventDuplicate={preventDuplicate} existingShifts={shifts} payRateHistory={payRateHistory} onClose={() => { setAddDialogOpen(false); setEditingShift(null); setShiftPrefill(null); setPreventDuplicate(false); }} onSave={saveDashboardShift} />}
      {savedToast && <ShiftSavedToast key={savedToast.id} animated={savedToast.animatedCelebration} />}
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
