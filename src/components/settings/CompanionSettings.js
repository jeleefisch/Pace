"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import Card from "@/components/ui/Card";
import { usePreferences } from "@/lib/hooks/usePreferences";
import { normalizeCompanionPreferences } from "@/lib/pace-companion.mjs";
import PaceSelect from "@/components/ui/PaceSelect";

export default function CompanionSettings() {
  const { preferences, savePreferences, storageStatus } = usePreferences();
  const companion = normalizeCompanionPreferences(preferences.companion);
  const [message, setMessage] = useState("");
  const disabled = ["loading", "corrupt", "unavailable"].includes(storageStatus);

  async function save(next) {
    const saved = await savePreferences({ ...preferences, companion: normalizeCompanionPreferences(next) });
    setMessage(saved ? "Pace Companion settings saved." : "These settings could not be saved. Existing data is unchanged.");
  }

  function toggle(key) {
    void save({ ...companion, [key]: !companion[key] });
  }

  return <Card className="relative isolate max-w-2xl overflow-hidden bg-paper p-5 sm:p-7">
    <div className="relative flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-tint text-purple"><Sparkles aria-hidden="true" size={18} /></span><div><h2 className="font-display text-2xl font-medium tracking-tight">Pace Companion</h2><p className="mt-1 text-sm leading-6 text-muted">Personal greetings and progress observations, generated locally from your Pace records.</p></div></div>
    <div className="relative mt-5 divide-y divide-line">
      {[["greetings", "Personalized greetings", "Contextual messages based on your time, shifts, payday, and goals."], ["insights", "Progress insights", "Small observations about work, earnings, consistency, and savings."]].map(([key, label, detail]) => <div key={key} className="flex items-center justify-between gap-4 py-3.5"><div><p className="text-sm font-bold">{label}</p><p className="mt-0.5 text-xs leading-5 text-muted">{detail}</p></div><button type="button" role="switch" aria-checked={companion[key]} aria-label={label} disabled={disabled} onClick={() => toggle(key)} className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200 ease-pace focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-purple disabled:cursor-not-allowed disabled:opacity-50 ${companion[key] ? "border-purple bg-purple" : "border-line bg-line"}`}><span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-[left,background-color] duration-200 ease-pace ${companion[key] ? "left-[1.625rem]" : ""}`} /></button></div>)}
    </div>
    <PaceSelect id="pace-companion-style" label="Greeting style" className="relative mt-4 max-w-sm" value={companion.greetingStyle} disabled={disabled} onChange={(value) => { void save({ ...companion, greetingStyle: value }); }} options={[{ value: "friendly", label: "Friendly" }, { value: "minimal", label: "Minimal" }, { value: "motivational", label: "Motivational" }]} />
    <label className="relative mt-4 grid max-w-sm gap-1.5 text-sm font-bold" htmlFor="pace-companion-name">Display name <span className="text-xs font-normal text-muted">Optional</span><input id="pace-companion-name" maxLength={40} defaultValue={companion.displayName} onBlur={(event) => { void save({ ...companion, displayName: event.target.value }); }} disabled={disabled} placeholder="e.g. Alex" className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" /></label>
    <label className="relative mt-4 grid gap-1.5 text-sm font-bold" htmlFor="pace-companion-message">Personal message <span className="text-xs font-normal text-muted">Optional · replaces the secondary greeting</span><textarea id="pace-companion-message" maxLength={120} rows={2} defaultValue={companion.customMessage} onBlur={(event) => { void save({ ...companion, customMessage: event.target.value }); }} disabled={disabled} placeholder="Ready for another productive day?" className="rounded-control border border-line bg-surface px-3 py-2.5 font-normal leading-5" /></label>
    {message && <p role="status" aria-live="polite" className="relative mt-3 text-sm text-muted">{message}</p>}
  </Card>;
}
