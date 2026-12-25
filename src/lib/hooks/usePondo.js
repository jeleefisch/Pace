"use client";

import { usePaceData } from "@/components/data/PaceDataProvider";

export function usePondo() {
  const pace = usePaceData();
  return {
    pondoTransactions: pace.pondoTransactions,
    pondoBalance: pace.pondoBalance,
    storageStatus: pace.storageStatus,
    upsertPondoTransaction: pace.upsertPondoTransaction,
    deletePondoTransaction: pace.deletePondoTransaction,
    restorePondoTransaction: pace.restorePondoTransaction,
    playSound: pace.playSound,
  };
}
