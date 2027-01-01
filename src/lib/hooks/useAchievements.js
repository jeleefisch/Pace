"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function useAchievements() {
  const pace = usePaceData();
  return {
    achievements: pace.achievements,
    storageStatus: pace.storageStatus,
  };
}
