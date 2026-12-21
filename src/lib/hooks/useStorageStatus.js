"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function useStorageStatus() {
  const { storageStatus, storageReason } = usePaceData();
  return { storageStatus, storageReason };
}
