"use client";

import { CalendarDays, SlidersHorizontal, WalletCards } from "lucide-react";
import { useState } from "react";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { formatMoney, formatShiftDate } from "@/lib/dashboard-data";
import { addPayRateHistoryEntry } from "@/lib/pay-rate-history.mjs";
import Card from "@/components/ui/Card";
import DatePickerField from "@/components/ui/DatePickerField";
import OrbitArt from "@/components/ui/OrbitArt";

function PayRateHistorySettings({ history, saveEntry, storageStatus }) {
  const latest = history[history.length - 1];
  const [effectiveDate, setEffectiveDate] = useState("");
  const [draft, setDraft] = useState({ day: "", night: "", dayOvertime: "" });
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    const entry = {
      effectiveDate,
      day: Number(draft.day || latest.day),
      night: Number(draft.night || latest.night),
      dayOvertime: Number(draft.dayOvertime || latest.dayOvertime),
    };
    if (!addPayRateHistoryEntry(history, entry)) {
      setMessage("Enter a valid effective date and positive rates with no more than two decimal places.");
      return;
    }
    if (!await saveEntry(entry)) {
      setMessage("Rate history could not be saved. Existing rates and saved shifts were left unchanged.");
      return;
    }
    setEffectiveDate("");
    setDraft({ day: "", night: "", dayOvertime: "" });
    setMessage("Effective rates saved. Previously saved shifts keep their applied rates.");
  }

  return <Card className="relative isolate max-w-2xl overflow-hidden p-5 sm:p-7">
    <OrbitArt className="absolute -top-20 -right-24 -z-10 w-64 text-blue/15" />
    <div className="relative flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-tint text-blue-ink"><WalletCards aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium">Pay rate history</h2><p className="mt-1 text-sm leading-6 text-muted">Each entry applies from its effective date until the next entry. Saved shifts never change.</p></div></div>
    <dl className="relative mt-5 divide-y divide-line rounded-panel border border-line bg-surface/80 px-4">
      {[...history].reverse().map((entry) => <div key={entry.effectiveDate} className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_auto] sm:items-center"><dt className="font-semibold">{formatShiftDate(entry.effectiveDate)} onward</dt><dd className="grid grid-cols-3 gap-x-3 text-right font-mono text-xs sm:text-sm"><span>Day {formatMoney(entry.day)}</span><span>Night {formatMoney(entry.night)}</span><span>Day OT {formatMoney(entry.dayOvertime)}</span></dd></div>)}
      <div aria-disabled="true" className="flex items-center justify-between gap-4 py-3 text-sm opacity-75"><dt className="text-muted">Night overtime</dt><dd className="font-bold text-muted">Rate not confirmed yet</dd></div>
    </dl>
    <form onSubmit={submit} className="relative mt-5 space-y-3">
      <h3 className="text-sm font-bold">Add an effective rate set</h3>
      <DatePickerField id="pay-rate-effective-date" label="Effective date" value={effectiveDate} required onChange={(value) => { setEffectiveDate(value); setMessage(""); }} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} />
      <div className="grid gap-3 min-[420px]:grid-cols-3">
        {[
          ["day", "Day shift rate"],
          ["night", "Night shift rate"],
          ["dayOvertime", "Day OT rate / hour"],
        ].map(([key, label]) => <label key={key} className="grid gap-1 text-xs font-bold">{label}
          <input type="number" min="0.01" max="100000000" step="0.01" inputMode="decimal" placeholder={formatMoney(latest[key])} value={draft[key]} onChange={(event) => { setDraft((current) => ({ ...current, [key]: event.target.value })); setMessage(""); }} className="min-h-10 min-w-0 rounded-control border border-line bg-surface px-2 text-sm font-normal" disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} />
        </label>)}
      </div>
      <p className="text-xs leading-5 text-muted">Blank rate fields keep the latest confirmed value. Night OT remains disabled because its rate is not confirmed.</p>
      <button type="submit" disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} className="min-h-11 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep disabled:opacity-50">Save effective rates</button>
      {message && <p role="status" aria-live="polite" className="text-sm text-muted">{message}</p>}
    </form>
  </Card>;
}

