"use client";

import { useEffect } from "react";
import { Sparkles, X } from "lucide-react";

export default function AchievementToast({ event, onDismiss }) {
  useEffect(() => {
    if (!event?.kind) return undefined;
    const timer = window.setTimeout(() => onDismiss(event.id), 5200);
    return () => window.clearTimeout(timer);
  }, [event, onDismiss]);

  if (!event || event.kind !== "achievement") return null;
  return <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-sm items-start gap-3 rounded-panel border border-purple/20 bg-paper/95 p-4 text-ink shadow-lift backdrop-blur-xl lg:inset-x-auto lg:right-6 lg:bottom-6">
    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-tint text-purple"><Sparkles aria-hidden="true" size={19} /></span>
    <div className="min-w-0 flex-1"><p className="text-[11px] font-bold uppercase tracking-[0.1em] text-purple">Milestone reached</p><p className="mt-0.5 font-display text-lg font-medium leading-tight">{event.title}</p><p className="mt-1 text-sm leading-5 text-muted">{event.description}</p></div>
    <button type="button" onClick={() => onDismiss(event.id)} aria-label="Dismiss achievement notification" className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-tint hover:text-ink"><X aria-hidden="true" size={17} /></button>
  </div>;
}
