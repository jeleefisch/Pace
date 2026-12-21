"use client";

import { useRef, useState } from "react";
import { Database, Download, FileUp } from "lucide-react";
import { usePaceData } from "@/components/data/PaceDataProvider";
import { useStorageStatus } from "@/lib/hooks/useStorageStatus";
import { getDeviceDateKey } from "@/lib/dashboard-data";
import { DEFAULT_PACE_DATA, PACE_STORAGE_VERSION, parsePaceBackup, readPaceData, readRawPaceData } from "@/lib/pace-storage";
import Card from "@/components/ui/Card";

function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DataSettings() {
  const { storageStatus, storageReason } = useStorageStatus();
  const { importPaceData, shifts, payrollPeriods, nextPayday, pondoTransactions, savingsGoals, thirteenthMonthPriorPay, thirteenthMonthPriorPayYear, thirteenthMonthPriorPayByYear, preferences } = usePaceData();
  const fileInput = useRef(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(null);
  const storageDescription = storageStatus === "ready"
    ? "Saved locally in this browser."
    : storageStatus === "missing"
      ? "No Pace data has been saved yet. Data will be stored when you save a record or setting."
      : storageStatus === "unavailable"
        ? "Browser storage is unavailable or blocked. Changes cannot be saved here."
        : storageStatus === "loading"
          ? "Checking browser storage…"
          : storageReason === "newer-version"
            ? "Stored data was written by a newer Pace version. It is left untouched and cannot be edited here."
            : "Stored data is malformed. It is left untouched and cannot be edited here.";

  function exportBackup() {
    const current = readPaceData();
    if (current.status !== "ready" && current.status !== "missing") {
      setMessage("Backup export is unavailable because the stored data could not be read. Existing data was left untouched.");
      return;
    }
    const normalized = current.status === "missing" ? DEFAULT_PACE_DATA : {
      version: PACE_STORAGE_VERSION,
      shifts,
      payrollPeriods,
      nextPayday,
      pondoTransactions,
      savingsGoals,
      thirteenthMonthPriorPay,
      thirteenthMonthPriorPayYear,
      thirteenthMonthPriorPayByYear,
      preferences,
    };
    downloadText("pace-backup-" + getDeviceDateKey() + ".json", JSON.stringify(normalized, null, 2));
    setMessage("Full Pace backup downloaded.");
  }

  async function selectBackup(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setPending(null);
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const result = parsePaceBackup(parsed);
      if (!result.ok) {
        setMessage("Backup not imported: " + result.reason);
        return;
      }
      setPending(result.data);
      setMessage("");
    } catch {
      setMessage("Backup not imported: the file is not valid JSON or could not be read.");
    }
  }

  async function replaceBackup() {
    const raw = readRawPaceData();
    if (raw.status === "unavailable") {
      setMessage("Backup not imported: browser storage is unavailable, so Pace cannot confirm or replace the current data safely.");
      return;
    }
    if (raw.status === "ready") downloadText("pace-raw-safety-" + getDeviceDateKey() + ".json", raw.raw);
    const confirmed = window.confirm("This will REPLACE all current Pace data, including shifts, payday, Pondo, savings goals, and preferences. A raw safety copy has been downloaded when current data was available. Continue?");
    if (!confirmed) return;
    if (!await importPaceData(pending)) {
      setMessage("Backup not imported: Pace could not write the validated data. Existing data was left unchanged.");
      return;
    }
    setPending(null);
    setMessage("Backup imported successfully. Current data was replaced.");
  }

  return <Card className="relative isolate max-w-2xl overflow-hidden p-5 sm:p-7">
    <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple"><Database aria-hidden="true" size={18} /></span><div className="min-w-0"><h2 className="font-display text-2xl font-medium">Data</h2><p className="mt-1 text-sm leading-6 text-muted">Storage status: {storageDescription}</p></div></div>
    <div className="mt-5 flex flex-wrap gap-2">
      <button type="button" onClick={exportBackup} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-white transition-colors hover:bg-purple-deep disabled:cursor-not-allowed disabled:opacity-50"><Download aria-hidden="true" size={16} />Export backup</button>
      <button type="button" onClick={() => fileInput.current?.click()} disabled={storageStatus === "loading" || storageStatus === "unavailable"} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep transition-colors hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50"><FileUp aria-hidden="true" size={16} />Import backup</button>
      <input ref={fileInput} type="file" accept="application/json,.json" tabIndex={-1} onChange={selectBackup} className="sr-only" aria-label="Choose Pace backup JSON file" />
    </div>
    {pending && <div className="mt-4 rounded-control border border-line bg-paper p-4"><h3 className="text-sm font-bold">Backup summary</h3><ul className="mt-2 grid gap-1 text-sm text-muted sm:grid-cols-2 sm:grid-cols-4"><li>{pending.shifts.length} shifts</li><li>{pending.payrollPeriods.length} payroll periods</li><li>{pending.pondoTransactions.length} Pondo entries</li><li>{pending.savingsGoals.length} savings goals</li></ul><p className="mt-3 text-sm leading-5 text-muted">Import will replace the current Pace data. A raw safety copy will download before replacement.</p><button type="button" onClick={replaceBackup} className="mt-3 min-h-11 rounded-full border border-red-300 bg-red-50 px-4 text-sm font-bold text-red-800 hover:bg-red-100">Replace current data…</button></div>}
    <button type="button" onClick={() => { const raw = readRawPaceData(); if (raw.status !== "ready") setMessage(raw.status === "missing" ? "There is no stored Pace data to download yet." : "Browser storage is unavailable or blocked."); else { downloadText("pace-local-data-v1.json", raw.raw); setMessage("Raw stored data downloaded."); } }} disabled={storageStatus === "loading" || storageStatus === "missing" || storageStatus === "unavailable"} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep transition-colors hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50"><Download aria-hidden="true" size={16} />Download raw stored data</button>
    {message && <p role="status" aria-live="polite" className="mt-3 text-sm leading-6 text-muted">{message}</p>}
    <p className="mt-4 border-t border-line pt-4 text-xs leading-5 text-muted">Raw data downloads the stored string as-is. Pace does not reset or delete stored data from this section.</p>
  </Card>;
}
