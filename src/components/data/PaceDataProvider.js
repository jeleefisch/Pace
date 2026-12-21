"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { readPaceData, writePaceData } from "@/lib/pace-storage";

const PaceDataContext = createContext(null);
const signedPondoAmount = (item) => item.type === "in" ? item.amount : -item.amount;
const savingsGoalBalance = (goal) => goal.transactions.reduce(
  (balance, item) => balance + (item.type === "contribution" ? item.amount : -item.amount),
  0,
);

export function PaceDataProvider({ children }) {
  const [shifts, setShifts] = useState([]);
  const [nextPayday, setNextPayday] = useState("");
  const [pondoTransactions, setPondoTransactions] = useState([]);
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [thirteenthMonthPriorPay, setThirteenthMonthPriorPay] = useState(0);
  const [thirteenthMonthPriorPayYear, setThirteenthMonthPriorPayYear] = useState(null);
  const [storageStatus, setStorageStatus] = useState("loading");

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
      setStorageStatus("ready");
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
      return;
    }
    setStorageStatus(saved.status);
  }, []);

  const value = useMemo(() => {
    function persist(nextShifts, nextDate, nextPondo = pondoTransactions, nextGoals = savingsGoals, nextPrior = thirteenthMonthPriorPay, nextPriorYear = thirteenthMonthPriorPayYear) {
      if (storageStatus === "corrupt" || storageStatus === "unavailable" || storageStatus === "loading") return false;
      if (!writePaceData({ shifts: nextShifts, nextPayday: nextDate, pondoTransactions: nextPondo, savingsGoals: nextGoals, thirteenthMonthPriorPay: nextPrior, thirteenthMonthPriorPayYear: nextPriorYear })) {
        setStorageStatus("unavailable");
        return false;
      }
      return true;
    }

    return {
      shifts,
      nextPayday,
      storageStatus,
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
        if (!persist(shifts, value)) return false;
        setNextPayday(value);
        return true;
      },
      pondoTransactions,
      pondoBalance: pondoTransactions.reduce((balance, item) => balance + signedPondoAmount(item), 0),
      upsertPondoTransaction(item) {
        if (!Number.isFinite(item.amount) || item.amount <= 0 || !["in", "out"].includes(item.type)) return false;
        const previous = pondoTransactions.find((transaction) => transaction.id === item.id);
        const baseBalance = pondoTransactions
          .filter((transaction) => transaction.id !== item.id)
          .reduce((balance, transaction) => balance + signedPondoAmount(transaction), 0);
        const nextBalance = baseBalance + signedPondoAmount(item);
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
        if (!goal.name.trim() || !Number.isFinite(goal.target) || goal.target <= 0 || savingsGoalBalance(goal) < 0) return false;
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
        if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(year)) return false;
        if (!persist(shifts, nextPayday, pondoTransactions, savingsGoals, amount, year)) return false;
        setThirteenthMonthPriorPay(amount);
        setThirteenthMonthPriorPayYear(year);
        return true;
      },
      thirteenthMonthPriorPay,
      thirteenthMonthPriorPayYear,
    };
  }, [nextPayday, pondoTransactions, savingsGoals, shifts, storageStatus, thirteenthMonthPriorPay, thirteenthMonthPriorPayYear]);

  return <PaceDataContext.Provider value={value}>{children}</PaceDataContext.Provider>;
}

export function usePaceData() {
  const value = useContext(PaceDataContext);
  if (!value) throw new Error("usePaceData must be used within PaceDataProvider");
  return value;
}
