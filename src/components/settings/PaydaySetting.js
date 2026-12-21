"use client";

import { CalendarDays, SlidersHorizontal, WalletCards } from "lucide-react";
import { useState } from "react";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { PAY_RATES } from "@/config/pay-rates";
import { formatMoney, formatShiftDate } from "@/lib/dashboard-data";
import Card from "@/components/ui/Card";
import DatePickerField from "@/components/ui/DatePickerField";
import OrbitArt from "@/components/ui/OrbitArt";

export default function PaydaySetting() {
  const { nextPayday, saveNextPayday, storageStatus, storageReason, preferences, savePreferences } = usePreferences();
  const [preferenceMessage, setPreferenceMessage] = useState("");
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
      <OrbitArt className="absolute -top-20 -right-24 -z-10 w-64 text-blue/15" />
      <div className="relative flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-tint text-blue-ink"><WalletCards aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium">Pay rates</h2><p className="mt-1 text-sm leading-6 text-muted">Applied rates are saved with each shift.</p></div></div>
      <dl className="relative mt-5 divide-y divide-line rounded-panel border border-line bg-surface/80 px-4">
        {[["Day shift · 8 hours", formatMoney(PAY_RATES.day)], ["Night shift · 8 hours", formatMoney(PAY_RATES.night)], ["Day overtime", formatMoney(PAY_RATES.dayOvertime) + " / hour"]].map(([label, value]) => <div key={label} className="flex items-center justify-between gap-4 py-3 text-sm"><dt className="text-muted">{label}</dt><dd className="font-mono font-medium text-ink">{value}</dd></div>)}
        <div aria-disabled="true" className="flex items-center justify-between gap-4 py-3 text-sm opacity-55"><dt className="text-muted">Night overtime</dt><dd className="font-bold text-muted">Rate not confirmed yet</dd></div>
      </dl>
    </Card>
    <Card className="relative isolate max-w-2xl overflow-hidden p-5 sm:p-7">
      <OrbitArt className="absolute -top-20 -right-24 -z-10 w-64 text-purple/10" />
      <div className="relative flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple"><CalendarDays aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium">Payday schedule</h2><p className="mt-1 text-sm leading-6 text-muted">Choose your next payday. Pace repeats it every 14 days from that date and saves it in this browser.</p></div></div>
      <div className="mt-6 max-w-sm"><DatePickerField id="next-payday" label="Next payday" value={nextPayday} onChange={saveNextPayday} disabled={storageStatus === "loading" || storageStatus === "corrupt" || storageStatus === "unavailable"} /></div>
      <p className="mt-4 text-sm text-muted">{nextPayday ? `Repeats every 14 days from ${formatShiftDate(nextPayday)}.` : "Set your payday"}</p>
      <p className="mt-4 border-t border-line pt-4 text-sm leading-6 text-muted">The dashboard estimate is the total of all unpaid shifts. Payday cutoff dates have not been set.</p>
      {storageStatus === "corrupt" && <p role="alert" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version, so it was left untouched. This setting will not be written until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. The selected date cannot be saved here.</p>}
    </Card>
  </div>;
}
