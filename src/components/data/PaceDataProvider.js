"use client";

import { createContext, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { paceRepository } from "@/lib/pace-repository";
import { initialPaceState, paceReducer } from "@/lib/pace-reducer.mjs";
import { playPaceSound } from "@/lib/pace-effects";
import { fromCentavos } from "@/lib/payroll-periods.mjs";
import { getPondoBalanceCentavos } from "@/lib/savings-ledger.mjs";
import { formatDateKey, parseLocalDate } from "@/lib/dashboard-data";
import { createSafetySnapshot, parsePaceBackup, readLastSuccessfulBackup, recordSuccessfulBackup, PACE_STORAGE_VERSION } from "@/lib/pace-storage";
import { downloadText } from "@/lib/download-text";
import { PAY_RATE_HISTORY_START_DATE } from "@/config/pay-rates";
import { previewShiftRecalculation } from "@/lib/shift-recalculation.mjs";
import { syncAchievements } from "@/lib/achievement-engine.mjs";
import { backfillActivityEvents, createActivityEvents } from "@/lib/activity-timeline.mjs";

const PaceDataContext = createContext(null);
const unavailableStatuses = ["corrupt", "unavailable", "loading"];

function getPersistentData(state) {
  return {
    shifts: state.shifts,
    payRateHistory: state.payRateHistory,
    payrollPeriods: state.payrollPeriods,
    nextPayday: state.nextPayday,
    pondoTransactions: state.pondoTransactions,
    savingsGoals: state.savingsGoals,
    iphoneFinancingPlan: state.iphoneFinancingPlan,
    thirteenthMonthPriorPay: state.thirteenthMonthPriorPay,
    thirteenthMonthPriorPayYear: state.thirteenthMonthPriorPayYear,
    thirteenthMonthPriorPayByYear: state.thirteenthMonthPriorPayByYear,
    achievements: state.achievements,
    activityEvents: state.activityEvents,
    preferences: state.preferences,
  };
}

export function PaceDataProvider({ children }) {
  const [state, dispatch] = useReducer(paceReducer, initialPaceState);
  const [backupTimestamp, setBackupTimestamp] = useState(readLastSuccessfulBackup);

  useEffect(() => {
    let active = true;
    paceRepository.load().then(async (result) => {
      if (!active) return;
      if (!result.ok) {
        dispatch({ type: "load/complete", data: {}, status: result.status ?? "unavailable", reason: result.reason });
        return;
      }

      const saved = result.data;
      const data = saved.status === "ready"
        ? { ...saved, shifts: saved.shifts.filter((shift) => !shift.id.startsWith("sample-")) }
        : saved;
      const synced = syncAchievements(data, Date.now(), "backfill");
      const activityEvents = Array.isArray(data.activityEvents) && data.activityEvents.length
        ? data.activityEvents
        : backfillActivityEvents(data);
      const loadedData = { ...data, achievements: synced.achievements, activityEvents };
      dispatch({ type: "load/complete", data: loadedData, status: saved.status });
      if (saved.status === "ready" && (JSON.stringify(data.achievements ?? []) !== JSON.stringify(synced.achievements) || JSON.stringify(data.activityEvents ?? []) !== JSON.stringify(activityEvents))) {
        await paceRepository.save(getPersistentData(loadedData));
      }
    });
    return () => { active = false; };
  }, []);

  const value = useMemo(() => {
    async function persist(action) {
      if (unavailableStatuses.includes(state.storageStatus)) return false;
      const nextState = paceReducer(state, action);
      if (nextState === state) return false;
      const synced = syncAchievements(nextState, Date.now(), "earned");
      const nextWithAchievements = { ...nextState, achievements: synced.achievements };
      const activityEvents = createActivityEvents(state, nextWithAchievements, action, Date.now(), synced.newlyUnlocked);
      const nextWithActivity = { ...nextWithAchievements, activityEvents };

      const destructiveActions = new Set([
        "shifts/delete",
        "payroll-periods/delete",
        "payroll-periods/payment-delete",
        "payroll-periods/payment-update",
        "pondo/delete",
        "savings-goals/delete",
        "savings-transactions/delete",
        "savings-transfers/delete",
        "iphone-financing/payment-undo",
        "shifts/recalculate-undo",
      ]);
      if (destructiveActions.has(action.type) && !createSafetySnapshot()) return false;

      const result = await paceRepository.save(getPersistentData(nextWithActivity));
      if (!result.ok) {
        dispatch({ type: "storage/status", status: "unavailable", reason: result.reason });
        return false;
      }

      dispatch(action);
      dispatch({ type: "achievements/sync", achievements: synced.achievements });
      dispatch({ type: "activity/sync", activityEvents });
      if (synced.newlyUnlocked.length && state.preferences.celebrations &&
        !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)) {
        const [{ definition }] = synced.newlyUnlocked;
        dispatch({
          type: "celebration/set",
          event: {
            id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
            kind: "achievement",
            title: definition.title,
            description: definition.description,
          },
        });
      }
      dispatch({ type: "storage/status", status: "ready" });
      return true;
    }

    return {
      shifts: state.shifts,
      payRateHistory: state.payRateHistory,
      payrollPeriods: state.payrollPeriods,
      nextPayday: state.nextPayday,
      storageStatus: state.storageStatus,
      storageReason: state.storageReason,
      preferences: state.preferences,
      playSound(kind) {
        playPaceSound(state.preferences.soundEffects, kind);
      },
      celebrate(kind) {
        if (!state.preferences.celebrations || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)) return;
        if (state.celebrationEvent?.kind === "achievement") return;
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
      async savePayRateEntry(entry) {
        return persist({ type: "pay-rates/save", entry });
      },
      async resetPaceData() {
        if (!createSafetySnapshot()) return false;
        const result = await paceRepository.clear();
        if (!result.ok) return false;
        dispatch({ type: "data/reset" });
        return true;
      },
      async importPaceData(data) {
        const parsed = parsePaceBackup(data);
        if (!parsed.ok) return false;
      const importedData = {
        ...parsed.data,
        achievements: syncAchievements(parsed.data, Date.now(), "backfill").achievements,
        activityEvents: parsed.data.activityEvents?.length ? parsed.data.activityEvents : backfillActivityEvents(parsed.data),
      };
      const action = { type: "import/replace", data: importedData };
        if (paceReducer(state, action) === state) return false;
        if (!createSafetySnapshot()) return false;
        const result = await paceRepository.importBackup(importedData);
        if (!result.ok) return false;
        dispatch(action);
        return true;
      },
      async addShift(shift) {
        return persist({ type: "shifts/add", shift });
      },
      async restoreShift(shift, periodId) {
        return persist({ type: "shifts/restore", shift, periodId });
      },
      async updateShift(shift) {
        return persist({ type: "shifts/update", shift });
      },
      async deleteShift(id) {
        return persist({ type: "shifts/delete", id });
      },
      async recalculateShifts() {
        const preview = previewShiftRecalculation(
          state.shifts,
          state.payrollPeriods,
          state.payRateHistory,
        );
        if (!preview.changes.length) return { ok: false, reason: "no-eligible-shifts" };
        if (!createSafetySnapshot()) return { ok: false, reason: "snapshot-failed" };
        if (!await persist({
          type: "shifts/recalculate",
          effectiveDate: PAY_RATE_HISTORY_START_DATE,
        })) return { ok: false, reason: "write-blocked" };
        return { ok: true, changes: preview.changes };
      },
      lastSuccessfulBackup: backupTimestamp,
      async createUserBackup() {
        if (unavailableStatuses.includes(state.storageStatus)) return false;
        const result = parsePaceBackup({ version: PACE_STORAGE_VERSION, ...getPersistentData(state) });
        if (!result.ok) return false;
        const date = new Date();
        const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        if (!await downloadText(`pace-backup-${dateKey}.json`, JSON.stringify(result.data, null, 2))) return false;
        const timestamp = Date.now();
        if (!recordSuccessfulBackup(timestamp)) return false;
        setBackupTimestamp(timestamp);
        return true;
      },
      async recordUserBackup(timestamp = Date.now()) {
        if (!recordSuccessfulBackup(timestamp)) return false;
        setBackupTimestamp(timestamp);
        return true;
      },
      async undoShiftRecalculation(changes) {
        return persist({ type: "shifts/recalculate-undo", changes });
      },
      async createPayrollPeriod(period) {
        return persist({ type: "payroll-periods/create", period });
      },
      async updatePayrollPeriod(period) {
        return persist({ type: "payroll-periods/update", period });
      },
      async deletePayrollPeriod(id) {
        return persist({ type: "payroll-periods/delete", id });
      },
      async addShiftToPayrollPeriod(periodId, shiftId) {
        return persist({ type: "payroll-periods/add-shift", periodId, shiftId });
      },
      async removeShiftFromPayrollPeriod(periodId, shiftId) {
        return persist({ type: "payroll-periods/remove-shift", periodId, shiftId });
      },
      async addPayrollPayment(periodId, payment) {
        return persist({ type: "payroll-periods/payment-add", periodId, payment });
      },
      async updatePayrollPayment(periodId, payment) {
        return persist({ type: "payroll-periods/payment-update", periodId, payment });
      },
      async undoPayrollPayment(periodId, paymentId) {
        return persist({ type: "payroll-periods/payment-delete", periodId, paymentId });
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
      pondoBalance: fromCentavos(getPondoBalanceCentavos(state.pondoTransactions)),
      achievements: state.achievements,
      activityEvents: state.activityEvents,
      async upsertPondoTransaction(item) {
        return persist({ type: "pondo/upsert", item });
      },
      async deletePondoTransaction(id) {
        if (!state.pondoTransactions.some((item) => item.id === id)) return true;
        return persist({ type: "pondo/delete", id });
      },
      async restorePondoTransaction(item) {
        return persist({ type: "pondo/restore", item });
      },
      savingsGoals: state.savingsGoals,
      iphoneFinancingPlan: state.iphoneFinancingPlan,
      async saveIPhoneFinancingPlan(plan) {
        return persist({ type: "iphone-financing/save-plan", plan });
      },
      async saveIPhoneFinancingSettings(settings) {
        return persist({ type: "iphone-financing/save-settings", ...settings });
      },
      async addIPhoneFinancingPayment(payment, fromSavings) {
        return persist({ type: "iphone-financing/payment-add", payment, fromSavings });
      },
      async undoIPhoneFinancingPayment(paymentId) {
        return persist({ type: "iphone-financing/payment-undo", paymentId });
      },
      async saveSavingsGoal(goal) {
        return persist({ type: "savings-goals/save", goal });
      },
      async deleteSavingsGoal(id) {
        return persist({ type: "savings-goals/delete", id });
      },
      async restoreSavingsGoal(id) {
        return persist({ type: "savings-goals/restore", id });
      },
      async transferSavings(transfer) {
        return persist({ type: "savings-transfers/create", transfer });
      },
      async undoSavingsTransfer(transferId) {
        return persist({ type: "savings-transfers/delete", transferId });
      },
      async saveThirteenthMonthPriorPay(amount, year) {
        return persist({ type: "thirteenth-month/save", amount, year });
      },
      thirteenthMonthPriorPay: state.thirteenthMonthPriorPay,
      thirteenthMonthPriorPayYear: state.thirteenthMonthPriorPayYear,
      thirteenthMonthPriorPayByYear: state.thirteenthMonthPriorPayByYear,
    };
  }, [state, backupTimestamp]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (state.preferences.animations) delete document.documentElement.dataset.paceAnimations;
    else document.documentElement.dataset.paceAnimations = "off";
  }, [state.preferences.animations]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.paceTheme = state.preferences.theme;
    }
  }, [state.preferences.theme]);

  return <PaceDataContext.Provider value={value}>{children}</PaceDataContext.Provider>;
}

export function usePaceData() {
  const value = useContext(PaceDataContext);
  if (!value) throw new Error("usePaceData must be used within PaceDataProvider");
  return value;
}
