"use client";

import { CalendarDays, SlidersHorizontal, WalletCards } from "lucide-react";
import { useState } from "react";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { formatMoney, formatShiftDate, getDeviceDateKey } from "@/lib/dashboard-data";
import { addPayRateHistoryEntry } from "@/lib/pay-rate-history.mjs";
import { savePayRateEntryAfterConfirmation } from "@/lib/pay-rate-change.mjs";
import { previewShiftRecalculation } from "@/lib/shift-recalculation.mjs";
import { readRawPaceData } from "@/lib/pace-storage";
import { downloadText } from "@/lib/download-text";
import Card from "@/components/ui/Card";
import PaceDate from "@/components/ui/PaceDate";
import PaceSelect from "@/components/ui/PaceSelect";
import OrbitArt from "@/components/ui/OrbitArt";
import { useConfirmDialog } from "@/components/ui/ConfirmDialogProvider";

function PayRateHistorySettings({
  history,
  saveEntry,
  storageStatus,
  shifts,
  payrollPeriods,
  recalculateShifts,
  undoShiftRecalculation,
}) {
  const confirm = useConfirmDialog();
  const latest = history[history.length - 1];
  const [effectiveDate, setEffectiveDate] = useState("");
  const [draft, setDraft] = useState({ day: "", night: "", dayOvertime: "", nightOvertime: "" });
  const [message, setMessage] = useState("");
  const [recalculationPreview, setRecalculationPreview] = useState(null);
  const [recalculationUndo, setRecalculationUndo] = useState(null);
  const [recalculationMessage, setRecalculationMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    const entry = {
      effectiveDate,
      day: Number(draft.day || latest.day),
      night: Number(draft.night || latest.night),
      dayOvertime: Number(draft.dayOvertime || latest.dayOvertime),
      nightOvertime: draft.nightOvertime === ""
        ? latest.nightOvertime
        : Number(draft.nightOvertime),
    };
    if (!addPayRateHistoryEntry(history, entry)) {
      setMessage("Enter a valid effective date and positive rates with no more than two decimal places.");
      return;
    }
    const result = await savePayRateEntryAfterConfirmation(entry, { confirm, saveEntry });
    if (result.cancelled) return;
    if (!result.saved) {
      setMessage("Rate history could not be saved. Existing rates and saved shifts were left unchanged.");
      return;
    }
    setEffectiveDate("");
    setDraft({ day: "", night: "", dayOvertime: "", nightOvertime: "" });
    setMessage("Effective rates saved. Previously saved shifts keep their applied rates.");
  }

  function prepareRecalculation() {
    setRecalculationPreview(previewShiftRecalculation(shifts, payrollPeriods, history));
    setRecalculationMessage("");
  }

  async function applyRecalculation() {
    if (!recalculationPreview?.count) return;
    const confirmed = await confirm({
      title: "Recalculate eligible shifts?",
      message: `Recalculate ${recalculationPreview.count} unpaid shifts from Dec 1 using their effective saved rates? Their total will change from ${formatMoney(recalculationPreview.oldTotal)} to ${formatMoney(recalculationPreview.newTotal)}. Paid shifts and shifts in periods with payments will not be changed.`,
      confirmLabel: "Recalculate shifts",
    });
    if (!confirmed) return;

    const safetyCopy = readRawPaceData();
    if (safetyCopy.status !== "ready") {
      setRecalculationMessage("Safety backup unavailable. No shifts were changed.");
      return;
    }
    if (!await downloadText(
      `pace-before-rate-recalculation-${getDeviceDateKey()}.json`,
      safetyCopy.raw,
    )) {
      setRecalculationMessage("Safety backup download failed. No shifts were changed.");
      return;
    }

    const result = await recalculateShifts();
    if (!result.ok) {
      setRecalculationMessage(result.reason === "no-eligible-shifts"
        ? "No eligible shifts remain to recalculate."
        : result.reason === "snapshot-failed"
          ? "Safety snapshot failed. No shifts were changed."
          : "Recalculation could not be saved. Existing shifts were left unchanged.");
      return;
    }
    setRecalculationUndo(result.changes);
    setRecalculationPreview(null);
    setRecalculationMessage(`${result.changes.length} shifts recalculated. You can undo this change.`);
  }

  async function undoRecalculation() {
    const undone = await undoShiftRecalculation(recalculationUndo);
    if (!undone) {
      setRecalculationMessage("Undo could not be applied safely. A shift may have changed or become paid; no data was overwritten.");
      return;
    }
    setRecalculationUndo(null);
    setRecalculationMessage("Shift recalculation undone. Original saved amounts and rates were restored.");
  }

  return <Card className="relative isolate max-w-2xl overflow-hidden bg-paper p-5 sm:p-7">
    <OrbitArt className="absolute -top-16 -right-20 -z-10 w-52 text-blue/12" />
    <div className="relative flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blue-tint text-blue-ink"><WalletCards aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium tracking-tight">Pay rate history</h2><p className="mt-1 text-sm leading-6 text-muted">Each entry applies from its effective date until the next entry. Saved shifts never change.</p></div></div>
    <dl className="relative mt-5 divide-y divide-line rounded-panel border border-line bg-surface/85 px-4 shadow-sm">
      {[...history].reverse().map((entry) => <div key={entry.effectiveDate} className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_auto] sm:items-center"><dt className="font-semibold">{formatShiftDate(entry.effectiveDate)} onward</dt><dd className="grid grid-cols-2 gap-x-3 gap-y-1 text-right font-mono text-xs sm:grid-cols-4 sm:text-sm"><span>Day {formatMoney(entry.day)}</span><span>Night {formatMoney(entry.night)}</span><span>Day OT {formatMoney(entry.dayOvertime)}</span><span>Night OT {Number.isFinite(entry.nightOvertime) ? formatMoney(entry.nightOvertime) : "Not confirmed"}</span></dd></div>)}
    </dl>
    <form onSubmit={submit} className="relative mt-5 space-y-3">
      <h3 className="font-display text-lg font-medium tracking-tight">Add an effective rate set</h3>
      <PaceDate id="pay-rate-effective-date" label="Effective date" value={effectiveDate} required onChange={(value) => { setEffectiveDate(value); setMessage(""); }} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} />
      <div className="grid gap-3 min-[420px]:grid-cols-3">
        {[
          ["day", "Day shift rate"],
          ["night", "Night shift rate"],
          ["dayOvertime", "Day OT rate / hour"],
          ["nightOvertime", "Night OT rate / hour"],
        ].map(([key, label]) => <label key={key} className="grid gap-1 text-xs font-bold">{label}
          <input type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" placeholder={Number.isFinite(latest[key]) ? formatMoney(latest[key]) : "Rate not confirmed yet"} value={draft[key]} onChange={(event) => { setDraft((current) => ({ ...current, [key]: event.target.value })); setMessage(""); }} className="min-h-10 min-w-0 rounded-control border border-line bg-surface px-2 text-sm font-normal" disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} />
        </label>)}
      </div>
      <p className="text-xs leading-5 text-muted">Blank rate fields keep the latest confirmed value. Saved shifts keep their applied rates unless you explicitly recalculate them below.</p>
      <button type="submit" disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} className="min-h-11 rounded-full bg-accent bg-(image:--pace-action) px-5 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50">Save effective rates</button>
      {message && <p role="status" aria-live="polite" className="text-sm text-muted">{message}</p>}
    </form>
    <section aria-labelledby="recalculate-shifts-title" className="relative mt-6 border-t border-line pt-5">
      <h3 id="recalculate-shifts-title" className="font-display text-lg font-medium tracking-tight">Update saved shift rates</h3>
      <p className="mt-1 text-xs leading-5 text-muted">Paid shifts and shifts in payroll periods with payments are never changed. A safety backup downloads before the saved shifts are updated.</p>
      <button type="button" onClick={prepareRecalculation} disabled={storageStatus !== "ready"} className="mt-3 min-h-11 rounded-full border border-line bg-surface px-4 text-sm font-bold text-purple-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-50">Recalculate shifts from Dec 1</button>
      {recalculationPreview && <div className="mt-4 rounded-control border border-line bg-paper p-4">
        <p className="text-sm font-semibold">{recalculationPreview.count} shifts · {formatMoney(recalculationPreview.oldTotal)} → {formatMoney(recalculationPreview.newTotal)}</p>
        {recalculationPreview.skippedCount > 0 && <p className="mt-1 text-xs leading-5 text-muted">{recalculationPreview.skippedCount} otherwise-eligible shifts have incomplete saved overtime details and will be left unchanged.</p>}
        {recalculationPreview.count > 0
          ? <button type="button" onClick={applyRecalculation} className="mt-3 min-h-11 rounded-full bg-accent bg-(image:--pace-action) px-5 text-sm font-bold text-white shadow-sm transition-[translate,box-shadow,filter] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-lift hover:brightness-110 active:translate-y-0 active:scale-[.98]">Review and confirm</button>
          : <p className="mt-1 text-xs leading-5 text-muted">No eligible shifts need recalculation.</p>}
      </div>}
      {recalculationUndo && <button type="button" onClick={undoRecalculation} className="mt-3 min-h-11 rounded-full border border-line px-4 text-sm font-bold text-purple-deep hover:bg-tint">Undo recalculation</button>}
      {recalculationMessage && <p role="status" aria-live="polite" className="mt-3 text-sm text-muted">{recalculationMessage}</p>}
    </section>
  </Card>;
}

