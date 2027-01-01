"use client";

import { BriefcaseBusiness, LockKeyhole, PiggyBank, Target, Trophy, WalletCards } from "lucide-react";
import Card from "@/components/ui/Card";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import ProgressBar from "@/components/ui/ProgressBar";
import { useShifts } from "@/lib/hooks/useShifts";
import { useSavingsGoals } from "@/lib/hooks/useSavingsGoals";
import { useAchievements } from "@/lib/hooks/useAchievements";
import { formatMoney } from "@/lib/dashboard-data";
import { ACHIEVEMENT_DEFINITIONS, getAchievementMetrics, getAchievementProgress } from "@/lib/achievement-engine.mjs";

const categoryInfo = {
  work: { label: "Work", icon: BriefcaseBusiness, tone: "text-blue-ink", surface: "bg-blue-tint/55" },
  earnings: { label: "Earnings", icon: WalletCards, tone: "text-purple-deep", surface: "bg-tint/55" },
  savings: { label: "Savings", icon: PiggyBank, tone: "text-[#735435]", surface: "bg-[#f3ede2]" },
};

function formatProgress(definition, progress) {
  if (definition.metric === "earnings" || definition.metric === "savings") return `${formatMoney(progress.value)} / ${formatMoney(definition.threshold / 100)}`;
  if (definition.metric === "goalProgress") return `${Math.round(progress.value)}% of active goals`;
  return `${progress.value} / ${definition.threshold} ${definition.metric}`;
}

function AchievementCard({ definition, record, metrics }) {
  const progress = getAchievementProgress(definition, metrics);
  const unlocked = Boolean(record);
  return <article className={`rounded-control border p-4 transition-colors ${unlocked ? "border-purple/20 bg-pace-mist" : "border-line bg-surface/70"}`}>
    <div className="flex items-start gap-3">
      <span className={`grid size-10 shrink-0 place-items-center rounded-2xl ${unlocked ? "bg-tint text-purple" : "bg-line/60 text-muted"}`}>
        {unlocked ? <Trophy aria-hidden="true" size={19} /> : <LockKeyhole aria-hidden="true" size={18} />}
      </span>
      <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><h4 className={`font-display text-lg font-medium leading-tight ${unlocked ? "text-ink" : "text-muted"}`}>{definition.title}</h4><span className={`mt-1 size-2 shrink-0 rounded-full ${unlocked ? "bg-purple" : "bg-line"}`} aria-label={unlocked ? "Unlocked" : "Locked"} /></div><p className="mt-1 text-sm leading-5 text-muted">{definition.description}</p><p className="mt-2 text-xs font-bold text-muted">Condition: {definition.condition}</p>{unlocked ? <p className="mt-1 text-xs text-purple-deep">Unlocked {new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" }).format(new Date(record.unlockedAt))}{record.source === "backfill" ? " · From existing records" : ""}</p> : <><ProgressBar value={progress.percent} label={`${definition.title}: ${Math.round(progress.percent)}% complete`} className="mt-3" /><p className="mt-1 text-xs text-muted">{formatProgress(definition, progress)}</p></>}</div>
    </div>
  </article>;
}

export default function Achievements() {
  const { shifts, storageStatus } = useShifts();
  const { savingsGoals } = useSavingsGoals();
  const { achievements } = useAchievements();
  const metrics = getAchievementMetrics({ shifts, savingsGoals });
  const unlockedById = new Map(achievements.map((record) => [record.id, record]));
  const unlockedCount = ACHIEVEMENT_DEFINITIONS.filter((definition) => unlockedById.has(definition.id)).length;
  const categories = ["work", "earnings", "savings"];

  return <div className="pace-stagger space-y-5 sm:space-y-6">
    {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Stored Pace data could not be read; achievement progress may be incomplete.</p>}
    <Card className="overflow-hidden bg-pace-mist p-5 sm:p-6"><div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-surface/80 text-purple shadow-sm"><Trophy aria-hidden="true" size={21} /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.1em] text-purple">Pace milestones</p><h2 className="mt-1 font-display text-[2.1rem] font-medium leading-none tracking-tight">Progress worth noticing</h2><p className="mt-2 max-w-2xl text-sm leading-5 text-muted">Achievements recognize recorded work, shift earnings, and real savings progress. They stay tied to your Pace history and never reward unhealthy overwork.</p></div></div><div className="mt-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-muted">Overall progress</p><p className="mt-1 font-display text-3xl font-medium tabular-nums">{unlockedCount}<span className="text-lg text-muted"> / {ACHIEVEMENT_DEFINITIONS.length}</span></p></div><p className="text-sm text-muted">{unlockedCount === 0 ? "Your first milestone is waiting." : unlockedCount === ACHIEVEMENT_DEFINITIONS.length ? "Every milestone unlocked." : `${ACHIEVEMENT_DEFINITIONS.length - unlockedCount} milestones still ahead.`}</p></div><ProgressBar value={unlockedCount / ACHIEVEMENT_DEFINITIONS.length * 100} label={`${unlockedCount} of ${ACHIEVEMENT_DEFINITIONS.length} achievements unlocked`} className="mt-3" /></Card>
    {categories.map((category) => { const info = categoryInfo[category]; const Icon = info.icon; const definitions = ACHIEVEMENT_DEFINITIONS.filter((definition) => definition.category === category); return <section key={category} aria-labelledby={`achievements-${category}`}><div className="mb-3 flex items-center gap-2"><span className={`grid size-9 place-items-center rounded-xl ${info.surface} ${info.tone}`}><Icon aria-hidden="true" size={17} /></span><div><h3 id={`achievements-${category}`} className="font-display text-2xl font-medium">{info.label}</h3><p className="text-sm text-muted">{definitions.filter((definition) => unlockedById.has(definition.id)).length} of {definitions.length} unlocked</p></div></div><div className="grid gap-3 sm:grid-cols-2">{definitions.map((definition) => <AchievementCard key={definition.id} definition={definition} record={unlockedById.get(definition.id)} metrics={metrics} />)}</div></section>; })}
    {!ACHIEVEMENT_DEFINITIONS.length && <EmptyStatePanel icon={Target} title="No milestones configured" description="Achievements will appear here when Pace has milestone definitions available." />}
  </div>;
}
