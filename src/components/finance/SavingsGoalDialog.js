"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export default function SavingsGoalDialog({ goal = null, kind = "standard", storageStatus, onClose, onSave }) {
  const dialog = useRef(null);
  const submitting = useRef(false);
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(String(goal?.target ?? ""));
  const [error, setError] = useState("");
  const iphone = kind === "iphone";

  useEffect(() => {
    const element = dialog.current;
    if (!element) return undefined;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const price = Number(target);
    if (!name.trim()) return setError(iphone ? "Enter the iPhone model name." : "Enter a goal name.");
    if (name.trim().length > 80) return setError("Keep the goal name to 80 characters or fewer.");
    if (!target.trim() || !Number.isFinite(price) || Math.round(price * 100) <= 0 || price > 100_000_000) return setError("Enter a target of at least PHP 0.01 and no more than PHP 100,000,000.");
    submitting.current = true;
    const accepted = await onSave({
      id: goal?.id ?? globalThis.crypto?.randomUUID?.() ?? `goal-${Date.now()}`,
      kind,
      name: name.trim(),
      target: price,
      transactions: goal?.transactions ?? [],
    });
    if (!accepted) {
      submitting.current = false;
      setError(storageStatus === "corrupt" || storageStatus === "unavailable" || storageStatus === "loading"
        ? "This goal was not saved because browser storage is unavailable or the saved data could not be read. Existing data was left untouched."
        : "This goal could not be saved. Check that there is only one iPhone goal.");
    }
  }

  return <dialog ref={dialog} data-pace-dialog="" aria-labelledby="savings-goal-title" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) onClose(); }} className="fixed inset-0 m-auto max-h-[min(92dvh,42rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-panel border border-line bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/40 sm:w-[calc(100%-2rem)]">
    <div className="p-5 sm:p-6">
      <div className="-mx-5 -mt-5 mb-5 flex items-start justify-between gap-3 border-b border-line bg-(image:--pace-pearl) px-5 py-5 sm:-mx-6 sm:-mt-6 sm:px-6"><div><h2 id="savings-goal-title" className="font-display text-2xl font-medium tracking-tight">{goal ? "Edit goal" : iphone ? "Set up iPhone goal" : "Add savings goal"}</h2><p className="mt-1 text-sm leading-5 text-muted">Set a name and target. Contributions and withdrawals update progress.</p></div><button type="button" onClick={onClose} aria-label="Close savings goal dialog" className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface/80 transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple"><X aria-hidden="true" size={18} /></button></div>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <label htmlFor="goal-name" className="grid gap-1.5 text-sm font-bold">{iphone ? "iPhone model name" : "Goal name"}<input id="goal-name" maxLength="80" autoFocus value={name} onChange={(event) => { setName(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" /></label>
        <label htmlFor="goal-target" className="grid gap-1.5 text-sm font-bold">{iphone ? "Target price" : "Target amount"}<input id="goal-target" type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" value={target} onChange={(event) => { setTarget(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" /></label>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end"><button type="button" onClick={onClose} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold transition-colors hover:bg-tint">Cancel</button><button type="submit" className="min-h-11 rounded-full bg-accent bg-(image:--pace-action) px-5 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98]">Save goal</button></div>
      </form>
    </div>
  </dialog>;
}
