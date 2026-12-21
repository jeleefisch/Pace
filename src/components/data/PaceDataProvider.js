"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { readPaceData, writePaceData } from "@/lib/pace-storage";

const PaceDataContext = createContext(null);

export function PaceDataProvider({ children }) {
  const [shifts, setShifts] = useState([]);
  const [nextPayday, setNextPayday] = useState("");
  const [storageStatus, setStorageStatus] = useState("loading");

  useEffect(() => {
    const saved = readPaceData();
    if (saved.status === "ready") {
      // Ignore only the generated Figma demo rows from an earlier app version.
      // Keep all user-created records intact during migration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShifts(saved.shifts.filter((shift) => !shift.id.startsWith("sample-")));
      setNextPayday(saved.nextPayday);
      setStorageStatus("ready");
      return;
    }
    if (saved.status === "missing") {
      setShifts([]);
      setNextPayday("");
      setStorageStatus("missing");
      return;
    }
    setStorageStatus(saved.status);
  }, []);

  const value = useMemo(() => {
    function persist(nextShifts, nextDate) {
      if (storageStatus === "corrupt" || storageStatus === "unavailable" || storageStatus === "loading") return;
      if (!writePaceData({ shifts: nextShifts, nextPayday: nextDate })) {
        setStorageStatus("unavailable");
      }
    }

    return {
      shifts,
      nextPayday,
      storageStatus,
      addShift(shift) {
        const nextShifts = [shift, ...shifts];
        persist(nextShifts, nextPayday);
        setShifts(nextShifts);
      },
      updateShift(updatedShift) {
        const nextShifts = shifts.map((shift) => shift.id === updatedShift.id ? updatedShift : shift);
        persist(nextShifts, nextPayday);
        setShifts(nextShifts);
      },
      deleteShift(id) {
        const nextShifts = shifts.filter((shift) => shift.id !== id);
        persist(nextShifts, nextPayday);
        setShifts(nextShifts);
      },
      setShiftPaid(id, paid) {
        const nextShifts = shifts.map((shift) => shift.id === id ? { ...shift, paid } : shift);
        persist(nextShifts, nextPayday);
        setShifts(nextShifts);
      },
      saveNextPayday(value) {
        persist(shifts, value);
        setNextPayday(value);
      },
    };
  }, [nextPayday, shifts, storageStatus]);

  return <PaceDataContext.Provider value={value}>{children}</PaceDataContext.Provider>;
}

export function usePaceData() {
  const value = useContext(PaceDataContext);
  if (!value) throw new Error("usePaceData must be used within PaceDataProvider");
  return value;
}
