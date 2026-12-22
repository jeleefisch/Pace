"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatDateKey, getDeviceDateKey, parseLocalDate } from "@/lib/dashboard-data";
import { roundMoney } from "@/lib/pace-calculations.mjs";
import PaceDate from "@/components/ui/PaceDate";
import PaceSelect from "@/components/ui/PaceSelect";

export default function SavingsTransferDialog({ sourceGoal, goals, storageStatus, onClose, onSave }) {
  const dialog = useRef(null);
  const submitting = useRef(false);
  const [targetGoalId, setTargetGoalId] = useState(goals[0]?.id ?? "");
  const [date, setDate] = useState(getDeviceDateKey());
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (!element) return undefined;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const numericAmount = Number(amount);
    if (!targetGoalId || !goals.some((goal) => goal.id === targetGoalId)) return setError("Choose another active savings goal.");
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || formatDateKey(parseLocalDate(date)) !== date) return setError("Choose a valid date.");
    if (!amount.trim() || !Number.isFinite(numericAmount) || roundMoney(numericAmount) <= 0 || numericAmount > 100_000_000) {
      return setError("Enter an amount of at least PHP 0.01 and no more than PHP 100,000,000.");
    }
    submitting.current = true;
    const accepted = await onSave({
      id: globalThis.crypto?.randomUUID?.() ?? `transfer-${Date.now()}`,
      fromGoalId: sourceGoal.id,
      toGoalId: targetGoalId,
      date,
      amount: roundMoney(numericAmount),
      note: note.trim(),
      createdAt: Date.now(),
    });
    if (!accepted) {
      submitting.current = false;
      setError(storageStatus === "corrupt" || storageStatus === "unavailable" || storageStatus === "loading"
        ? "The transfer was not saved because storage is unavailable or the saved data could not be read."
        : "This transfer would make a goal's balance negative at some point in its history. Check both goals' balances and transaction dates.");
    }
  }

  return (
    <dialog ref={dialog} data-pace-dialog="" aria-labelledby="savings-transfer-title" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) onClose(); }} className="fixed inset-0 m-auto max-h-[min(92dvh,42rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-panel border border-line bg-surface p-0 text-ink shadow-panel backdrop:bg-ink/40 sm:w-[calc(100%-2rem)]">
      <div className="p-5 sm:p-6">
        <div className="-mx-5 -mt-5 mb-5 flex items-start justify-between gap-3 border-b border-line bg-(image:--pace-pearl) px-5 py-5 sm:-mx-6 sm:-mt-6 sm:px-6"><div><h2 id="savings-transfer-title" className="font-display text-2xl font-medium tracking-tight">Transfer between goals</h2><p className="mt-1 text-sm leading-5 text-muted">Move savings from {sourceGoal.name} to another goal. Both entries are saved together.</p></div><button type="button" onClick={onClose} aria-label="Close transfer dialog" className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface/80 transition-colors hover:bg-tint"><X aria-hidden="true" size={18} /></button></div>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <PaceSelect id="savings-transfer-target" label="Transfer to" value={targetGoalId} onChange={(value) => { setTargetGoalId(value); setError(""); }} options={goals.map((goal) => ({ value: goal.id, label: goal.name }))} />
          <PaceDate id="savings-transfer-date" label="Date" value={date} required onChange={(value) => { setDate(value); setError(""); }} />
          <label htmlFor="savings-transfer-amount" className="grid gap-1.5 text-sm font-bold">Amount
            <input id="savings-transfer-amount" type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
          </label>
          <label htmlFor="savings-transfer-note" className="grid gap-1.5 text-sm font-bold">Note <span className="font-normal text-muted">(optional)</span>
            <input id="savings-transfer-note" maxLength="160" value={note} onChange={(event) => { setNote(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end"><button type="button" onClick={onClose} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold transition-colors hover:bg-tint">Cancel</button><button type="submit" className="min-h-11 rounded-full bg-accent bg-(image:--pace-action) px-5 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98]">Save transfer</button></div>
        </form>
      </div>
    </dialog>
  );
}