export default function PaydaySetting() {
  const {
    nextPayday,
    saveNextPayday,
    storageStatus,
    storageReason,
    preferences,
    savePreferences,
    payRateHistory,
    savePayRateEntry,
    shifts,
    payrollPeriods,
    recalculateShifts,
    undoShiftRecalculation,
  } = usePreferences();
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [themeMessage, setThemeMessage] = useState("");
  async function togglePreference(key) {
    const saved = await savePreferences({ ...preferences, [key]: !preferences[key] });
    setPreferenceMessage(saved ? "Preferences saved in this browser." : "This preference could not be saved. Check the storage status below.");
  }

  return <div className="pace-stagger max-w-2xl space-y-5 sm:space-y-6">
    <Card className="relative isolate max-w-2xl overflow-hidden bg-paper p-5 sm:p-7">
      <OrbitArt className="absolute -top-16 -right-20 -z-10 w-52 text-purple/12" />
      <div className="relative flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-tint text-purple"><SlidersHorizontal aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium tracking-tight">Preferences</h2><p className="mt-1 text-sm leading-6 text-muted">Choose how Pace responds as you log progress.</p></div></div>
      <div className="relative mt-5 divide-y divide-line">
        {[["soundEffects", "Sound effects", "Soft tones after saved actions."], ["celebrations", "Celebrations", "A small burst when you reach a milestone."], ["animations", "Animations", "Subtle movement across the app. Reduced motion always takes priority."]].map(([key, label, detail]) => <div key={key} className="flex items-center justify-between gap-4 py-3.5"><div><p className="text-sm font-bold text-ink">{label}</p><p className="mt-0.5 text-xs leading-5 text-muted">{detail}</p></div>        <button type="button" role="switch" aria-checked={preferences[key]} aria-label={label} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} onClick={() => { void togglePreference(key); }} className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200 ease-pace focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-purple disabled:cursor-not-allowed disabled:opacity-50 ${preferences[key] ? "border-purple bg-purple" : "border-line bg-line"}`}><span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-[left,background-color] duration-200 ease-pace ${preferences[key] ? "left-[1.625rem]" : ""}`} /></button></div>)}
      </div>
      {preferenceMessage && <p role="status" className="mt-2 text-sm text-muted">{preferenceMessage}</p>}
    </Card>
    <Card className="relative isolate max-w-2xl overflow-hidden bg-paper p-5 sm:p-7">
      <OrbitArt className="absolute -top-16 -right-20 -z-10 w-52 text-purple/12" />
      <div className="relative"><h2 className="font-display text-2xl font-medium tracking-tight">Theme</h2><p className="mt-1 text-sm leading-6 text-muted">Choose the Light design, a Dark palette, or follow your device setting.</p></div>
      <PaceSelect id="pace-theme" label="Color theme" className="mt-4 max-w-sm" value={preferences.theme} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} onChange={async (value) => {
          const saved = await savePreferences({ ...preferences, theme: value });
          setThemeMessage(saved ? "Theme saved in this browser." : "Theme could not be saved. Existing settings remain unchanged.");
        }} options={[
          { value: "light", label: "Light (current design)" },
          { value: "dark", label: "Dark" },
          { value: "system", label: "System" },
        ]} />
      {themeMessage && <p role="status" className="mt-2 text-sm text-muted">{themeMessage}</p>}
    </Card>
    <PayRateHistorySettings
      history={payRateHistory}
      saveEntry={savePayRateEntry}
      storageStatus={storageStatus}
      shifts={shifts}
      payrollPeriods={payrollPeriods}
      recalculateShifts={recalculateShifts}
      undoShiftRecalculation={undoShiftRecalculation}
    />
    <Card className="relative isolate max-w-2xl overflow-hidden bg-paper p-5 sm:p-7">
      <OrbitArt className="absolute -top-16 -right-20 -z-10 w-52 text-purple/12" />
      <div className="relative flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-tint text-purple"><CalendarDays aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium tracking-tight">14-day payday cycle</h2><p className="mt-1 text-sm leading-6 text-muted">Choose your next payday. Pace repeats it every 14 days from that date and saves it in this browser.</p></div></div>
    <div className="relative mt-6 max-w-sm"><PaceDate id="next-payday" label="Next payday" value={nextPayday} onChange={saveNextPayday} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} /></div>
      <p className="mt-4 text-sm text-muted">{nextPayday ? `Repeats every 14 days from ${formatShiftDate(nextPayday)}.` : "Set your payday"}</p>
      <p className="mt-4 border-t border-line pt-4 text-sm leading-6 text-muted">The dashboard estimate is the total of all unpaid shifts. Payday cutoff dates have not been set.</p>
      {storageStatus === "corrupt" && <p role="alert" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version, so it was left untouched. This setting will not be written until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. The selected date cannot be saved here.</p>}
    </Card>
  </div>;
}
