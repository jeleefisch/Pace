"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function useShifts() {
  const pace = usePaceData();
  return {
    shifts: pace.shifts,
    payRateHistory: pace.payRateHistory,
    payrollPeriods: pace.payrollPeriods,
    storageStatus: pace.storageStatus,
    addShift: pace.addShift,
    restoreShift: pace.restoreShift,
    updateShift: pace.updateShift,
    deleteShift: pace.deleteShift,
    setShiftPaid: pace.setShiftPaid,
    playSound: pace.playSound,
    celebrate: pace.celebrate,
  };
}
