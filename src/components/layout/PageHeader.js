"use client";

import Image from "next/image";
import Link from "next/link";
import { Bell, CalendarDays, Menu } from "lucide-react";
import { forwardRef, useEffect, useRef, useState } from "react";
import { useShifts } from "@/lib/hooks/useShifts";
import { useSavingsGoals } from "@/lib/hooks/useSavingsGoals";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { getNextPayday } from "@/lib/dashboard-data";
import PwaControls from "@/components/pwa/PwaControls";

const IconButton = forwardRef(function IconButton({ label, children, onClick, ...props }, ref) {
  return <button ref={ref} aria-label={label} className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted transition-[background-color,border-color,color,scale] duration-200 ease-pace hover:border-purple/35 hover:bg-tint hover:text-purple active:scale-[.97]" onClick={onClick} type="button" {...props}>{children}</button>;
});

function NotificationButton() {
  const { shifts, payrollPeriods } = useShifts();
  const { savingsGoals } = useSavingsGoals();
  const { nextPayday } = usePreferences();
  const [open, setOpen] = useState(false);
  const [today, setToday] = useState(null);
  const root = useRef(null);
  useEffect(() => {
    // Defer device time until hydration; Next treats render-time new Date() as unstable.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date());
  }, []);
  const payday = nextPayday && today ? getNextPayday(nextPayday, today) : null;
  const daysToPayday = payday ? Math.round((Date.UTC(payday.getFullYear(), payday.getMonth(), payday.getDate()) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000) : null;
  const unpaid = shifts.filter((shift) => !shift.paid).length;
  const closeGoals = savingsGoals.filter((goal) => {
    const balance = goal.transactions.reduce((sum, entry) => sum + (entry.type === "contribution" ? entry.amount : -entry.amount), 0);
    return goal.target > 0 && balance / goal.target >= 0.9;
  });
  const items = [];
  if (!nextPayday) items.push({ id: "payday", text: "Set your payday", detail: "Choose a date in Settings." });
  else if (daysToPayday >= 0 && daysToPayday <= 3) items.push({ id: "payday", text: daysToPayday === 0 ? "Payday is today" : `Payday in ${daysToPayday} ${daysToPayday === 1 ? "day" : "days"}`, detail: "Your next scheduled payday." });
  if (unpaid) items.push({ id: "unpaid", text: `${unpaid} unpaid ${unpaid === 1 ? "shift" : "shifts"}`, detail: payrollPeriods.some((period) => period.payments.length) ? "Your estimate applies payments and deductions recorded for payroll periods." : "Your payout estimate includes all unpaid shifts." });
  closeGoals.forEach((goal) => items.push({ id: goal.id, text: `${goal.name} is close to its target`, detail: "You’re at least 90% of the way there." }));

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === "Escape") { setOpen(false); root.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  return <div className="relative" ref={root}>
    <IconButton label="Notifications" aria-haspopup="dialog" aria-expanded={open} aria-controls="pace-notifications" onClick={() => setOpen((value) => !value)}><Bell aria-hidden="true" size={18} strokeWidth={1.8} /></IconButton>
    {open && <div id="pace-notifications" role="dialog" aria-label="Notifications" className="absolute right-0 top-[calc(100%+0.65rem)] z-50 w-[min(20rem,calc(100vw-2.5rem))] rounded-panel border border-line bg-surface bg-pace-pearl p-4 text-left shadow-lift motion-safe:animate-pace-reveal"><h2 className="border-b border-line pb-2 font-display text-xl font-medium">Notifications</h2>{items.length ? <ul className="mt-3 divide-y divide-line">{items.map((item) => <li key={item.id} className="py-3 first:pt-0 last:pb-0"><p className="text-sm font-bold">{item.text}</p><p className="mt-1 text-xs leading-5 text-muted">{item.detail}</p></li>)}</ul> : <p className="mt-3 text-sm text-muted">You’re all caught up.</p>}</div>}
  </div>;
}

export default function PageHeader({ title, description, onOpenNavigation, navigationExpanded, navigationTriggerRef }) {
  const [today, setToday] = useState(null);
  useEffect(() => {
    // Read device-local month after hydration to keep the server markup stable.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date());
  }, []);
  const monthLabel = today ? new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric" }).format(today) : "";
  return <header className="bg-transparent">
    <div className="mx-auto max-w-[1410px] px-5 sm:px-8 xl:px-10">
      <div className="flex items-center justify-between gap-3 border-b border-line/60 py-2.5 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconButton label="Open workspace navigation" onClick={onOpenNavigation} ref={navigationTriggerRef} aria-expanded={navigationExpanded} aria-controls="pace-mobile-navigation"><Menu aria-hidden="true" size={19} /></IconButton>
          <Link href="/" className="inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-control px-1" aria-label="Pace dashboard"><Image src="/pace-mark.svg" alt="" width={32} height={32} className="size-8 shrink-0" priority /><span className="font-display text-2xl font-medium leading-none tracking-tight text-ink">Pace</span></Link>
        </div>
        <NotificationButton />
      </div>
      <div className="flex items-center justify-between gap-4 pt-6 pb-5 sm:pt-8 sm:pb-6">
        <div key={title} className="min-w-0 motion-safe:animate-pace-page"><p aria-hidden="true" className="flex h-4 items-center gap-1"><span className="h-px w-7 bg-linear-to-r from-purple/70 to-[#a8a5d8]" /><span className="size-1 rotate-45 rounded-[1px] bg-[#a8a5d8]" /></p><h1 className="mt-2 truncate font-display text-[clamp(2.65rem,5.6vw,4.35rem)] font-medium leading-[0.92] tracking-[-0.055em] text-ink">{title}<span aria-hidden="true" className="text-purple">.</span></h1><p className="mt-2.5 max-w-2xl text-sm leading-6 text-muted sm:text-base">{description}</p></div>
        <div className="hidden shrink-0 items-center gap-2.5 self-start lg:flex">{today && <time dateTime={`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface/80 px-4 text-sm font-bold text-muted"><CalendarDays aria-hidden="true" size={16} className="text-purple" />{monthLabel}</time>}<NotificationButton /></div>
      </div>
    </div>
    <div className="mx-auto flex max-w-[1410px] justify-end px-5 sm:px-8 xl:px-10"><PwaControls /></div>
  </header>;
}
