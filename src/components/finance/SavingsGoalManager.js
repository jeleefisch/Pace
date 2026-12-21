"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Pencil, PiggyBank, Plus, Smartphone, Trash2 } from "lucide-react";
import { useSavingsGoals } from "@/lib/hooks/useSavingsGoals";
import { formatMoney, formatShiftDate } from "@/lib/dashboard-data";
import { calculateSavingsTotals, roundMoney } from "@/lib/pace-calculations.mjs";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import ProgressBar from "@/components/ui/ProgressBar";
import MoneyTransactionDialog from "@/components/finance/MoneyTransactionDialog";
import SavingsGoalDialog from "@/components/finance/SavingsGoalDialog";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import OrbitArt from "@/components/ui/OrbitArt";

const transactionLabels = [{ value: "contribution", label: "Contribution" }, { value: "withdrawal", label: "Withdrawal" }];
const transactionDelta = (item) => item.type === "contribution" ? item.amount : -item.amount;
const getGoalBalance = (goal) => roundMoney(goal.transactions.reduce((total, item) => total + transactionDelta(item), 0));

function GoalCard({ goal, onEdit, onDelete, onAddTransaction, onEditTransaction, onDeleteTransaction }) {
  const balance = getGoalBalance(goal);
  const rawPercent = goal.target > 0 ? (balance / goal.target) * 100 : 0;
  const percent = Math.min(100, Math.max(0, Number.isFinite(rawPercent) ? rawPercent : 0));
  const fill = goal.kind === "iphone" ? "bg-linear-to-r from-[#5272a7] to-[#839dc6]" : "bg-linear-to-r from-[#765ca7] to-[#a18ac9]";
  const track = goal.kind === "iphone" ? "bg-[#dce6f5]" : "bg-[#e6dbf0]";
  const tone = goal.kind === "iphone" ? "bg-[#edf2fa] text-blue-ink" : "bg-[#f4eef9] text-purple-deep";
  const history = useMemo(() => {
    const ordered = [...goal.transactions]
      .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0))
    const result = ordered.reduce((state, transaction) => {
      const runningBalance = roundMoney(state.balance + transactionDelta(transaction));
      return { balance: runningBalance, entries: [...state.entries, { ...transaction, runningBalance }] };
    }, { balance: 0, entries: [] });
    return result.entries.reverse();
  }, [goal.transactions]);

  return <Card className={`overflow-hidden ${tone}`}>
    <div className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface/70">{goal.kind === "iphone" ? <Smartphone aria-hidden="true" size={18} /> : <PiggyBank aria-hidden="true" size={18} />}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="break-words font-display text-2xl font-medium">{goal.name}</h2>{goal.kind === "iphone" && <Badge tone="blue">iPhone</Badge>}</div><p className="mt-1 text-sm text-muted">{formatMoney(balance)} saved of {formatMoney(goal.target)}</p></div></div>
        <div className="flex gap-1"><button type="button" onClick={() => onEdit(goal)} aria-label={`Edit ${goal.name} goal`} className="grid size-10 place-items-center rounded-full border border-current/15 bg-surface/70 hover:bg-surface"><Pencil aria-hidden="true" size={15} /></button><button type="button" onClick={() => onDelete(goal)} aria-label={`Delete ${goal.name} goal`} className="grid size-10 place-items-center rounded-full border border-current/15 bg-surface/70 text-red-700 hover:bg-red-50"><Trash2 aria-hidden="true" size={15} /></button></div>
      </div>
      <ProgressBar value={percent} label={`${goal.name}: ${formatMoney(balance)} of ${formatMoney(goal.target)} saved`} className="mt-4 h-2.5" fillClassName={fill} trackClassName={track} />
      <div className="mt-2 flex justify-between text-xs font-bold text-muted"><span>{Math.floor(percent)}% saved</span><span>{formatMoney(Math.max(0, goal.target - balance))} to go</span></div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={() => onAddTransaction(goal, "contribution")} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-white hover:bg-purple-deep"><ArrowDownLeft aria-hidden="true" size={15} />Add contribution</button>
        <button type="button" onClick={() => onAddTransaction(goal, "withdrawal")} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-current/20 bg-surface/80 px-4 text-sm font-bold hover:bg-surface"><ArrowUpRight aria-hidden="true" size={15} />Withdraw</button>
      </div>
    </div>
    <div className="border-t border-current/10 bg-surface/55">
      <div className="flex items-center justify-between px-5 py-3 sm:px-6"><h3 className="text-sm font-extrabold">Activity</h3><span className="text-xs text-muted">{history.length} entries</span></div>
      {history.length ? <ul>{history.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-2 border-t border-current/10 px-5 py-3 text-sm sm:flex-nowrap sm:px-6">
        <span className={`grid size-8 shrink-0 place-items-center rounded-full ${item.type === "contribution" ? "bg-[#edf5ed] text-[#466d4f]" : "bg-[#f8eeee] text-[#865455]"}`}>{item.type === "contribution" ? <ArrowDownLeft aria-hidden="true" size={15} /> : <ArrowUpRight aria-hidden="true" size={15} />}</span>
        <div className="min-w-0 flex-1"><p className="font-bold">{item.type === "contribution" ? "Contribution" : "Withdrawal"} · {formatShiftDate(item.date)}</p><p className="truncate text-xs text-muted">{item.note || "No note"}</p></div>
        <div className="min-w-24 text-left sm:text-right"><p className={`font-bold tabular-nums ${item.type === "contribution" ? "text-[#466d4f]" : "text-[#865455]"}`}>{item.type === "contribution" ? "+" : "−"}{formatMoney(item.amount)}</p><p className="text-xs text-muted">Balance {formatMoney(item.runningBalance)}</p></div>
        <div className="flex gap-1"><button type="button" onClick={() => onEditTransaction(goal, item)} aria-label={`Edit ${item.type} on ${formatShiftDate(item.date)}`} className="grid size-9 place-items-center rounded-full border border-line hover:bg-tint"><Pencil aria-hidden="true" size={14} /></button><button type="button" onClick={() => onDeleteTransaction(goal, item)} aria-label={`Delete ${item.type} on ${formatShiftDate(item.date)}`} className="grid size-9 place-items-center rounded-full border border-line text-red-700 hover:bg-red-50"><Trash2 aria-hidden="true" size={14} /></button></div>
      </li>)}</ul> : <p className="border-t border-current/10 px-5 py-4 text-sm text-muted sm:px-6">No contributions or withdrawals yet.</p>}
    </div>
  </Card>;
}

