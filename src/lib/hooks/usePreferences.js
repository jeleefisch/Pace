"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function usePreferences() {
  const pace = usePaceData();
  return {
    preferences: pace.preferences,
    savePreferences: pace.savePreferences,
    payRateHistory: pace.payRateHistory,
    savePayRateEntry: pace.savePayRateEntry,
    nextPayday: pace.nextPayday,
    saveNextPayday: pace.saveNextPayday,
    storageStatus: pace.storageStatus,
    storageReason: pace.storageReason,
    shifts: pace.shifts,
    payrollPeriods: pace.payrollPeriods,
    recalculateShifts: pace.recalculateShifts,
    undoShiftRecalculation: pace.undoShiftRecalculation,
  };
}
