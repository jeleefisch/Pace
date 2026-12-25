"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Pencil, PiggyBank, Plus, Smartphone, Trash2 } from "lucide-react";
import { useSavingsGoals } from "@/lib/hooks/useSavingsGoals";
import { formatMoney, formatShiftDate } from "@/lib/dashboard-data";
import { calculateSavingsTotals } from "@/lib/pace-calculations.mjs";
import { getSavingsGoalBalance, getSavingsGoalHistory } from "@/lib/savings-ledger.mjs";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import ProgressBar from "@/components/ui/ProgressBar";
import MoneyTransactionDialog from "@/components/finance/MoneyTransactionDialog";
import SavingsGoalDialog from "@/components/finance/SavingsGoalDialog";
import SavingsTransferDialog from "@/components/finance/SavingsTransferDialog";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import OrbitArt from "@/components/ui/OrbitArt";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";

const transactionLabels = [{ value: "contribution", label: "Contribution" }, { value: "withdrawal", label: "Withdrawal" }];

function GoalCard({ goal, goalNames, archived, canTransfer, onEdit, onArchive, onRestore, onAddTransaction, onEditTransaction, onDeleteTransaction, onTransfer, onUndoTransfer }) {
  const balance = getSavingsGoalBalance(goal);
  const rawPercent = goal.target > 0 ? (balance / goal.target) * 100 : 0;
  const percent = Math.max(0, Number.isFinite(rawPercent) ? Math.floor(rawPercent) : 0);
  const barPercent = Math.min(100, percent);
  const fill = goal.kind === "iphone" ? "bg-linear-to-r from-[#5272a7] to-[#839dc6]" : "bg-linear-to-r from-[#765ca7] to-[#a18ac9]";
  const track = goal.kind === "iphone" ? "bg-blue-tint" : "bg-tint";
  const history = useMemo(() => getSavingsGoalHistory(goal), [goal]);

  return <Card className="overflow-hidden">
    <div className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3"><span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${goal.kind === "iphone" ? "bg-blue-tint text-blue-ink" : "bg-tint text-purple"}`}>{goal.kind === "iphone" ? <Smartphone aria-hidden="true" size={18} /> : <PiggyBank aria-hidden="true" size={18} />}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className={`break-words font-display text-2xl font-medium tracking-tight ${goal.kind === "iphone" ? "text-blue-ink" : "text-purple-deep"}`}>{goal.name}</h2>{goal.kind === "iphone" && <Badge tone="blue">iPhone</Badge>}</div><p className="mt-1 break-words text-sm text-muted">{formatMoney(balance)} saved of {formatMoney(goal.target)}</p></div></div>
        <div className="flex flex-wrap gap-1">{archived ? <><Badge>Archived history</Badge><button type="button" onClick={() => onRestore(goal)} className="min-h-10 rounded-full border border-line bg-paper px-3 text-xs font-bold transition-colors hover:bg-tint">Restore goal</button></> : <><button type="button" onClick={() => onEdit(goal)} aria-label={`Edit ${goal.name} goal`} className="grid size-10 place-items-center rounded-full border border-line bg-paper text-purple-deep transition-colors hover:bg-tint"><Pencil aria-hidden="true" size={15} /></button><button type="button" onClick={() => onArchive(goal)} aria-label={`Archive ${goal.name} goal`} className="grid size-10 place-items-center rounded-full border border-line bg-paper text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"><Trash2 aria-hidden="true" size={15} /></button></>}</div>
      </div>
      <ProgressBar value={barPercent} label={`${goal.name}: ${formatMoney(balance)} of ${formatMoney(goal.target)} saved`} className="mt-4 h-2.5" fillClassName={fill} trackClassName={track} />
      <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs font-bold text-muted"><span>{percent}% saved</span><span>{balance > goal.target ? `${formatMoney(balance - goal.target)} above target` : `${formatMoney(goal.target - balance)} to go`}</span></div>
      {!archived && <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={() => onAddTransaction(goal, "contribution")} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-accent bg-(image:--pace-action) px-4 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98]"><ArrowDownLeft aria-hidden="true" size={15} />Add contribution</button>
        <button type="button" onClick={() => onAddTransaction(goal, "withdrawal")} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-paper px-4 text-sm font-bold text-purple-deep transition-colors hover:bg-tint"><ArrowUpRight aria-hidden="true" size={15} />Withdraw</button>
        {canTransfer && <button type="button" onClick={() => onTransfer(goal)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-paper px-4 text-sm font-bold text-purple-deep transition-colors hover:bg-tint"><ArrowLeftRight aria-hidden="true" size={15} />Transfer to goal</button>}
      </div>}
    </div>
    <div className="border-t border-line bg-paper/60">
      <div className="flex items-center justify-between border-b border-line/80 px-5 py-3 sm:px-6"><h3 className="text-sm font-extrabold">Activity</h3><span className="text-xs text-muted">{history.length} entries</span></div>
      {history.length ? <ul>{history.map((item) => {
        const isOpening = item.type === "opening";
        const isTransfer = item.type === "transfer-in" || item.type === "transfer-out";
        const isFinancingPayment = item.type === "financing-payment";
        const incoming = item.type === "contribution" || item.type === "transfer-in" || isOpening;
        const relatedGoal = goalNames.get(item.linkedGoalId);
        const label = isOpening
          ? "Opening balance"
          : item.type === "contribution"
            ? "Contribution"
            : item.type === "withdrawal"
              ? "Withdrawal"
              : item.type === "transfer-in"
                ? `Transfer in · ${relatedGoal ?? "another goal"}`
                  : item.type === "transfer-out"
                    ? `Transfer out · ${relatedGoal ?? "another goal"}`
                    : "iPhone plan payment";
        return <li key={item.id} className="flex flex-wrap items-center gap-2 border-b border-line/80 px-5 py-3 text-sm last:border-b-0 sm:flex-nowrap sm:px-6">
          <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-xl ${incoming ? "bg-blue-tint text-blue-ink" : "bg-tint text-purple"}`}>{isOpening ? <PiggyBank size={15} /> : isTransfer ? <ArrowLeftRight size={15} /> : incoming ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span>
          <div className="min-w-0 flex-1"><p className="font-bold">{label}{item.date ? ` · ${formatShiftDate(item.date)}` : ""}</p><p className="truncate text-xs text-muted">{isOpening ? "Existing balance; no past transaction date available." : isFinancingPayment && !item.note ? "Undo this payment from Installments." : item.note || "No note"}</p></div>
          <div className="min-w-24 text-left sm:text-right"><p className={`font-bold tabular-nums ${incoming ? "text-blue-ink" : "text-purple-deep"}`}>{isOpening ? "" : incoming ? "+" : "−"}{formatMoney(item.amount)}</p><p className="text-xs text-muted">Balance <span className="font-semibold tabular-nums text-ink">{formatMoney(item.runningBalance)}</span></p></div>
          {!archived && (isTransfer
            ? <button type="button" onClick={() => onUndoTransfer(item.transferId)} aria-label={`Undo transfer ${item.transferId}`} className="min-h-9 rounded-full border border-line bg-surface px-3 text-xs font-bold text-red-700 transition-colors hover:border-red-200 hover:bg-red-50">Undo transfer</button>
            : isFinancingPayment
              ? <span className="text-right text-xs font-bold text-muted">Linked payment</span>
              : !isOpening && <div className="flex gap-1"><button type="button" onClick={() => onEditTransaction(goal, item)} aria-label={`Edit ${item.type} on ${formatShiftDate(item.date)}`} className="grid size-9 place-items-center rounded-full border border-line bg-surface text-purple-deep transition-colors hover:bg-tint"><Pencil aria-hidden="true" size={14} /></button><button type="button" onClick={() => onDeleteTransaction(goal, item)} aria-label={`Delete ${item.type} on ${formatShiftDate(item.date)}`} className="grid size-9 place-items-center rounded-full border border-line bg-surface text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"><Trash2 aria-hidden="true" size={14} /></button></div>)}
        </li>;
      })}</ul> : <p className="border-t border-current/10 px-5 py-4 text-sm text-muted sm:px-6">No activity yet.</p>}
    </div>
  </Card>;
}

export default function SavingsGoalManager({ iphoneOnly = false }) {
  const confirm = useConfirmDialog();
  const {
    savingsGoals,
    saveSavingsGoal,
    deleteSavingsGoal,
    restoreSavingsGoal,
    transferSavings,
    undoSavingsTransfer,
    storageStatus,
    playSound,
    celebrate,
  } = useSavingsGoals();
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [transactionDetails, setTransactionDetails] = useState(null);
  const [transferSourceId, setTransferSourceId] = useState(null);
  const [message, setMessage] = useState("");
  const [deletedGoals, setDeletedGoals] = useState([]);
  const [undoingGoalToken, setUndoingGoalToken] = useState(null);
  const nextUndoToken = useRef(0);
  const undoInProgress = useRef(false);
  const scopedGoals = iphoneOnly ? savingsGoals.filter((goal) => goal.kind === "iphone") : savingsGoals;
  const activeGoals = scopedGoals.filter((goal) => !goal.archived);
  const archivedGoals = scopedGoals.filter((goal) => goal.archived);
  const selectedGoal = transactionDetails && activeGoals.find((goal) => goal.id === transactionDetails.goalId);
  const transferSourceGoal = activeGoals.find((goal) => goal.id === transferSourceId);
  const goalNames = new Map(savingsGoals.map((goal) => [goal.id, goal.name]));
  const totals = calculateSavingsTotals(activeGoals);
  const goalTotal = totals.saved;
  const targetTotal = totals.target;

  useEffect(() => {
    const timers = deletedGoals.map((item) => window.setTimeout(() => {
      setDeletedGoals((current) => current.filter((entry) => entry.token !== item.token));
    }, Math.max(0, item.expiresAt - Date.now())));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [deletedGoals]);

  async function saveGoal(goal) {
    const previous = savingsGoals.find((item) => item.id === goal.id);
    const goalWithBalance = { ...goal, openingBalance: previous?.openingBalance ?? 0 };
    const crossedTarget = previous && getSavingsGoalBalance(previous) < previous.target &&
      getSavingsGoalBalance(goalWithBalance) >= goal.target;
    const accepted = await saveSavingsGoal(goal);
    if (accepted) {
      if (crossedTarget) { playSound("goal"); celebrate("goal"); }
      setGoalDialogOpen(false);
    }
    return accepted;
  }

  async function saveTransaction(transaction) {
    if (!selectedGoal) return false;
    const nextGoal = {
      ...selectedGoal,
      transactions: selectedGoal.transactions.some((item) => item.id === transaction.id)
        ? selectedGoal.transactions.map((item) => item.id === transaction.id ? transaction : item)
        : [transaction, ...selectedGoal.transactions],
    };
    const wasBelowTarget = getSavingsGoalBalance(selectedGoal) < selectedGoal.target;
    const accepted = await saveSavingsGoal(nextGoal);
    if (accepted) {
      playSound("transaction");
      if (wasBelowTarget && getSavingsGoalBalance(nextGoal) >= nextGoal.target) { playSound("goal"); celebrate("goal"); }
      setTransactionDetails(null);
    }
    return accepted;
  }

  async function confirmDeleteGoal(goal) {
    if (getSavingsGoalBalance(goal) !== 0) {
      setMessage(`Withdraw or transfer the remaining ${formatMoney(getSavingsGoalBalance(goal))} from ${goal.name} before archiving it.`);
      return;
    }
    if (!await confirm({
      title: "Archive savings goal?",
      message: `Archive “${goal.name}”? Its transaction history will be kept.`,
      confirmLabel: "Archive goal",
    })) return;
    if (!await deleteSavingsGoal(goal.id)) {
      setMessage("This goal could not be archived or safety-snapshotted. Its history and balance have been left unchanged.");
      return;
    }
    setMessage("");
    setDeletedGoals((current) => [...current, {
      token: ++nextUndoToken.current,
      id: goal.id,
      name: goal.name,
      expiresAt: Date.now() + 8000,
      error: "",
      restored: false,
    }]);
  }

  async function undoGoalDelete(deleted) {
    if (undoInProgress.current || deleted.restored) return;
    undoInProgress.current = true;
    setUndoingGoalToken(deleted.token);
    const restored = await restoreSavingsGoal(deleted.id);
    undoInProgress.current = false;
    setUndoingGoalToken(null);
    setDeletedGoals((current) => restored
      ? current.map((item) => item.token === deleted.token ? { ...item, restored: true, error: "" } : item)
      : current.map((item) => item.token === deleted.token ? { ...item, error: "Could not restore safely. The original goal remains in this Undo notice." } : item));
  }

  async function restoreGoal(goal) {
    if (!await restoreSavingsGoal(goal.id)) {
      setMessage(`${goal.name} could not be restored. Its saved data remains unchanged.`);
      return;
    }
    setMessage(`${goal.name} restored with its history and balance.`);
  }

  async function confirmDeleteTransaction(goal, transaction) {
    if (!await confirm({
      title: "Delete savings transaction?",
      message: `Delete this ${transaction.type} from ${formatShiftDate(transaction.date)}?`,
      confirmLabel: "Delete transaction",
    })) return;
    const updated = { ...goal, transactions: goal.transactions.filter((item) => item.id !== transaction.id) };
    if (!await saveSavingsGoal(updated)) setMessage("That entry cannot be deleted because it would make this goal balance negative at some point in its history.");
    else setMessage("");
  }

  async function saveTransfer(transfer) {
    const accepted = await transferSavings(transfer);
    if (accepted) {
      playSound("transaction");
      setTransferSourceId(null);
      setMessage("");
    }
    return accepted;
  }

  async function confirmUndoTransfer(transferId) {
    if (!await confirm({
      title: "Undo savings transfer?",
      message: "Both linked entries will be removed together.",
      confirmLabel: "Undo transfer",
    })) return;
    if (!await undoSavingsTransfer(transferId)) {
      setMessage("This transfer remains recorded. A safety snapshot may have failed, or undoing it would make a goal balance negative; replenish the receiving goal first.");
    } else {
      setMessage("Transfer undone. Both goal balances and histories were updated.");
    }
  }

  const goalKind = iphoneOnly ? "iphone" : "standard";

  return <div className="pace-stagger space-y-5 sm:space-y-6">
    {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new goals or entries cannot be saved until the data is readable by this version.</p>}
    {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
    <section className="grid items-stretch gap-4 min-[660px]:grid-cols-2">
      <Card className={`relative isolate overflow-hidden p-5 text-white sm:p-6 ${iphoneOnly ? "bg-pace-velvet-blue" : "bg-pace-velvet"}`}><OrbitArt className="absolute -right-12 -bottom-16 -z-10 w-[min(80%,19rem)] text-[#e0d5f6]/40 motion-safe:animate-pace-orbit" /><p className="text-sm font-bold text-white/85">{iphoneOnly ? "iPhone savings" : "Total savings"}</p><p className="mt-2 break-words font-display text-[clamp(2.5rem,5vw,3.5rem)] leading-none font-medium tracking-tight tabular-nums">{formatMoney(goalTotal)}</p><p className="mt-2 text-sm leading-6 text-white/80">Across {activeGoals.length} active {activeGoals.length === 1 ? "goal" : "goals"}</p></Card>
      <Card className="flex flex-col justify-between gap-4 bg-(image:--pace-pearl) p-5 sm:p-6"><div><p className="text-sm font-bold text-muted">Combined targets</p><p className="mt-2 break-words font-display text-4xl font-medium tracking-tight tabular-nums">{formatMoney(targetTotal)}</p><p className="mt-2 text-sm leading-6 text-muted">{iphoneOnly ? "iPhone model target price" : "The iPhone goal is included once in this total."}</p></div>{!iphoneOnly && <button type="button" disabled={storageStatus === "loading"} onClick={() => { setEditingGoal(null); setGoalDialogOpen(true); }} className="inline-flex min-h-11 self-start items-center gap-2 rounded-full bg-accent bg-(image:--pace-action) px-5 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98] disabled:cursor-wait disabled:opacity-60"><Plus aria-hidden="true" size={16} />Add goal</button>}</Card>
    </section>
    <p className="text-sm leading-6 text-muted">Savings stay separate from Pondo and payroll payments. Pace never moves money between them automatically.</p>

    {message && <p role="alert" className="rounded-control bg-amber-50 px-4 py-3 text-sm text-amber-950">{message}</p>}
    {deletedGoals.length > 0 && <div aria-live="polite" className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2">{deletedGoals.map((deleted) => <div key={deleted.token} role={deleted.error ? "alert" : "status"} className="flex items-center gap-4 rounded-control border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink shadow-panel"><span>{deleted.error || (deleted.restored ? `${deleted.name} restored` : `${deleted.name} archived`)}</span>{!deleted.restored && <button type="button" disabled={undoingGoalToken === deleted.token} onClick={() => undoGoalDelete(deleted)} className="min-h-9 rounded-full border border-line px-4 font-bold text-purple-deep hover:bg-tint disabled:opacity-60">{undoingGoalToken === deleted.token ? "Restoring…" : "Undo"}</button>}</div>)}</div>}
    {activeGoals.length ? <div className="grid items-start gap-4 xl:grid-cols-2">{activeGoals.map((goal) => <GoalCard key={goal.id} goal={goal} goalNames={goalNames} archived={false} canTransfer={activeGoals.length > 1} onEdit={(item) => { setEditingGoal(item); setGoalDialogOpen(true); }} onArchive={confirmDeleteGoal} onAddTransaction={(item, type) => setTransactionDetails({ goalId: item.id, type, transaction: null })} onEditTransaction={(item, transaction) => setTransactionDetails({ goalId: item.id, type: transaction.type, transaction })} onDeleteTransaction={confirmDeleteTransaction} onTransfer={(item) => setTransferSourceId(item.id)} onUndoTransfer={confirmUndoTransfer} />)}</div> : <EmptyStatePanel icon={iphoneOnly ? Smartphone : PiggyBank} title={iphoneOnly ? "Your iPhone goal starts here." : "Give your savings a first goal."} description={iphoneOnly ? (archivedGoals.length ? "Restore your archived iPhone goal below to continue its history." : "Set a model name and target price, then track contributions toward it.") : "Create a goal to track contributions, withdrawals, and progress. Your iPhone goal will count here once."} action={iphoneOnly && !archivedGoals.length ? <button type="button" disabled={storageStatus === "loading"} onClick={() => { setEditingGoal(null); setGoalDialogOpen(true); }} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-white shadow-sm transition-[background-color,box-shadow,scale] duration-200 ease-pace hover:bg-purple-deep hover:shadow-md active:scale-[.97] disabled:opacity-60"><Plus aria-hidden="true" size={16} />Set up iPhone goal</button> : undefined} />}
    {archivedGoals.length > 0 && <section aria-labelledby="archived-goals-heading" className="space-y-3"><h2 id="archived-goals-heading" className="font-display text-2xl font-medium">Archived goal history</h2><div className="grid items-start gap-4 xl:grid-cols-2">{archivedGoals.map((goal) => <GoalCard key={goal.id} goal={goal} goalNames={goalNames} archived onRestore={restoreGoal} onUndoTransfer={confirmUndoTransfer} />)}</div></section>}

    {goalDialogOpen && <SavingsGoalDialog key={editingGoal?.id ?? `new-${goalKind}`} goal={editingGoal} kind={editingGoal?.kind ?? goalKind} storageStatus={storageStatus} onClose={() => setGoalDialogOpen(false)} onSave={saveGoal} />}
    {transactionDetails && selectedGoal && <MoneyTransactionDialog key={transactionDetails.transaction?.id ?? `new-${transactionDetails.goalId}`} transaction={transactionDetails.transaction} initialType={transactionDetails.type} labels={transactionLabels} title={transactionDetails.type === "contribution" ? "Contribution" : "Withdrawal"} appearance="savings" storageStatus={storageStatus} onClose={() => setTransactionDetails(null)} onSave={saveTransaction} />}
    {transferSourceGoal && <SavingsTransferDialog sourceGoal={transferSourceGoal} goals={activeGoals.filter((goal) => goal.id !== transferSourceGoal.id)} storageStatus={storageStatus} onClose={() => setTransferSourceId(null)} onSave={saveTransfer} />}
  </div>;
}
