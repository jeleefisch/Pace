"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatDateKey, formatMoney, getDeviceDateKey, parseLocalDate } from "@/lib/dashboard-data";
import { roundMoney } from "@/lib/pace-calculations.mjs";
import PaceDate from "@/components/ui/PaceDate";

export default function MoneyTransactionDialog({ transaction = null, initialType, labels, title, appearance = "default", storageStatus, onClose, onSave }) {
  const dialog = useRef(null);
  const submitting = useRef(false);
  const [date, setDate] = useState(() => transaction?.date ?? getDeviceDateKey());
  const [type, setType] = useState(() => transaction?.type ?? initialType ?? labels[0].value);
  const [amount, setAmount] = useState(() => String(transaction?.amount ?? ""));
  const [note, setNote] = useState(() => transaction?.note ?? "");
  const [error, setError] = useState("");
  const pondoStyle = appearance === "pondo";
  const ledgerStyle = pondoStyle || appearance === "savings";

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
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parseLocalDate(date).getTime()) || formatDateKey(parseLocalDate(date)) !== date) return setError("Choose a valid date.");
    if (!amount.trim() || !Number.isFinite(numericAmount) || roundMoney(numericAmount) <= 0 || numericAmount > 100_000_000) return setError("Enter an amount of at least PHP 0.01 and no more than PHP 100,000,000.");
    submitting.current = true;
    const accepted = await onSave({
      id: transaction?.id ?? globalThis.crypto?.randomUUID?.() ?? `entry-${Date.now()}`,
      date,
      type,
      amount: roundMoney(numericAmount),
      note: note.trim(),
      createdAt: transaction?.createdAt ?? Date.now(),
    });
    if (!accepted) {
      submitting.current = false;
      setError(storageStatus === "corrupt" || storageStatus === "unavailable" || storageStatus === "loading"
        ? "This entry was not saved because browser storage is unavailable or the saved data could not be read. Existing data was left untouched."
        : "This entry would make the balance negative. Reduce the amount or change the entry type.");
      return;
    }
  }

  return (
    <dialog ref={dialog} data-pace-dialog="" aria-labelledby="money-entry-title" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) onClose(); }} className={`fixed inset-0 m-auto max-h-[min(92dvh,42rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-panel border border-line p-0 text-ink backdrop:bg-ink/40 sm:w-[calc(100%-2rem)] ${pondoStyle ? "bg-paper shadow-lift" : "bg-surface shadow-panel"}`}>
      <div className="p-5 sm:p-6">
        <div className={`flex items-start justify-between gap-3 ${ledgerStyle ? "-mx-5 -mt-5 mb-5 border-b border-line bg-(image:--pace-pearl) px-5 py-5 sm:-mx-6 sm:-mt-6 sm:px-6" : ""}`}><div><h2 id="money-entry-title" className={`font-display text-2xl font-medium ${ledgerStyle ? "tracking-tight" : ""}`}>{transaction ? `Edit ${title}` : title}</h2><p className={`mt-1 text-sm text-muted ${ledgerStyle ? "leading-5" : ""}`}>Enter a positive amount. The selected type determines its effect on the balance.</p></div><button type="button" onClick={onClose} aria-label={`Close ${title} dialog`} className={`grid size-10 shrink-0 place-items-center rounded-full border border-line hover:bg-tint ${ledgerStyle ? "bg-surface/80 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple" : ""}`}><X aria-hidden="true" size={18} /></button></div>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <PaceDate id="money-entry-date" label="Date" value={date} required onChange={setDate} />
          <fieldset><legend className="mb-2 text-sm font-bold">Entry type</legend><div className="grid grid-cols-2 gap-2">{labels.map((item) => <button type="button" key={item.value} aria-pressed={type === item.value} onClick={() => setType(item.value)} className={`min-h-11 rounded-control border px-3 text-sm font-bold ${ledgerStyle ? "transition-colors" : ""} ${type === item.value ? `border-purple ${ledgerStyle ? "bg-(image:--pace-active)" : "bg-tint"} text-purple-deep` : `${ledgerStyle ? "bg-surface " : ""}border-line text-muted hover:bg-tint`}`}>{item.label}</button>)}</div></fieldset>
          <label htmlFor="money-entry-amount" className="grid gap-1.5 text-sm font-bold">Amount<input id="money-entry-amount" type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" required value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" /><span className="text-xs font-normal text-muted">Example: {formatMoney(100)}</span></label>
          <label htmlFor="money-entry-note" className="grid gap-1.5 text-sm font-bold">Note <span className="font-normal text-muted">(optional)</span><input id="money-entry-note" maxLength="160" value={note} onChange={(event) => { setNote(event.target.value); setError(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" /></label>
          {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end"><button type="button" onClick={onClose} className={`min-h-11 rounded-full border border-line px-5 text-sm font-bold ${ledgerStyle ? "transition-colors hover:bg-tint" : "hover:bg-tint"}`}>Cancel</button><button type="submit" className={`min-h-11 rounded-full bg-accent px-5 text-sm font-bold text-white ${ledgerStyle ? "bg-(image:--pace-action) shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:scale-[.98]" : "hover:bg-purple-deep"}`}>Save entry</button></div>
        </form>
      </div>
    </dialog>
  );
}
