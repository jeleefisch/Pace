"use client";

import { useRef } from "react";
import { CalendarDays } from "lucide-react";
import { formatShiftDate } from "@/lib/dashboard-data";

export default function DatePickerField({ id, label, value, onChange, required = false, disabled = false }) {
  const input = useRef(null);

  function openPicker() {
    try {
      if (typeof input.current?.showPicker === "function") input.current.showPicker();
      else input.current?.click();
    } catch {
      input.current?.click();
    }
  }

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <div className="relative">
        <button type="button" disabled={disabled} onClick={openPicker} aria-label={`${label}: ${value ? formatShiftDate(value) : "Choose a date"}`} className="flex min-h-12 w-full items-center justify-between rounded-control border border-line bg-surface px-3 text-left text-sm font-medium text-ink hover:bg-tint disabled:cursor-wait disabled:opacity-60">
          <span>{value ? formatShiftDate(value) : "Choose a date"}</span>
          <CalendarDays aria-hidden="true" size={17} className="text-purple" />
        </button>
        <input
          ref={input}
          id={id}
          type="date"
          value={value}
          aria-required={required || undefined}
          aria-label={label}
          tabIndex={-1}
          onChange={(event) => onChange(event.target.value)}
          className="pointer-events-none absolute size-px opacity-0"
        />
      </div>
    </div>
  );
}
