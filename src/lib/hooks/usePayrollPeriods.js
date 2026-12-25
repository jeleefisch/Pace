"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function usePayrollPeriods() {
  const pace = usePaceData();
  return {
    payrollPeriods: pace.payrollPeriods,
    shifts: pace.shifts,
    storageStatus: pace.storageStatus,
    createPayrollPeriod: pace.createPayrollPeriod,
    updatePayrollPeriod: pace.updatePayrollPeriod,
    deletePayrollPeriod: pace.deletePayrollPeriod,
    addShiftToPayrollPeriod: pace.addShiftToPayrollPeriod,
    removeShiftFromPayrollPeriod: pace.removeShiftFromPayrollPeriod,
    addPayrollPayment: pace.addPayrollPayment,
    updatePayrollPayment: pace.updatePayrollPayment,
    undoPayrollPayment: pace.undoPayrollPayment,
  };
}
