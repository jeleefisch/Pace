"use client";

import { createContext, useContext, useEffect, useMemo, useReducer } from "react";
import { paceRepository } from "@/lib/pace-repository";
import { initialPaceState, paceReducer } from "@/lib/pace-reducer.mjs";
import { playPaceSound } from "@/lib/pace-effects";
import { roundMoney } from "@/lib/pace-calculations.mjs";
import { formatDateKey, parseLocalDate } from "@/lib/dashboard-data";

const PaceDataContext = createContext(null);
const unavailableStatuses = ["corrupt", "unavailable", "loading"];

function getPersistentData(state) {
  return {
    shifts: state.shifts,
    nextPayday: state.nextPayday,
    pondoTransactions: state.pondoTransactions,
    savingsGoals: state.savingsGoals,
    thirteenthMonthPriorPay: state.thirteenthMonthPriorPay,
    thirteenthMonthPriorPayYear: state.thirteenthMonthPriorPayYear,
    preferences: state.preferences,
  };
}

export function PaceDataProvider({ children }) {
  const [state, dispatch] = useReducer(paceReducer, initialPaceState);

  useEffect(() => {
    let active = true;
    paceRepository.load().then((result) => {
      if (!active) return;
      if (!result.ok) {
        dispatch({ type: "load/complete", data: {}, status: result.status ?? "unavailable", reason: result.reason });
        return;
      }

      const saved = result.data;
      const data = saved.status === "ready"
        ? { ...saved, shifts: saved.shifts.filter((shift) => !shift.id.startsWith("sample-")) }
        : saved;
      dispatch({ type: "load/complete", data, status: saved.status });
    });
    return () => { active = false; };
  }, []);

  const value = useMemo(() => {
    async function persist(action) {
      if (unavailableStatuses.includes(state.storageStatus)) return false;
      const nextState = paceReducer(state, action);
      if (nextState === state) return false;

      const result = await paceRepository.save(getPersistentData(nextState));
      if (!result.ok) {
        dispatch({ type: "storage/status", status: "unavailable", reason: result.reason });
        return false;
      }

      dispatch(action);
      dispatch({ type: "storage/status", status: "ready" });
      return true;
    }

    return {
      shifts: state.shifts,
      nextPayday: state.nextPayday,
      storageStatus: state.storageStatus,
      storageReason: state.storageReason,
      preferences: state.preferences,
      playSound(kind) {
        playPaceSound(state.preferences.soundEffects, kind);
      },
      celebrate(kind) {
        if (!state.preferences.celebrations || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)) return;
        dispatch({
          type: "celebration/set",
          event: { id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, kind },
        });
      },
      clearCelebration(id) {
        dispatch({ type: "celebration/clear", id });
      },
      celebrationEvent: state.celebrationEvent,
      async savePreferences(preferences) {
        return persist({ type: "preferences/save", preferences });
      },
      async importPaceData(data) {
        const action = { type: "import/replace", data };
        if (paceReducer(state, action) === state) return false;
        const result = await paceRepository.importBackup(data);
        if (!result.ok) return false;
        dispatch(action);
        return true;
      },
      async addShift(shift) {
        return persist({ type: "shifts/add", shift });
      },
      async updateShift(shift) {
        return persist({ type: "shifts/update", shift });
      },
      async deleteShift(id) {
        return persist({ type: "shifts/delete", id });
      },
      async setShiftPaid(id, paid) {
        return persist({ type: "shifts/set-paid", id, paid });
      },
      async saveNextPayday(value) {
        if (typeof value !== "string" ||
          (value !== "" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
            Number.isNaN(parseLocalDate(value).getTime()) ||
            formatDateKey(parseLocalDate(value)) !== value))) return false;
        return persist({ type: "payday/save", value });
      },
      pondoTransactions: state.pondoTransactions,
      pondoBalance: roundMoney(state.pondoTransactions.reduce(
        (balance, item) => balance + (item.type === "in" ? item.amount : -item.amount),
        0,
      )),
      async upsertPondoTransaction(item) {
        return persist({ type: "pondo/upsert", item });
      },
      async deletePondoTransaction(id) {
        if (!state.pondoTransactions.some((item) => item.id === id)) return true;
        return persist({ type: "pondo/delete", id });
      },
      savingsGoals: state.savingsGoals,
      async saveSavingsGoal(goal) {
        return persist({ type: "savings-goals/save", goal });
      },
      async deleteSavingsGoal(id) {
        return persist({ type: "savings-goals/delete", id });
      },
      async saveThirteenthMonthPriorPay(amount, year) {
        return persist({ type: "thirteenth-month/save", amount, year });
      },
      thirteenthMonthPriorPay: state.thirteenthMonthPriorPay,
      thirteenthMonthPriorPayYear: state.thirteenthMonthPriorPayYear,
    };
  }, [state]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (state.preferences.animations) delete document.documentElement.dataset.paceAnimations;
    else document.documentElement.dataset.paceAnimations = "off";
  }, [state.preferences.animations]);

  return <PaceDataContext.Provider value={value}>{children}</PaceDataContext.Provider>;
}

export function usePaceData() {
  const value = useContext(PaceDataContext);
  if (!value) throw new Error("usePaceData must be used within PaceDataProvider");
  return value;
}
