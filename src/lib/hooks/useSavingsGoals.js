"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function useSavingsGoals() {
  const pace = usePaceData();
  return {
    savingsGoals: pace.savingsGoals,
    storageStatus: pace.storageStatus,
    saveSavingsGoal: pace.saveSavingsGoal,
    deleteSavingsGoal: pace.deleteSavingsGoal,
    playSound: pace.playSound,
    celebrate: pace.celebrate,
  };
}
