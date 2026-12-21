"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function useShifts() {
  const pace = usePaceData();
  return {
    shifts: pace.shifts,
    payrollPeriods: pace.payrollPeriods,
    storageStatus: pace.storageStatus,
    addShift: pace.addShift,
    updateShift: pace.updateShift,
    deleteShift: pace.deleteShift,
    setShiftPaid: pace.setShiftPaid,
    playSound: pace.playSound,
    celebrate: pace.celebrate,
  };
}
