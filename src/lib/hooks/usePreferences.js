"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function usePreferences() {
  const pace = usePaceData();
  return {
    preferences: pace.preferences,
    savePreferences: pace.savePreferences,
    nextPayday: pace.nextPayday,
    saveNextPayday: pace.saveNextPayday,
    storageStatus: pace.storageStatus,
    storageReason: pace.storageReason,
  };
}
