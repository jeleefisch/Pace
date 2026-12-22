"use client";

import { useEffect, useRef, useState } from "react";
import { Gift, Info } from "lucide-react";
import { usePaceData } from "@/components/data/PaceDataProvider";
import { PAY_RATES } from "@/config/pay-rates";
import { formatMoney } from "@/lib/dashboard-data";
import PaceSelect from "@/components/ui/PaceSelect";
import {
  calculateThirteenthMonthBreakdown,
  getShiftsForYear,
  getThirteenthMonthYears,
  roundMoney,
} from "@/lib/pace-calculations.mjs";
import Card from "@/components/ui/Card";
import OrbitArt from "@/components/ui/OrbitArt";

function PriorPayField({ value, year, onSave }) {
  const [draft, setDraft] = useState(String(value));
  const [message, setMessage] = useState("");
  const saving = useRef(false);

  async function submit(event) {
    event.preventDefault();
    const amount = Number(draft);
    if (saving.current) return;
    if (!draft.trim() || !Number.isFinite(amount) || amount < 0 || amount > 100_000_000) {
      setMessage("Enter an amount from 0 to PHP 100,000,000.");
      return;
    }
    saving.current = true;
    if (await onSave(roundMoney(amount))) setMessage(`Saved for ${year}.`);
    else setMessage("This amount could not be saved.");
    saving.current = false;
  }

  return <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
    <label htmlFor="prior-basic-pay" className="grid gap-1.5 text-sm font-bold">Basic pay earned before using Pace in {year}
      <input id="prior-basic-pay" type="number" min="0" max="100000000" step="0.01" inputMode="decimal" value={draft} onChange={(event) => { setDraft(event.target.value); setMessage(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
      <span className="text-xs font-normal leading-5 text-muted">Enter basic pay only. Leave at 0 if you have no earlier amount to add.</span>
    </label>
    <button type="submit" className="min-h-11 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep">Save amount</button>
    <p role="status" aria-live="polite" className="text-sm text-purple-deep sm:col-span-2">{message}</p>
  </form>;
}

export default function ThirteenthMonthEstimate() {
  const { shifts, thirteenthMonthPriorPayByYear, saveThirteenthMonthPriorPay, storageStatus } = usePaceData();
  const [year, setYear] = useState(null);

  useEffect(() => {
    // The calendar year is device-local and read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setYear(new Date().getFullYear());
  }, []);

  if (year === null || storageStatus === "loading") return <Card className="h-64 animate-pulse bg-surface" aria-label="Loading 13th month estimate" />;

  const years = getThirteenthMonthYears(shifts, thirteenthMonthPriorPayByYear, year);
  const yearShifts = getShiftsForYear(shifts, year);
  const hasPriorPayForYear = Object.hasOwn(thirteenthMonthPriorPayByYear, String(year));
  const priorPayForYear = thirteenthMonthPriorPayByYear[String(year)] ?? 0;
  const breakdown = calculateThirteenthMonthBreakdown(yearShifts, year, priorPayForYear);
  const monthNames = new Intl.DateTimeFormat("en-PH", { month: "long", timeZone: "UTC" });

  return (
    <div className="pace-stagger mx-auto max-w-3xl space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new estimates cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      <Card className="overflow-hidden bg-paper">
        <div className="relative isolate overflow-hidden bg-pace-velvet p-6 text-white sm:p-8">
          <OrbitArt className="absolute -right-12 -bottom-16 -z-10 w-[min(80%,19rem)] text-[#e0d5f6]/40 motion-safe:animate-pace-orbit" />
          <p className="flex items-center gap-2 text-sm font-bold text-white/85"><Gift aria-hidden="true" size={18} />13th Month Estimate · {year}</p>
          <p className="mt-3 break-words font-display text-[clamp(2.5rem,5vw,3.5rem)] leading-none font-medium tracking-tight tabular-nums">{formatMoney(breakdown.estimate)}</p>
          <p className="mt-2 text-sm leading-6 text-white/80">Estimate from basic pay recorded for the selected calendar year.</p>
        </div>
        <div className="space-y-5 p-5 sm:p-7">
          <div className="rounded-control border border-line bg-(image:--pace-pearl) p-4">
            <PaceSelect id="thirteenth-month-year" label="Estimate year" className="max-w-48" value={String(year)} onChange={(value) => setYear(Number(value))} options={years.map((optionYear) => ({ value: String(optionYear), label: String(optionYear) }))} />
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-control border border-line bg-pace-mist p-4"><dt className="text-sm font-bold text-muted">Pace shifts this year</dt><dd className="mt-1 break-words font-display text-2xl font-medium tabular-nums">{yearShifts.length} · {formatMoney(breakdown.totalBasicPay - priorPayForYear)}</dd><p className="mt-1 text-xs leading-5 text-muted">Paid and unpaid shifts · saved basic pay on each shift</p></div>
            <div className="rounded-control border border-line bg-pace-mist-blue p-4"><dt className="text-sm font-bold text-muted">Basic pay from before Pace</dt><dd className="mt-1 break-words font-display text-2xl font-medium tabular-nums">{formatMoney(priorPayForYear)}</dd><p className="mt-1 text-xs leading-5 text-muted">{hasPriorPayForYear ? `Recorded for ${year}.` : `Not recorded for ${year}; optional.`}</p></div>
          </dl>
          <section aria-labelledby="thirteenth-month-breakdown" className="rounded-panel border border-line bg-surface p-4 sm:p-5">
            <h3 id="thirteenth-month-breakdown" className="font-display text-lg font-medium">Monthly 13th-month contribution</h3>
            <ul className="mt-3 divide-y divide-line/80">
              {breakdown.monthlyContributions.map(({ month, shiftCount, contribution }) => (
                <li key={month} className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="font-semibold">{monthNames.format(new Date(Date.UTC(year, month - 1, 1)))}</span>
                  <span className="text-right tabular-nums text-muted">{shiftCount} {shiftCount === 1 ? "shift" : "shifts"} · <span className="font-semibold text-ink">{formatMoney(contribution)}</span></span>
                </li>
              ))}
              <li className="py-2 text-sm font-semibold">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span>Pre-Pace basic pay</span>
                  <span className="text-right tabular-nums">{formatMoney(breakdown.prePaceBasicPay)}</span>
                </div>
                <p className="mt-1 text-right text-xs font-normal text-muted">13th-month contribution · {formatMoney(breakdown.prePaceContribution)}</p>
              </li>
            </ul>
            <p className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm font-bold"><span>Total contribution ·</span><span className="font-display text-lg tabular-nums">{formatMoney(breakdown.contributionTotal)}</span></p>
          </section>
          <p className="text-sm font-semibold leading-6">Calculation: (saved basic pay per shift + pre-Pace basic pay for {year}) ÷ 12.</p>
          <div className="rounded-panel border border-line bg-(image:--pace-mist-blue) p-4 sm:p-5"><PriorPayField key={`${year}-${priorPayForYear}`} value={priorPayForYear} year={year} onSave={(amount) => saveThirteenthMonthPriorPay(amount, year)} /></div>
          <p className="flex items-start gap-2 border-t border-line pt-4 text-sm leading-6 text-muted"><Info aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-purple" />This is an estimate and may differ from company policy. Basic pay is PHP {PAY_RATES.thirteenthMonthBasicBeforeEffectiveDate} per shift before Dec 1, 2026 and PHP {PAY_RATES.thirteenthMonthBasicPerShift} per shift from that date, for both day and night. Night differential and overtime are excluded. This estimate is not added to Pondo.</p>
        </div>
      </Card>
    </div>
  );
}
