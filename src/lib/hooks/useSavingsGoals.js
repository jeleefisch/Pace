"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function useSavingsGoals() {
  const pace = usePaceData();
  return {
    savingsGoals: pace.savingsGoals,
    storageStatus: pace.storageStatus,
    saveSavingsGoal: pace.saveSavingsGoal,
    deleteSavingsGoal: pace.deleteSavingsGoal,
    restoreSavingsGoal: pace.restoreSavingsGoal,
    transferSavings: pace.transferSavings,
    undoSavingsTransfer: pace.undoSavingsTransfer,
    playSound: pace.playSound,
    celebrate: pace.celebrate,
  };
}
