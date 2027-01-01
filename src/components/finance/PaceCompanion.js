"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, PiggyBank, Sparkles, TrendingUp, BriefcaseBusiness } from "lucide-react";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { useShifts } from "@/lib/hooks/useShifts";
import { useSavingsGoals } from "@/lib/hooks/useSavingsGoals";
import { createPaceInsights, getPaceGreeting, normalizeCompanionPreferences } from "@/lib/pace-companion.mjs";
import { useActivityEvents } from "@/lib/hooks/useActivityEvents";

const iconMap = { calendar: CalendarDays, clock: Clock3, savings: PiggyBank, sparkles: Sparkles, trend: TrendingUp, work: BriefcaseBusiness };

function Icon({ name }) {
  const Component = iconMap[name] ?? Sparkles;
  return <Component aria-hidden="true" size={19} strokeWidth={1.8} />;
}

export default function PaceCompanion() {
  const { shifts, payrollPeriods } = useShifts();
  const { savingsGoals } = useSavingsGoals();
  const { nextPayday, preferences } = usePreferences();
  const { activityEvents } = useActivityEvents();
  const [today, setToday] = useState(null);
  const [insightIndex, setInsightIndex] = useState(0);
  const companion = normalizeCompanionPreferences(preferences.companion);

  useEffect(() => {
    // Read the device clock after hydration and keep greetings current.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date());
    const interval = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const insights = useMemo(() => today
    ? createPaceInsights({ today, shifts, payrollPeriods, nextPayday, savingsGoals, activityEvents })
    : [], [today, shifts, payrollPeriods, nextPayday, savingsGoals, activityEvents]);
  useEffect(() => {
    // Keep the selected insight valid after records change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInsightIndex((index) => insights.length ? index % insights.length : 0);
  }, [insights.length]);
  useEffect(() => {
    if (insights.length < 2) return undefined;
    const interval = window.setInterval(() => setInsightIndex((index) => (index + 1) % insights.length), 8_000);
    return () => window.clearInterval(interval);
  }, [insights.length]);

  if (!today || (!companion.greetings && !companion.insights)) return null;
  const greeting = companion.greetings ? getPaceGreeting({ today, shifts, nextPayday, savingsGoals, preferences: companion }) : null;
  const insight = companion.insights ? insights[insightIndex] : null;

  return <section aria-labelledby="pace-companion-title" className="relative isolate overflow-hidden rounded-panel border border-purple/15 bg-pace-mist p-4 shadow-panel sm:p-5" data-pace-card="">
    <div className="absolute -right-8 -top-10 size-36 rounded-full bg-blue/15 blur-2xl" aria-hidden="true" />
    {greeting && <div className="relative flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-surface/80 text-purple shadow-sm"><Sparkles aria-hidden="true" size={17} strokeWidth={1.8} /></span>
      <div className="min-w-0"><p className="text-[11px] font-bold uppercase tracking-[0.12em] text-purple">Pace Companion</p><h2 id="pace-companion-title" className="mt-1 font-display text-[clamp(2rem,8vw,2.45rem)] font-medium leading-[0.94] tracking-[-0.035em]">{greeting.title}</h2><p className="mt-1.5 text-sm leading-5 text-muted">{greeting.message}</p></div>
    </div>}
    {insight && <div className={`relative ${greeting ? "mt-3 border-t border-purple/15 pt-3" : ""}`} aria-live="polite">
      <div className="flex items-start gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-xl bg-surface/75 text-blue-ink"><Icon name={insight.icon} /></span><div className="min-w-0 flex-1"><p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">Progress insight</p><h3 className="mt-0.5 font-display text-lg font-medium leading-tight">{insight.title}</h3><p className="mt-0.5 text-sm leading-5 text-muted">{insight.description}</p></div></div>
      {insights.length > 1 && <button type="button" onClick={() => setInsightIndex((index) => (index + 1) % insights.length)} className="mt-2 min-h-8 rounded-full border border-line bg-surface/75 px-3 text-xs font-bold text-purple-deep transition-colors hover:bg-surface">View another insight <span aria-hidden="true">→</span></button>}
    </div>}
  </section>;
}
