"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { usePondo } from "@/lib/hooks/usePondo";
import { formatMoney, formatShiftDate } from "@/lib/dashboard-data";
import { roundMoney } from "@/lib/pace-calculations.mjs";
import Card from "@/components/ui/Card";
import MoneyTransactionDialog from "@/components/finance/MoneyTransactionDialog";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import OrbitArt from "@/components/ui/OrbitArt";

const entryLabels = [{ value: "in", label: "Money in" }, { value: "out", label: "Money out" }];
const signedAmount = (entry) => entry.type === "in" ? entry.amount : -entry.amount;

export default function PondoLedger() {
  const { pondoTransactions, pondoBalance, upsertPondoTransaction, deletePondoTransaction, storageStatus, playSound } = usePondo();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");

  const totals = useMemo(() => pondoTransactions.reduce((value, item) => ({
    moneyIn: value.moneyIn + (item.type === "in" ? item.amount : 0),
    moneyOut: value.moneyOut + (item.type === "out" ? item.amount : 0),
  }), { moneyIn: 0, moneyOut: 0 }), [pondoTransactions]);

  const history = useMemo(() => {
    const ordered = [...pondoTransactions]
      .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0))
    const result = ordered.reduce((state, item) => {
      const runningBalance = roundMoney(state.balance + signedAmount(item));
      return { balance: runningBalance, entries: [...state.entries, { ...item, runningBalance }] };
    }, { balance: 0, entries: [] });
    return result.entries.reverse();
  }, [pondoTransactions]);

  async function saveEntry(entry) {
    const accepted = await upsertPondoTransaction(entry);
    if (accepted) {
      playSound("transaction");
      setDialogOpen(false);
      setMessage("");
    }
    return accepted;
  }

  async function confirmDelete(entry) {
    if (!window.confirm(`Delete this ${entry.type === "in" ? "money-in" : "money-out"} entry from ${formatShiftDate(entry.date)}?`)) return;
    if (!await deletePondoTransaction(entry.id)) setMessage("This money-in entry cannot be deleted because it would make the Pondo balance negative.");
    else setMessage("");
  }

  return (
    <div className="pace-stagger space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new entries cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="relative isolate overflow-hidden bg-linear-to-br from-[#392d54] to-[#596187] p-5 text-white sm:col-span-3 sm:p-6">
          <OrbitArt className="absolute -right-9 -bottom-12 -z-10 w-[min(75%,20rem)] text-[#c7b9ec]/35" />
          <p className="flex items-center gap-2 text-sm font-bold text-white/80"><Wallet aria-hidden="true" size={17} />General fund balance</p>
          <p className="mt-2 font-display text-4xl font-medium tracking-tight tabular-nums">{formatMoney(pondoBalance)}</p>
          <p className="mt-1 text-sm text-white/75">Money in minus money out</p>
        </Card>
        <Card className="p-5"><p className="text-sm font-bold text-muted">Total money in</p><p className="mt-1 font-display text-2xl font-medium tabular-nums">{formatMoney(totals.moneyIn)}</p></Card>
        <Card className="p-5"><p className="text-sm font-bold text-muted">Total money out</p><p className="mt-1 font-display text-2xl font-medium tabular-nums">{formatMoney(totals.moneyOut)}</p></Card>
        <Card className="flex items-center justify-between gap-3 p-5"><div><p className="text-sm font-bold text-muted">Pondo history</p><p className="mt-1 font-display text-2xl font-medium tabular-nums">{pondoTransactions.length} entries</p></div><button type="button" disabled={storageStatus === "loading"} onClick={() => { setEditing(null); setDialogOpen(true); }} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-white hover:bg-purple-deep disabled:opacity-60"><Plus aria-hidden="true" size={16} />Add entry</button></Card>
      </section>

      <section aria-labelledby="pondo-history-heading" className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel">
        <div className="px-5 py-5 sm:px-6"><h2 id="pondo-history-heading" className="font-display text-2xl font-medium">Transaction history</h2><p className="mt-1 text-sm text-muted">Each entry shows the running fund balance after it was recorded.</p></div>
        {message && <p role="alert" className="mx-5 mb-3 rounded-control bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:mx-6">{message}</p>}
        {history.length ? <ul>{history.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 sm:flex-nowrap sm:px-6">
          <span className={`grid size-10 shrink-0 place-items-center rounded-full ${item.type === "in" ? "bg-[#edf5ed] text-[#466d4f]" : "bg-[#f8eeee] text-[#865455]"}`}>{item.type === "in" ? <ArrowDownLeft aria-hidden="true" size={17} /> : <ArrowUpRight aria-hidden="true" size={17} />}</span>
          <div className="min-w-0 flex-1"><p className="font-bold">{formatShiftDate(item.date)} · {item.type === "in" ? "Money in" : "Money out"}</p><p className="break-words text-sm text-muted">{item.note || "No note"}</p></div>
          <div className="min-w-28 text-left sm:text-right"><p className={`font-bold tabular-nums ${item.type === "in" ? "text-[#466d4f]" : "text-[#865455]"}`}>{item.type === "in" ? "+" : "−"}{formatMoney(item.amount)}</p><p className="text-xs text-muted">Balance {formatMoney(item.runningBalance)}</p></div>
          <div className="flex gap-1"><button type="button" onClick={() => { setEditing(item); setDialogOpen(true); }} aria-label={`Edit entry from ${formatShiftDate(item.date)}`} className="grid size-10 place-items-center rounded-full border border-line text-purple-deep hover:bg-tint"><Pencil aria-hidden="true" size={15} /></button><button type="button" onClick={() => confirmDelete(item)} aria-label={`Delete entry from ${formatShiftDate(item.date)}`} className="grid size-10 place-items-center rounded-full border border-line text-red-700 hover:bg-red-50"><Trash2 aria-hidden="true" size={15} /></button></div>
        </li>)}</ul> : <div className="border-t border-line p-3 sm:p-4"><EmptyStatePanel icon={Wallet} title="Your Pondo history starts here." description="Record money in and money out to build a clear running balance for your general fund." className="shadow-none" /></div>}
      </section>
      {dialogOpen && <MoneyTransactionDialog key={editing?.id ?? "new-pondo-entry"} transaction={editing} labels={entryLabels} title="Pondo entry" storageStatus={storageStatus} onClose={() => setDialogOpen(false)} onSave={saveEntry} />}
    </div>
  );
}
