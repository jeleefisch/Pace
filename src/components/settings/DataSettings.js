"use client";

import { useEffect, useRef, useState } from "react";
import { Database, Download, FileUp, RotateCcw } from "lucide-react";
import { usePaceData } from "@/components/data/PaceDataProvider";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";
import { useStorageStatus } from "@/lib/hooks/useStorageStatus";
import { getDeviceDateKey } from "@/lib/dashboard-data";
import { downloadText } from "@/lib/download-text";
import { DEFAULT_PACE_DATA, PACE_STORAGE_VERSION, parsePaceBackup, readPaceData, readRawPaceData } from "@/lib/pace-storage";
import Card from "@/components/ui/Card";
import OrbitArt from "@/components/ui/OrbitArt";

export default function DataSettings() {
  const { storageStatus, storageReason } = useStorageStatus();
  const { importPaceData, resetPaceData, recordUserBackup, shifts, payRateHistory, payrollPeriods, nextPayday, pondoTransactions, savingsGoals, iphoneFinancingPlan, thirteenthMonthPriorPay, thirteenthMonthPriorPayYear, thirteenthMonthPriorPayByYear, preferences } = usePaceData();
  const fileInput = useRef(null);
  const resetDialog = useRef(null);
  const confirm = useConfirmDialog();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(null);
  const [resetPhrase, setResetPhrase] = useState("");
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    if (resetOpen && resetDialog.current && !resetDialog.current.open) resetDialog.current.showModal();
  }, [resetOpen]);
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

  async function exportBackup() {
    const current = readPaceData();
    if (current.status !== "ready" && current.status !== "missing") {
      setMessage("Backup export is unavailable because the stored data could not be read. Existing data was left untouched.");
      return;
    }
    const normalized = current.status === "missing" ? DEFAULT_PACE_DATA : {
      version: PACE_STORAGE_VERSION,
      shifts,
      payRateHistory,
      payrollPeriods,
      nextPayday,
      pondoTransactions,
      savingsGoals,
      iphoneFinancingPlan,
      thirteenthMonthPriorPay,
      thirteenthMonthPriorPayYear,
      thirteenthMonthPriorPayByYear,
      preferences,
    };
    if (!await downloadText("pace-backup-" + getDeviceDateKey() + ".json", JSON.stringify(normalized, null, 2))) {
      setMessage("Backup export failed. No data was changed.");
      return;
    }
    setMessage(await recordUserBackup() ? "Full Pace backup saved or shared successfully." : "Full Pace backup saved, but the backup date could not be recorded.");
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
    if (raw.status === "ready" && !await downloadText("pace-raw-safety-" + getDeviceDateKey() + ".json", raw.raw, { safety: true })) {
      setMessage("Safety backup download failed. Current data was not replaced.");
      return;
    }
    const confirmed = await confirm({
      title: "Replace Pace data?",
      message: raw.status === "ready"
        ? "This replaces all current Pace records, settings, and rate history. A raw safety backup has been downloaded."
        : "This replaces all current Pace records, settings, and rate history. There was no existing stored data to back up.",
      confirmLabel: "Replace data",
    });
    if (!confirmed) return;
    if (!await importPaceData(pending)) {
      setMessage("Backup not imported: Pace could not create a safety snapshot or write the validated data. Existing data was left unchanged.");
      return;
    }
    setPending(null);
    setMessage("Backup imported successfully. Current data was replaced.");
  }

  async function beginReset() {
    const raw = readRawPaceData();
    if (raw.status === "unavailable") {
      setMessage("Reset is unavailable because browser storage cannot be read safely.");
      return;
    }
    const backup = raw.status === "ready"
      ? raw.raw
      : JSON.stringify(DEFAULT_PACE_DATA, null, 2);
    if (!await downloadText("pace-backup-before-reset-" + getDeviceDateKey() + ".json", backup, { safety: true })) {
      setMessage("Backup download failed. Pace data was not reset.");
      return;
    }
    setResetPhrase("");
    setResetOpen(true);
    setMessage("Backup downloaded. Type RESET in the confirmation dialog to clear Pace data.");
  }

  async function submitReset(event) {
    event.preventDefault();
    if (resetPhrase !== "RESET") {
      setMessage("Type RESET exactly to confirm. Pace data is unchanged.");
      return;
    }
    if (!await resetPaceData()) {
      setMessage("Reset failed because Pace could not create its safety snapshot or clear storage. Stored data was left unchanged.");
      return;
    }
    resetDialog.current?.close();
    setResetOpen(false);
    setResetPhrase("");
    setPending(null);
    setMessage("Pace data was reset. Only Pace's local data was cleared.");
  }

  return <Card className="relative isolate max-w-2xl overflow-hidden bg-paper p-5 sm:p-7">
    <OrbitArt className="absolute -top-16 -right-20 -z-10 w-52 text-blue/12" />
    <div className="relative flex min-w-0 items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blue-tint text-blue-ink"><Database aria-hidden="true" size={18} /></span><div className="min-w-0"><h2 className="font-display text-2xl font-medium tracking-tight">Data</h2><p className="mt-1 text-sm leading-6 text-muted">Storage status: {storageDescription}</p></div></div>
    <div className="mt-5 flex flex-wrap gap-2">
      <button type="button" onClick={exportBackup} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent bg-(image:--pace-action) px-4 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50"><Download aria-hidden="true" size={16} />Export backup</button>
      <button type="button" onClick={() => fileInput.current?.click()} disabled={storageStatus === "loading" || storageStatus === "unavailable"} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep transition-colors hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple disabled:cursor-not-allowed disabled:opacity-50"><FileUp aria-hidden="true" size={16} />Import backup</button>
      <input ref={fileInput} type="file" accept="application/json,.json" tabIndex={-1} onChange={selectBackup} className="sr-only" aria-label="Choose Pace backup JSON file" />
    </div>
    {pending && <div className="mt-4 rounded-control border border-line bg-paper p-4"><h3 className="text-sm font-bold">Backup summary</h3><ul className="mt-2 grid gap-1 text-sm text-muted sm:grid-cols-2 sm:grid-cols-4"><li>{pending.shifts.length} shifts</li><li>{pending.payrollPeriods.length} payroll periods</li><li>{pending.pondoTransactions.length} Pondo entries</li><li>{pending.savingsGoals.length} savings goals</li><li>{pending.iphoneFinancingPlan?.payments.length ?? 0} iPhone payments</li><li>{pending.payRateHistory.length} rate history entries</li></ul><p className="mt-3 text-sm leading-5 text-muted">Import will replace the current Pace data. A raw safety copy will download before replacement.</p><button type="button" onClick={replaceBackup} className="mt-3 min-h-11 rounded-full border border-red-300 bg-red-50 px-4 text-sm font-bold text-red-800 hover:bg-red-100">Replace current data…</button></div>}
    <button type="button" onClick={async () => { const raw = readRawPaceData(); if (raw.status !== "ready") setMessage(raw.status === "missing" ? "There is no stored Pace data to download yet." : "Browser storage is unavailable or blocked."); else if (!await downloadText("pace-local-data-v1.json", raw.raw)) setMessage("Raw data export failed. No data was changed."); else setMessage("Raw stored data downloaded."); }} disabled={storageStatus === "loading" || storageStatus === "missing" || storageStatus === "unavailable"} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep transition-colors hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50"><Download aria-hidden="true" size={16} />Download raw stored data</button>
    {message && <p role="status" aria-live="polite" className="mt-3 text-sm leading-6 text-muted">{message}</p>}
    <button type="button" onClick={beginReset} disabled={storageStatus === "loading" || storageStatus === "unavailable"} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-red-300 bg-surface px-4 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><RotateCcw aria-hidden="true" size={16} />Reset Pace data…</button>
    <p className="mt-3 border-t border-line pt-4 text-xs leading-5 text-muted">Reset downloads a backup first, then clears only Pace&apos;s local data after you type RESET.</p>
    <dialog ref={resetDialog} data-pace-dialog="" aria-labelledby="pace-reset-title" onClose={() => setResetOpen(false)} className="fixed inset-0 m-auto max-h-[min(90dvh,28rem)] w-[calc(100%-2rem)] max-w-md rounded-panel border border-line bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/50">
      <form onSubmit={submitReset} className="p-5 sm:p-6">
        <div className="-mx-5 -mt-5 mb-5 border-b border-line bg-(image:--pace-pearl) px-5 py-5 sm:-mx-6 sm:-mt-6 sm:px-6"><h2 id="pace-reset-title" className="font-display text-2xl font-medium tracking-tight">Reset Pace data?</h2><p className="mt-2 text-sm leading-6 text-muted">A backup was downloaded before this dialog opened. This removes only the Pace storage key from this browser. Type RESET to continue.</p></div>
        <label htmlFor="pace-reset-confirmation" className="mt-4 grid gap-1.5 text-sm font-bold">Type RESET
          <input id="pace-reset-confirmation" autoComplete="off" value={resetPhrase} onChange={(event) => setResetPhrase(event.target.value)} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
        </label>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => resetDialog.current?.close()} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold hover:bg-tint">Cancel</button>
          <button type="submit" className="min-h-11 rounded-full bg-red-700 px-5 text-sm font-bold text-white hover:bg-red-800">Reset data</button>
        </div>
      </form>
    </dialog>
  </Card>;
}
