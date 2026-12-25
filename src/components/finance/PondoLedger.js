"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { usePondo } from "@/lib/hooks/usePondo";
import { formatMoney, formatShiftDate } from "@/lib/dashboard-data";
import { calculatePondoTotals, getPondoHistory } from "@/lib/savings-ledger.mjs";
import Card from "@/components/ui/Card";
import MoneyTransactionDialog from "@/components/finance/MoneyTransactionDialog";
import OrbitArt from "@/components/ui/OrbitArt";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";
import { createPondoCsv, getCsvFilename } from "@/lib/csv-export.mjs";
import { downloadText } from "@/lib/download-text.js";

const entryLabels = [{ value: "in", label: "Money in" }, { value: "out", label: "Money out" }];

export default function PondoLedger() {
  const confirm = useConfirmDialog();
  const { pondoTransactions, pondoBalance, upsertPondoTransaction, deletePondoTransaction, restorePondoTransaction, storageStatus, playSound } = usePondo();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [deletedEntries, setDeletedEntries] = useState([]);
  const [undoingId, setUndoingId] = useState(null);
  const nextUndoToken = useRef(0);
  const undoInProgress = useRef(false);

  const totals = useMemo(() => calculatePondoTotals(pondoTransactions), [pondoTransactions]);
  const history = useMemo(() => getPondoHistory(pondoTransactions), [pondoTransactions]);

  useEffect(() => {
    const timers = deletedEntries.map((item) => window.setTimeout(() => {
      setDeletedEntries((current) => current.filter((entry) => entry.token !== item.token));
    }, Math.max(0, item.expiresAt - Date.now())));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [deletedEntries]);

  async function exportCsv() {
    setExportBusy(true);
    const filename = getCsvFilename("pondo", { records: pondoTransactions });
    const saved = await downloadText(filename, createPondoCsv(pondoTransactions), {
      mimeType: "text/csv;charset=utf-8",
      shareTitle: "Pace Pondo CSV",
      shareText: filename,
      shareDialogTitle: "Save or share Pondo CSV",
    });
    setExportBusy(false);
    setExportMessage(saved ? `${filename} is ready to save or share.` : "CSV export failed. Your Pondo records were not changed.");
  }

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
    const original = pondoTransactions.find((item) => item.id === entry.id);
    if (!original) return;
    if (!await confirm({
      title: "Delete Pondo entry?",
      message: `Delete this ${entry.type === "in" ? "money-in" : "money-out"} entry from ${formatShiftDate(entry.date)}?`,
      confirmLabel: "Delete entry",
    })) return;
    if (!await deletePondoTransaction(entry.id)) {
      setMessage("This entry could not be deleted or safety-snapshotted. It may also be blocked if deletion would make the Pondo balance negative in its history.");
      return;
    }
    setMessage("");
    setDeletedEntries((current) => [...current, {
      token: ++nextUndoToken.current,
      item: original,
      expiresAt: Date.now() + 8000,
      error: "",
      restored: false,
    }]);
  }

  async function undoDelete(deleted) {
    if (undoInProgress.current || deleted.restored) return;
    undoInProgress.current = true;
    setUndoingId(deleted.token);
    const restored = await restorePondoTransaction(deleted.item);
    undoInProgress.current = false;
    setUndoingId(null);
    setDeletedEntries((current) => restored
      ? current.map((entry) => entry.token === deleted.token ? { ...entry, restored: true, error: "" } : entry)
      : current.map((entry) => entry.token === deleted.token ? { ...entry, error: "Could not restore safely. The original record remains in this Undo notice." } : entry));
  }

  return (
    <div className="pace-stagger space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new entries cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="relative isolate overflow-hidden bg-pace-velvet p-5 text-white sm:col-span-3 sm:p-6">
          <OrbitArt className="absolute -right-12 -bottom-16 -z-10 w-[min(80%,19rem)] text-[#e0d5f6]/40 motion-safe:animate-pace-orbit" />
          <p className="flex items-center gap-2 text-sm font-bold text-white/85"><Wallet aria-hidden="true" size={17} />General fund balance</p>
          <p className="mt-2 break-words font-display text-[clamp(2.5rem,5vw,3.5rem)] leading-none font-medium tracking-tight tabular-nums">{formatMoney(pondoBalance)}</p>
          <p className="mt-2 text-sm leading-6 text-white/80">Money in minus money out</p>
        </Card>
        <Card className="flex min-w-0 items-center gap-3 p-5"><span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-blue-tint text-blue-ink"><ArrowDownLeft size={19} /></span><div className="min-w-0"><p className="text-sm font-bold text-muted">Total money in</p><p className="mt-1 break-words font-display text-2xl font-medium tabular-nums text-blue-ink">{formatMoney(totals.moneyIn)}</p></div></Card>
        <Card className="flex min-w-0 items-center gap-3 p-5"><span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-tint text-purple"><ArrowUpRight size={19} /></span><div className="min-w-0"><p className="text-sm font-bold text-muted">Total money out</p><p className="mt-1 break-words font-display text-2xl font-medium tabular-nums text-purple-deep">{formatMoney(totals.moneyOut)}</p></div></Card>
        <Card className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-5"><div className="min-w-0"><p className="text-sm font-bold text-muted">Pondo history</p><p className="mt-1 break-words font-display text-2xl font-medium tabular-nums">{pondoTransactions.length} entries</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={exportBusy || storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} onClick={exportCsv} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep hover:bg-tint disabled:cursor-wait disabled:opacity-60"><Download aria-hidden="true" size={16} />{exportBusy ? "Exporting…" : "Export CSV"}</button><button type="button" disabled={storageStatus === "loading"} onClick={() => { setEditing(null); setDialogOpen(true); }} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-accent bg-(image:--pace-action) px-4 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98] disabled:cursor-wait disabled:opacity-60"><Plus aria-hidden="true" size={16} />Add entry</button></div></Card>
      </section>
      <p role="note" className="text-xs leading-5 text-muted">Pondo descriptions use saved notes. Categories are not currently stored in Pace and are not included.</p>
      {exportMessage && <p role="status" aria-live="polite" className="rounded-control border border-line bg-tint/55 px-4 py-3 text-sm text-purple-deep">{exportMessage}</p>}
      {deletedEntries.length > 0 && <div aria-live="polite" className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2">{deletedEntries.map((deleted) => <div key={deleted.token} role={deleted.error ? "alert" : "status"} className="flex items-center gap-4 rounded-control border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink shadow-panel"><span>{deleted.error || (deleted.restored ? "Pondo entry restored" : "Pondo entry deleted")}</span>{!deleted.restored && <button type="button" disabled={undoingId === deleted.token} onClick={() => undoDelete(deleted)} className="min-h-9 rounded-full border border-line px-4 font-bold text-purple-deep hover:bg-tint disabled:opacity-60">{undoingId === deleted.token ? "Restoring…" : "Undo"}</button>}</div>)}</div>}

      <section aria-labelledby="pondo-history-heading" className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel">
        <div className="border-b border-line px-5 py-5 sm:px-6"><h2 id="pondo-history-heading" className="font-display text-2xl font-medium tracking-tight">Transaction history</h2><p className="mt-1 text-sm leading-6 text-muted">Each entry shows the running fund balance after it was recorded.</p></div>
        {message && <p role="alert" className="mx-5 mb-3 rounded-control bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:mx-6">{message}</p>}
        {history.length ? <ul>{history.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3 border-b border-line/80 px-5 py-4 transition-colors last:border-b-0 hover:bg-paper/70 sm:flex-nowrap sm:px-6">
          <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-2xl border border-line/70 bg-surface shadow-sm ${item.type === "in" ? "text-blue-ink" : "text-purple"}`}>{item.type === "in" ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span>
          <div className="min-w-0 flex-1"><p className="font-bold">{formatShiftDate(item.date)} <span className="font-medium text-muted">· {item.type === "in" ? "Money in" : "Money out"}</span></p><p className="break-words text-sm leading-5 text-muted">{item.note || "No note"}</p></div>
          <div className="min-w-28 text-left sm:text-right"><p className={`font-bold tabular-nums ${item.type === "in" ? "text-blue-ink" : "text-purple-deep"}`}>{item.type === "in" ? "+" : "−"}{formatMoney(item.amount)}</p><p className="mt-0.5 text-xs text-muted">Balance <span className="font-semibold tabular-nums text-ink">{formatMoney(item.runningBalance)}</span></p></div>
          <div className="flex gap-1"><button type="button" onClick={() => { setEditing(item); setDialogOpen(true); }} aria-label={`Edit entry from ${formatShiftDate(item.date)}`} className="grid size-10 place-items-center rounded-full border border-line bg-surface text-purple-deep transition-colors hover:bg-tint"><Pencil aria-hidden="true" size={15} /></button><button type="button" onClick={() => confirmDelete(item)} aria-label={`Delete entry from ${formatShiftDate(item.date)}`} className="grid size-10 place-items-center rounded-full border border-line bg-surface text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"><Trash2 aria-hidden="true" size={15} /></button></div>
        </li>)}</ul> : <div className="border-t border-line p-4 sm:p-5"><div className="grid overflow-hidden rounded-panel border border-line bg-paper sm:grid-cols-[1.4fr_1fr]">
          <div className="p-6 sm:p-8"><span className="inline-flex items-center gap-2 rounded-full bg-selection px-3 py-1.5 text-xs font-bold text-purple-deep"><span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />Nothing here yet</span><h3 className="mt-4 font-display text-2xl font-medium leading-tight tracking-tight">Your Pondo history starts here.</h3><p className="mt-2 max-w-md text-sm leading-6 text-muted">Record money in and money out to build a clear running balance for your general fund.</p></div>
          <div aria-hidden="true" className="relative isolate grid min-h-36 place-items-center overflow-hidden border-t border-line bg-(image:--pace-mist) sm:border-t-0 sm:border-l"><OrbitArt className="absolute -top-6 -z-10 w-64 text-purple/40 motion-safe:animate-pace-orbit" /><span className="grid size-16 place-items-center rounded-[22px] border border-white bg-surface/85 text-purple shadow-panel"><Wallet size={27} strokeWidth={1.7} /></span></div>
        </div></div>}
      </section>
      {dialogOpen && <MoneyTransactionDialog key={editing?.id ?? "new-pondo-entry"} transaction={editing} labels={entryLabels} title="Pondo entry" appearance="pondo" storageStatus={storageStatus} onClose={() => setDialogOpen(false)} onSave={saveEntry} />}
    </div>
  );
}