export default function SavingsGoalManager({ iphoneOnly = false }) {
  const { savingsGoals, saveSavingsGoal, deleteSavingsGoal, storageStatus, playSound, celebrate } = useSavingsGoals();
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [transactionDetails, setTransactionDetails] = useState(null);
  const [message, setMessage] = useState("");
  const shownGoals = iphoneOnly ? savingsGoals.filter((goal) => goal.kind === "iphone") : savingsGoals;
  const selectedGoal = transactionDetails && savingsGoals.find((goal) => goal.id === transactionDetails.goalId);
  const totals = calculateSavingsTotals(shownGoals);
  const goalTotal = totals.saved;
  const targetTotal = totals.target;

  async function saveGoal(goal) {
    const previous = savingsGoals.find((item) => item.id === goal.id);
    const crossedTarget = previous && getGoalBalance(previous) < previous.target && getGoalBalance(goal) >= goal.target;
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
    const wasBelowTarget = getGoalBalance(selectedGoal) < selectedGoal.target;
    const accepted = await saveSavingsGoal(nextGoal);
    if (accepted) {
      playSound("transaction");
      if (wasBelowTarget && getGoalBalance(nextGoal) >= nextGoal.target) { playSound("goal"); celebrate("goal"); }
      setTransactionDetails(null);
    }
    return accepted;
  }

  async function confirmDeleteGoal(goal) {
    if (!window.confirm(`Delete the “${goal.name}” savings goal and its activity?`)) return;
    await deleteSavingsGoal(goal.id);
    setMessage("");
  }

  async function confirmDeleteTransaction(goal, transaction) {
    if (!window.confirm(`Delete this ${transaction.type} from ${formatShiftDate(transaction.date)}?`)) return;
    const updated = { ...goal, transactions: goal.transactions.filter((item) => item.id !== transaction.id) };
    if (!await saveSavingsGoal(updated)) setMessage("That entry cannot be deleted because it would make this goal balance negative.");
    else setMessage("");
  }

  const goalKind = iphoneOnly ? "iphone" : "standard";

  return <div className="pace-stagger space-y-5 sm:space-y-6">
    {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new goals or entries cannot be saved until the data is readable by this version.</p>}
    {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
    <section className="grid gap-4 min-[660px]:grid-cols-2">
      <Card className="relative isolate overflow-hidden bg-linear-to-br from-[#392d54] to-[#596187] p-5 text-white sm:p-6"><OrbitArt className="absolute -right-9 -bottom-12 -z-10 w-[min(75%,20rem)] text-[#c7b9ec]/35" /><p className="text-sm font-bold text-white/80">{iphoneOnly ? "iPhone savings" : "Total savings"}</p><p className="mt-2 font-display text-4xl font-medium tracking-tight tabular-nums">{formatMoney(goalTotal)}</p><p className="mt-1 text-sm text-white/75">Across {shownGoals.length} {shownGoals.length === 1 ? "goal" : "goals"}</p></Card>
      <Card className="flex flex-col justify-between gap-4 p-5 sm:p-6"><div><p className="text-sm font-bold text-muted">Combined targets</p><p className="mt-2 font-display text-3xl font-medium tabular-nums">{formatMoney(targetTotal)}</p><p className="mt-1 text-sm text-muted">{iphoneOnly ? "iPhone model target price" : "The iPhone goal is included once in this total."}</p></div>{!iphoneOnly && <button type="button" disabled={storageStatus === "loading"} onClick={() => { setEditingGoal(null); setGoalDialogOpen(true); }} className="inline-flex min-h-11 self-start items-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep disabled:opacity-60"><Plus aria-hidden="true" size={16} />Add goal</button>}</Card>
    </section>

    {message && <p role="alert" className="rounded-control bg-amber-50 px-4 py-3 text-sm text-amber-950">{message}</p>}
    {shownGoals.length ? <div className="grid items-start gap-4 xl:grid-cols-2">{shownGoals.map((goal) => <GoalCard key={goal.id} goal={goal} onEdit={(item) => { setEditingGoal(item); setGoalDialogOpen(true); }} onDelete={confirmDeleteGoal} onAddTransaction={(item, type) => setTransactionDetails({ goalId: item.id, type, transaction: null })} onEditTransaction={(item, transaction) => setTransactionDetails({ goalId: item.id, type: transaction.type, transaction })} onDeleteTransaction={confirmDeleteTransaction} />)}</div> : <EmptyStatePanel icon={iphoneOnly ? Smartphone : PiggyBank} title={iphoneOnly ? "Your iPhone goal starts here." : "Give your savings a first goal."} description={iphoneOnly ? "Set a model name and target price, then track contributions toward it." : "Create a goal to track contributions, withdrawals, and progress. Your iPhone goal will count here once."} action={iphoneOnly ? <button type="button" disabled={storageStatus === "loading"} onClick={() => { setEditingGoal(null); setGoalDialogOpen(true); }} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-white shadow-sm transition-[background-color,box-shadow,scale] duration-200 ease-pace hover:bg-purple-deep hover:shadow-md active:scale-[.97] disabled:opacity-60"><Plus aria-hidden="true" size={16} />Set up iPhone goal</button> : undefined} />}

    {goalDialogOpen && <SavingsGoalDialog key={editingGoal?.id ?? `new-${goalKind}`} goal={editingGoal} kind={editingGoal?.kind ?? goalKind} storageStatus={storageStatus} onClose={() => setGoalDialogOpen(false)} onSave={saveGoal} />}
    {transactionDetails && selectedGoal && <MoneyTransactionDialog key={transactionDetails.transaction?.id ?? `new-${transactionDetails.goalId}`} transaction={transactionDetails.transaction} initialType={transactionDetails.type} labels={transactionLabels} title={transactionDetails.type === "contribution" ? "Contribution" : "Withdrawal"} storageStatus={storageStatus} onClose={() => setTransactionDetails(null)} onSave={saveTransaction} />}
  </div>;
}
