"use client";

import { useMemo, useState } from "react";
import { Award, BriefcaseBusiness, CalendarDays, CreditCard, DollarSign, PiggyBank, WalletCards } from "lucide-react";
import Card from "@/components/ui/Card";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import { useActivityEvents } from "@/lib/hooks/useActivityEvents";
import { filterActivityEvents, groupActivityEvents } from "@/lib/activity-timeline.mjs";
import { formatMoney } from "@/lib/dashboard-data";

const filters = [["all", "All activities"], ["work", "Work"], ["payroll", "Payroll"], ["savings", "Savings"], ["installments", "Installments"], ["achievements", "Achievements"]];
const iconMap = { work: BriefcaseBusiness, payroll: WalletCards, savings: PiggyBank, installments: CreditCard, achievements: Award };

function formatDate(value, options) {
  return value ? new Intl.DateTimeFormat("en-PH", options).format(new Date(value.length === 10 ? value + "T12:00:00" : value)) : "Date unavailable";
}

function groupLabel(group, today) {
  if (group.label === "Date unavailable") return group.label;
  const date = new Date(group.key + "T12:00:00");
  const current = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const days = Math.round((current.getTime() - date.getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return "Earlier this week";
  return formatDate(group.key, { month: "long", day: "numeric", year: "numeric" });
}

function eventDetails(event) {
  const details = event.details || {};
  const rows = [];
  if (details.shiftDate) rows.push(["Shift date", formatDate(details.shiftDate, { dateStyle: "medium" })]);
  if (details.shiftType) rows.push(["Shift type", details.shiftType === "night" ? "Night" : "Day"]);
  if (details.hours != null) rows.push(["Working hours", details.hours]);
  if (details.regularEarnings != null) rows.push(["Regular earnings", formatMoney(details.regularEarnings)]);
  if (details.overtimeEarnings != null) rows.push(["Overtime earnings", formatMoney(details.overtimeEarnings)]);
  if (details.totalEarnings != null) rows.push(["Total earnings", formatMoney(details.totalEarnings)]);
  if (details.goalName) rows.push(["Savings goal", details.goalName]);
  if (details.contributionDate) rows.push(["Contribution date", formatDate(details.contributionDate, { dateStyle: "medium" })]);
  if (details.paymentDate) rows.push(["Payment date", formatDate(details.paymentDate, { dateStyle: "medium" })]);
  if (details.periodStartDate) rows.push(["Payroll period", details.periodStartDate + " – " + details.periodEndDate]);
  if (details.installmentNumber != null) rows.push(["Installment", details.installmentNumber]);
  return rows;
}

function EventRow({ event, onOpen, isLast }) {
  const Icon = iconMap[event.category] || CalendarDays;
  return <li className="relative pl-12"><span aria-hidden="true" className="absolute left-0 top-0 grid size-9 place-items-center rounded-full border border-line bg-surface text-purple shadow-sm"><Icon size={16} /></span>{!isLast && <span aria-hidden="true" className="absolute left-[1.05rem] top-9 h-[calc(100%+0.75rem)] w-px bg-line" />}<button type="button" onClick={() => onOpen(event)} className="block w-full rounded-control border border-transparent pb-4 text-left transition-colors hover:border-line hover:bg-surface/70 focus-visible:outline-2 focus-visible:outline-purple"><div className="flex flex-wrap items-start justify-between gap-2"><p className="font-bold leading-5">{event.title}</p>{event.amount != null && <span className="font-mono text-sm font-bold tabular-nums text-purple-deep">{formatMoney(event.amount)}</span>}</div><p className="mt-0.5 text-sm leading-5 text-muted">{event.description}</p><p className="mt-1 text-xs text-muted">{event.occurrenceDate ? formatDate(event.occurrenceDate, { dateStyle: "medium" }) : "Date unavailable"}{event.createdAt ? " · recorded " + formatDate(event.createdAt, { dateStyle: "medium" }) : ""}</p></button></li>;
}

export default function ActivityTimeline() {
  const { activityEvents = [], storageStatus } = useActivityEvents();
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState(null);
  const today = useMemo(() => new Date(), []);
  const events = filterActivityEvents(activityEvents, category);
  const groups = groupActivityEvents(events, today);
  return <section aria-labelledby="activity-timeline-title" className="pace-stagger">
    {storageStatus === "corrupt" && <p role="alert" className="mb-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Stored Pace data could not be read; the timeline may be incomplete.</p>}
    <Card className="p-5 sm:p-6"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-tint text-purple"><CalendarDays aria-hidden="true" size={20} /></span><div><p className="text-xs font-bold uppercase tracking-[0.1em] text-purple">Activity history</p><h2 id="activity-timeline-title" className="mt-1 font-display text-2xl font-medium">Your Pace timeline</h2><p className="mt-1 text-sm leading-5 text-muted">A chronological record of activity supported by your saved work, payroll, savings, and achievement data.</p></div></div><div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter activity timeline">{filters.map(([value, label]) => <button key={value} type="button" onClick={() => { setCategory(value); setSelected(null); }} aria-pressed={category === value} className={"shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors " + (category === value ? "border-purple bg-selection text-purple-deep" : "border-line bg-surface text-muted hover:bg-tint")}>{label}</button>)}</div></Card>
    {!events.length ? <div className="mt-4"><EmptyStatePanel icon={DollarSign} title={category === "all" ? "No activity recorded yet." : "No matching activity."} description={category === "all" ? "Your timeline will fill as you record work and financial activity in Pace." : "Try another category to see more of your saved activity."} /></div> : <div className="mt-5 space-y-5">{groups.map((group) => <section key={group.key} aria-labelledby={"timeline-" + group.key}><h3 id={"timeline-" + group.key} className="mb-3 text-xs font-bold uppercase tracking-[0.1em] text-muted">{groupLabel(group, today)}</h3><ol className="space-y-3">{group.events.map((event, index) => <EventRow key={event.id} event={event} onOpen={setSelected} isLast={index === group.events.length - 1} />)}</ol></section>)}</div>}
    {selected && <Card className="mt-5 border-purple/20 bg-pace-mist p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.1em] text-purple">Activity details</p><h3 className="mt-1 font-display text-xl font-medium">{selected.title}</h3><p className="mt-1 text-sm text-muted">{selected.description}</p></div><button type="button" onClick={() => setSelected(null)} className="rounded-full px-3 py-1 text-xs font-bold text-purple-deep hover:bg-surface">Close</button></div>{selected.amount != null && <p className="mt-4 font-display text-2xl tabular-nums">{formatMoney(selected.amount)}</p>}{eventDetails(selected).length > 0 && <dl className="mt-3 grid gap-2 border-t border-purple/15 pt-3 text-sm sm:grid-cols-2">{eventDetails(selected).map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>}<p className="mt-3 text-xs text-muted">{selected.createdAt ? "Recorded " + new Date(selected.createdAt).toLocaleString("en-PH") : "No creation timestamp was stored for this event."}</p></Card>}
  </section>;
}
