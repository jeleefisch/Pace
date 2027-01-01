"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function useActivityEvents() {
  const pace = usePaceData();
  return { activityEvents: pace.activityEvents, storageStatus: pace.storageStatus };
}