export default function PaydaySetting() {
  const { nextPayday, saveNextPayday, storageStatus, storageReason, preferences, savePreferences, payRateHistory, savePayRateEntry } = usePreferences();
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [themeMessage, setThemeMessage] = useState("");
  async function togglePreference(key) {
    const saved = await savePreferences({ ...preferences, [key]: !preferences[key] });
    setPreferenceMessage(saved ? "Preferences saved in this browser." : "This preference could not be saved. Check the storage status below.");
  }

  return <div className="pace-stagger space-y-5 sm:space-y-6">
    <Card className="relative isolate max-w-2xl overflow-hidden p-5 sm:p-7">
      <OrbitArt className="absolute -top-20 -right-24 -z-10 w-64 text-purple/10" />
      <div className="relative flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple"><SlidersHorizontal aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium">Preferences</h2><p className="mt-1 text-sm leading-6 text-muted">Choose how Pace responds as you log progress.</p></div></div>
      <div className="mt-5 divide-y divide-line">
        {[["soundEffects", "Sound effects", "Soft tones after saved actions."], ["celebrations", "Celebrations", "A small burst when you reach a milestone."], ["animations", "Animations", "Subtle movement across the app. Reduced motion always takes priority."]].map(([key, label, detail]) => <div key={key} className="flex items-center justify-between gap-4 py-3.5"><div><p className="text-sm font-bold text-ink">{label}</p><p className="mt-0.5 text-xs leading-5 text-muted">{detail}</p></div>        <button type="button" role="switch" aria-checked={preferences[key]} aria-label={label} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} onClick={() => { void togglePreference(key); }} className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200 ease-pace focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-purple disabled:cursor-not-allowed disabled:opacity-50 ${preferences[key] ? "border-purple bg-purple" : "border-line bg-line"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-pace ${preferences[key] ? "translate-x-[1.4rem]" : "translate-x-0.5"}`} /></button></div>)}
      </div>
      {preferenceMessage && <p role="status" className="mt-2 text-sm text-muted">{preferenceMessage}</p>}
    </Card>
    <Card className="relative isolate max-w-2xl overflow-hidden p-5 sm:p-7">
      <OrbitArt className="absolute -top-20 -right-24 -z-10 w-64 text-purple/10" />
      <div className="relative"><h2 className="font-display text-2xl font-medium">Theme</h2><p className="mt-1 text-sm leading-6 text-muted">Choose the Light design, a Dark palette, or follow your device setting.</p></div>
      <label htmlFor="pace-theme" className="mt-4 grid max-w-sm gap-1.5 text-sm font-bold">Color theme
        <select id="pace-theme" value={preferences.theme} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} onChange={async (event) => {
          const saved = await savePreferences({ ...preferences, theme: event.target.value });
          setThemeMessage(saved ? "Theme saved in this browser." : "Theme could not be saved. Existing settings remain unchanged.");
        }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal text-ink">
          <option value="light">Light (current design)</option>
          <option value="dark">Dark</option>
          <option value="system">System</option>
        </select>
      </label>
      {themeMessage && <p role="status" className="mt-2 text-sm text-muted">{themeMessage}</p>}
    </Card>
    <PayRateHistorySettings history={payRateHistory} saveEntry={savePayRateEntry} storageStatus={storageStatus} />
    <Card className="relative isolate max-w-2xl overflow-hidden p-5 sm:p-7">
      <OrbitArt className="absolute -top-20 -right-24 -z-10 w-64 text-purple/10" />
      <div className="relative flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple"><CalendarDays aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium">14-day payday cycle</h2><p className="mt-1 text-sm leading-6 text-muted">Choose your next payday. Pace repeats it every 14 days from that date and saves it in this browser.</p></div></div>
      <div className="mt-6 max-w-sm"><DatePickerField id="next-payday" label="Next payday" value={nextPayday} onChange={saveNextPayday} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} /></div>
      <p className="mt-4 text-sm text-muted">{nextPayday ? `Repeats every 14 days from ${formatShiftDate(nextPayday)}.` : "Set your payday"}</p>
      <p className="mt-4 border-t border-line pt-4 text-sm leading-6 text-muted">The dashboard estimate is the total of all unpaid shifts. Payday cutoff dates have not been set.</p>
      {storageStatus === "corrupt" && <p role="alert" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version, so it was left untouched. This setting will not be written until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. The selected date cannot be saved here.</p>}
    </Card>
  </div>;
}
