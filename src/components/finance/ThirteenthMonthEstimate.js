"use client";

import { useEffect, useRef, useState } from "react";
import { Gift, Info } from "lucide-react";
import { usePaceData } from "@/components/data/PaceDataProvider";
import { PAY_RATES } from "@/config/pay-rates";
import { formatMoney } from "@/lib/dashboard-data";
import {
  calculateThirteenthMonth,
  calculateThirteenthMonthBasicPay,
  getShiftsForYear,
  roundMoney,
} from "@/lib/pace-calculations.mjs";
import Card from "@/components/ui/Card";
import OrbitArt from "@/components/ui/OrbitArt";

function PriorPayField({ value, onSave }) {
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
    if (await onSave(roundMoney(amount))) setMessage("Saved for this calendar year.");
    else setMessage("This amount could not be saved.");
    saving.current = false;
  }

  return <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
    <label htmlFor="prior-basic-pay" className="grid gap-1.5 text-sm font-bold">Basic pay earned before using Pace this year
      <input id="prior-basic-pay" type="number" min="0" max="100000000" step="0.01" inputMode="decimal" value={draft} onChange={(event) => { setDraft(event.target.value); setMessage(""); }} className="min-h-11 rounded-control border border-line bg-surface px-3 font-normal" />
      <span className="text-xs font-normal leading-5 text-muted">Enter basic pay only. Leave at 0 if you have no earlier amount to add.</span>
    </label>
    <button type="submit" className="min-h-11 rounded-full bg-accent px-5 text-sm font-bold text-white hover:bg-purple-deep">Save amount</button>
    <p role="status" aria-live="polite" className="text-sm text-purple-deep sm:col-span-2">{message}</p>
  </form>;
}

export default function ThirteenthMonthEstimate() {
  const { shifts, thirteenthMonthPriorPay, thirteenthMonthPriorPayYear, saveThirteenthMonthPriorPay, storageStatus } = usePaceData();
  const [year, setYear] = useState(null);

  useEffect(() => {
    // The calendar year is device-local and read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setYear(new Date().getFullYear());
  }, []);

  if (year === null || storageStatus === "loading") return <Card className="h-64 animate-pulse bg-surface" aria-label="Loading 13th month estimate" />;

  const yearShifts = getShiftsForYear(shifts, year);
  const hasPriorPayForYear = thirteenthMonthPriorPayYear === year;
  const priorPayForYear = hasPriorPayForYear ? thirteenthMonthPriorPay : 0;
  const shiftBasicPay = calculateThirteenthMonthBasicPay(yearShifts);
  // Pace's estimate rule: configured basic pay per current-year shift plus prior basic pay, divided by 12; differential and OT are excluded.
  const estimate = calculateThirteenthMonth(yearShifts, year, priorPayForYear);

  return (
    <div className="pace-stagger mx-auto max-w-3xl space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new estimates cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      <Card className="overflow-hidden">
        <div className="relative isolate overflow-hidden bg-[linear-gradient(130deg,#392d54_4%,#514170_62%,#4b557d_100%)] p-6 text-white sm:p-8">
          <OrbitArt className="absolute -right-8 -bottom-14 -z-10 w-[min(75%,20rem)] text-[#c7b9ec]/35" />
          <p className="flex items-center gap-2 text-sm font-bold text-white/80"><Gift aria-hidden="true" size={18} />13th Month Estimate · {year}</p>
          <p className="mt-3 font-display text-5xl font-medium tracking-tight tabular-nums">{formatMoney(estimate)}</p>
          <p className="mt-2 text-sm text-white/80">Estimate from basic pay recorded for this calendar year.</p>
        </div>
        <div className="p-5 sm:p-7">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-control border border-line bg-paper p-4"><dt className="text-sm font-bold text-muted">Pace shifts this year</dt><dd className="mt-1 font-display text-2xl font-medium">{yearShifts.length} · {formatMoney(shiftBasicPay)}</dd><p className="mt-1 text-xs text-muted">Paid and unpaid shifts · PHP {PAY_RATES.thirteenthMonthBasicPerShift} basic pay each</p></div>
            <div className="rounded-control border border-line bg-paper p-4"><dt className="text-sm font-bold text-muted">Basic pay from before Pace</dt><dd className="mt-1 font-display text-2xl font-medium">{formatMoney(priorPayForYear)}</dd><p className="mt-1 text-xs text-muted">{hasPriorPayForYear ? `Recorded for ${year}.` : `Not recorded for ${year}; optional.`}</p></div>
          </dl>
          <p className="mt-4 text-sm font-semibold">Calculation: (basic pay from this year’s shifts + earlier basic pay) ÷ 12.</p>
          <PriorPayField key={`${year}-${priorPayForYear}`} value={priorPayForYear} onSave={(amount) => saveThirteenthMonthPriorPay(amount, year)} />
          <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-sm leading-6 text-muted"><Info aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-purple" />This is an estimate and may differ from company policy. Basic pay is PHP {PAY_RATES.thirteenthMonthBasicPerShift} per shift for both day and night. Night differential and overtime are excluded. This estimate is not added to Pondo.</p>
        </div>
      </Card>
    </div>
  );
}
