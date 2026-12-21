"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { readPaceData, replacePaceData, writePaceData } from "@/lib/pace-storage";
import { playPaceSound } from "@/lib/pace-effects";
import { roundMoney } from "@/lib/pace-calculations.mjs";
import { formatDateKey, parseLocalDate } from "@/lib/dashboard-data";

const PaceDataContext = createContext(null);
const signedPondoAmount = (item) => item.type === "in" ? item.amount : -item.amount;
const savingsGoalBalance = (goal) => roundMoney(goal.transactions.reduce(
  (balance, item) => balance + (item.type === "contribution" ? item.amount : -item.amount),
  0,
));

export function PaceDataProvider({ children }) {
  const [shifts, setShifts] = useState([]);
  const [nextPayday, setNextPayday] = useState("");
  const [pondoTransactions, setPondoTransactions] = useState([]);
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [thirteenthMonthPriorPay, setThirteenthMonthPriorPay] = useState(0);
  const [thirteenthMonthPriorPayYear, setThirteenthMonthPriorPayYear] = useState(null);
  const [storageStatus, setStorageStatus] = useState("loading");
  const [storageReason, setStorageReason] = useState("");
  const [preferences, setPreferences] = useState({ soundEffects: true, celebrations: true, animations: true });
  const [celebrationEvent, setCelebrationEvent] = useState(null);

  useEffect(() => {
    const saved = readPaceData();
    if (saved.status === "ready") {
      // Ignore only the generated Figma demo rows from an earlier app version.
      // Keep all user-created records intact during migration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShifts(saved.shifts.filter((shift) => !shift.id.startsWith("sample-")));
      setNextPayday(saved.nextPayday);
      setPondoTransactions(saved.pondoTransactions);
      setSavingsGoals(saved.savingsGoals);
      setThirteenthMonthPriorPay(saved.thirteenthMonthPriorPay);
      setThirteenthMonthPriorPayYear(saved.thirteenthMonthPriorPayYear);
      setPreferences(saved.preferences);
      setStorageStatus("ready");
      setStorageReason("");
      return;
    }
    if (saved.status === "missing") {
      setShifts([]);
      setNextPayday("");
      setPondoTransactions([]);
      setSavingsGoals([]);
      setThirteenthMonthPriorPay(0);
      setThirteenthMonthPriorPayYear(null);
      setStorageStatus("missing");
      setStorageReason("");
      return;
    }
    setStorageStatus(saved.status);
    setStorageReason(saved.reason ?? "");
  }, []);

  const value = useMemo(() => {
    function persist(nextShifts, nextDate, nextPondo = pondoTransactions, nextGoals = savingsGoals, nextPrior = thirteenthMonthPriorPay, nextPriorYear = thirteenthMonthPriorPayYear, nextPreferences = preferences) {
      if (storageStatus === "corrupt" || storageStatus === "unavailable" || storageStatus === "loading") return false;
      if (!writePaceData({ shifts: nextShifts, nextPayday: nextDate, pondoTransactions: nextPondo, savingsGoals: nextGoals, thirteenthMonthPriorPay: nextPrior, thirteenthMonthPriorPayYear: nextPriorYear, preferences: nextPreferences })) {
        setStorageStatus("unavailable");
        setStorageReason("write-blocked");
        return false;
      }
      setStorageStatus("ready");
      setStorageReason("");
      return true;
    }

    return {
      shifts,
      nextPayday,
      storageStatus,
      storageReason,
      preferences,
      playSound(kind) {
        playPaceSound(preferences.soundEffects, kind);
      },
      celebrate(kind) {
        if (!preferences.celebrations || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)) return;
        setCelebrationEvent({ id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, kind });
      },
      clearCelebration(id) {
        setCelebrationEvent((current) => current?.id === id ? null : current);
      },
      celebrationEvent,
      savePreferences(nextPreferences) {
        if (!nextPreferences || typeof nextPreferences.soundEffects !== "boolean" || typeof nextPreferences.celebrations !== "boolean" || typeof nextPreferences.animations !== "boolean") return false;
        if (!persist(shifts, nextPayday, pondoTransactions, savingsGoals, thirteenthMonthPriorPay, thirteenthMonthPriorPayYear, nextPreferences)) return false;
        setPreferences(nextPreferences);
        return true;
      },
      importPaceData(data) {
        if (!replacePaceData(data)) return false;
        setShifts(data.shifts);
        setNextPayday(data.nextPayday);
        setPondoTransactions(data.pondoTransactions);
        setSavingsGoals(data.savingsGoals);
        setThirteenthMonthPriorPay(data.thirteenthMonthPriorPay);
        setThirteenthMonthPriorPayYear(data.thirteenthMonthPriorPayYear);
        setPreferences(data.preferences);
        setStorageStatus("ready");
        setStorageReason("");
        return true;
      },
      addShift(shift) {
        const nextShifts = [shift, ...shifts];
        if (!persist(nextShifts, nextPayday)) return false;
        setShifts(nextShifts);
        return true;
      },
      updateShift(updatedShift) {
        const nextShifts = shifts.map((shift) => shift.id === updatedShift.id ? updatedShift : shift);
        if (!persist(nextShifts, nextPayday)) return false;
        setShifts(nextShifts);
        return true;
      },
      deleteShift(id) {
        const nextShifts = shifts.filter((shift) => shift.id !== id);
        if (!persist(nextShifts, nextPayday)) return false;
        setShifts(nextShifts);
        return true;
      },
      setShiftPaid(id, paid) {
        const nextShifts = shifts.map((shift) => shift.id === id ? { ...shift, paid } : shift);
        if (!persist(nextShifts, nextPayday)) return false;
        setShifts(nextShifts);
        return true;
      },
      saveNextPayday(value) {
        if (typeof value !== "string" || (value !== "" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parseLocalDate(value).getTime()) || formatDateKey(parseLocalDate(value)) !== value))) return false;
        if (!persist(shifts, value)) return false;
        setNextPayday(value);
        return true;
      },
      pondoTransactions,
      pondoBalance: roundMoney(pondoTransactions.reduce((balance, item) => balance + signedPondoAmount(item), 0)),
      upsertPondoTransaction(item) {
        if (!Number.isFinite(item.amount) || item.amount > 100_000_000 || !["in", "out"].includes(item.type)) return false;
        item = { ...item, amount: roundMoney(item.amount) };
        if (item.amount <= 0) return false;
        const previous = pondoTransactions.find((transaction) => transaction.id === item.id);
        const baseBalance = pondoTransactions
          .filter((transaction) => transaction.id !== item.id)
          .reduce((balance, transaction) => balance + signedPondoAmount(transaction), 0);
        const roundedBaseBalance = roundMoney(baseBalance);
        const nextBalance = roundMoney(roundedBaseBalance + signedPondoAmount(item));
        if (nextBalance < 0) return false;
        const nextItems = previous
          ? pondoTransactions.map((transaction) => transaction.id === item.id ? item : transaction)
          : [item, ...pondoTransactions];
        if (!persist(shifts, nextPayday, nextItems)) return false;
        setPondoTransactions(nextItems);
        return true;
      },
      deletePondoTransaction(id) {
        const removed = pondoTransactions.find((transaction) => transaction.id === id);
        if (!removed) return true;
        const nextItems = pondoTransactions.filter((transaction) => transaction.id !== id);
        const nextBalance = nextItems.reduce((balance, item) => balance + signedPondoAmount(item), 0);
        if (nextBalance < 0) return false;
        if (!persist(shifts, nextPayday, nextItems)) return false;
        setPondoTransactions(nextItems);
        return true;
      },
      savingsGoals,
      saveSavingsGoal(goal) {
        if (!goal || typeof goal.name !== "string" || !Array.isArray(goal.transactions)) return false;
        goal = {
          ...goal,
          name: goal.name.trim(),
          target: roundMoney(goal.target),
          transactions: goal.transactions.map((item) => ({ ...item, amount: roundMoney(item.amount) })),
        };
        if (!goal.name || goal.name.length > 80 || !Number.isFinite(goal.target) || goal.target <= 0 || goal.target > 100_000_000 ||
          goal.transactions.some((item) => !Number.isFinite(item.amount) || item.amount <= 0 || item.amount > 100_000_000) ||
          savingsGoalBalance(goal) < 0) return false;
        if (goal.kind === "iphone" && savingsGoals.some((item) => item.kind === "iphone" && item.id !== goal.id)) return false;
        const exists = savingsGoals.some((item) => item.id === goal.id);
        const nextGoals = exists ? savingsGoals.map((item) => item.id === goal.id ? goal : item) : [...savingsGoals, goal];
        if (!persist(shifts, nextPayday, pondoTransactions, nextGoals)) return false;
        setSavingsGoals(nextGoals);
        return true;
      },
      deleteSavingsGoal(id) {
        const nextGoals = savingsGoals.filter((goal) => goal.id !== id);
        if (!persist(shifts, nextPayday, pondoTransactions, nextGoals)) return false;
        setSavingsGoals(nextGoals);
        return true;
      },
      saveThirteenthMonthPriorPay(amount, year) {
        if (!Number.isFinite(amount) || amount < 0 || amount > 100_000_000 || !Number.isInteger(year)) return false;
        amount = roundMoney(amount);
        if (!persist(shifts, nextPayday, pondoTransactions, savingsGoals, amount, year)) return false;
        setThirteenthMonthPriorPay(amount);
        setThirteenthMonthPriorPayYear(year);
        return true;
      },
      thirteenthMonthPriorPay,
      thirteenthMonthPriorPayYear,
    };
  }, [celebrationEvent, nextPayday, pondoTransactions, preferences, savingsGoals, shifts, storageReason, storageStatus, thirteenthMonthPriorPay, thirteenthMonthPriorPayYear]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (preferences.animations) delete document.documentElement.dataset.paceAnimations;
    else document.documentElement.dataset.paceAnimations = "off";
  }, [preferences.animations]);

  return <PaceDataContext.Provider value={value}>{children}</PaceDataContext.Provider>;
}

export function usePaceData() {
  const value = useContext(PaceDataContext);
  if (!value) throw new Error("usePaceData must be used within PaceDataProvider");
  return value;
}
