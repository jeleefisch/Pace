"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatDateKey, getCalendarGrid, parseDateKey, shiftDateBy, shiftDateMonth } from "@/components/ui/pace-control-helpers.mjs";
import { ControlGlyph, PacePopoverSurface, paceControlSelected, paceControlTrigger, usePaceControl, usePacePopover } from "@/components/ui/PaceControlCore";

const weekdays = [["Mon", "Monday"], ["Tue", "Tuesday"], ["Wed", "Wednesday"], ["Thu", "Thursday"], ["Fri", "Friday"], ["Sat", "Saturday"], ["Sun", "Sunday"]];
const monthFormatter = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric" });
const monthShort = new Intl.DateTimeFormat("en-PH", { month: "short" });
const fullDate = new Intl.DateTimeFormat("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const displayDate = new Intl.DateTimeFormat("en-PH", { month: "long", day: "numeric", year: "numeric" });
const getDeviceTodayKey = () => {
  const now = new Date();
  return formatDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12));
};
const subscribeToDeviceDate = () => () => {};
const getServerTodayKey = () => "";
const mondayIndex = (date) => (date.getDay() + 6) % 7;
const sameMonth = (key, year, month) => {
  const parsed = parseDateKey(key);
  return parsed && parsed.getFullYear() === year && parsed.getMonth() === month;
};

export default function PaceDate({ min, max, autoFocus, ...props }) {
  const today = useSyncExternalStore(subscribeToDeviceDate, getDeviceTodayKey, getServerTodayKey);
  const first = min ?? "0001-01-01";
  const last = max ?? "9999-12-31";
  const within = (key) => key >= first && key <= last;
  const clamp = (key) => key < first ? first : key > last ? last : key;
  const control = usePaceControl(props, (value) => {
    if (!value) return props.required ? "Choose a date to continue." : "";
    if (!parseDateKey(value)) return "Choose a valid date.";
    if (min && value < min) return `Choose ${displayDate.format(parseDateKey(min))} or later.`;
    if (max && value > max) return `Choose ${displayDate.format(parseDateKey(max))} or earlier.`;
    return "";
  });
  const { id, value, invalid, trigger } = control;
  const popup = usePacePopover(trigger, true);
  const [cursorOverride, setCursorOverride] = useState(null);
  const cursor = clamp(cursorOverride ?? (parseDateKey(value) ? value : today || "2000-01-01"));
  const [monthMode, setMonthMode] = useState(false);
  const focusNext = useRef(null);
  const date = parseDateKey(cursor) ?? parseDateKey("2000-01-01");
  const year = date.getFullYear();
  const month = date.getMonth();
  const grid = getCalendarGrid(year, month);
  const calendarId = `${id}-calendar`;
  const label = monthMode ? String(year) : monthFormatter.format(date);

  useLayoutEffect(() => {
    if (!popup.open || !focusNext.current || !popup.panel.current) return;
    const target = popup.panel.current.querySelector(focusNext.current === "day" ? "[data-current-day]" : "[data-current-month]");
    focusNext.current = null;
    if (!target) return;
    target.focus({ preventScroll: true });
    const targetBox = target.getBoundingClientRect();
    const panel = popup.panel.current;
    const panelBox = panel.getBoundingClientRect();
    if (targetBox.bottom > panelBox.bottom) panel.scrollBy({ top: targetBox.bottom - panelBox.bottom + 4 });
    if (targetBox.top < panelBox.top) panel.scrollBy({ top: targetBox.top - panelBox.top - 4 });
  }, [cursor, monthMode, popup.open]);

  function openCalendar() {
    focusNext.current = "day";
    setCursorOverride(clamp(parseDateKey(value) ? value : today || "2000-01-01"));
    setMonthMode(false);
    popup.setOpen(true);
  }
  function select(next) { control.choose(next); popup.close(true); }
  function navigate(next, focus = "day") {
    const safe = clamp(next);
    if (safe !== cursor) { focusNext.current = focus; setCursorOverride(safe); }
  }
  function gridKey(event) {
    let next = null;
    switch (event.key) {
      case "ArrowLeft": next = shiftDateBy(date, -1); break;
      case "ArrowRight": next = shiftDateBy(date, 1); break;
      case "ArrowUp": next = shiftDateBy(date, -7); break;
      case "ArrowDown": next = shiftDateBy(date, 7); break;
      case "Home": next = shiftDateBy(date, -mondayIndex(date)); break;
      case "End": next = shiftDateBy(date, 6 - mondayIndex(date)); break;
      case "PageUp": next = shiftDateMonth(date, event.shiftKey ? -12 : -1); break;
      case "PageDown": next = shiftDateMonth(date, event.shiftKey ? 12 : 1); break;
    }
    if (next) { event.preventDefault(); navigate(formatDateKey(next), "day"); }
  }
  function monthWithin(targetYear, targetMonth) {
    const key = `${String(targetYear).padStart(4, "0")}-${String(targetMonth + 1).padStart(2, "0")}`;
    return key >= first.slice(0, 7) && key <= last.slice(0, 7);
  }
  function canMove(direction) {
    const target = shiftDateMonth(date, direction * (monthMode ? 12 : 1));
    return monthMode
      ? target.getFullYear() >= Number(first.slice(0, 4)) && target.getFullYear() <= Number(last.slice(0, 4))
      : monthWithin(target.getFullYear(), target.getMonth());
  }
  function moveMonth(direction) {
    if (!canMove(direction)) return;
    navigate(formatDateKey(shiftDateMonth(date, direction * (monthMode ? 12 : 1))), null);
  }
  function changeMode() {
    focusNext.current = monthMode ? "day" : "month";
    setMonthMode(!monthMode);
  }

  const navClass = "grid size-11 shrink-0 place-items-center rounded-control border border-line bg-surface text-purple transition-colors hover:bg-selection aria-disabled:cursor-not-allowed aria-disabled:bg-paper aria-disabled:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple";
  return <div className={`relative min-w-0 ${props.className ?? ""}`}>
    {control.label}{control.field}
    <button ref={trigger} id={id} type="button" autoFocus={autoFocus} aria-haspopup="dialog" aria-expanded={popup.open} aria-controls={calendarId}
      aria-labelledby={`${id}-label ${id}-value`} aria-required={props.required || undefined} aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined}
      className={`${paceControlTrigger} ${invalid ? "border-[#ab5265]" : popup.open ? "border-purple bg-tint" : "border-[#b7a9c7] bg-surface"} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple`}
      disabled={props.disabled} onClick={() => popup.open ? popup.close(true) : openCalendar()}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") { event.preventDefault(); if (popup.open) popup.panel.current?.querySelector("[data-current-day], [data-current-month]")?.focus(); else openCalendar(); }
        if (event.key === "Escape" && popup.open) { event.preventDefault(); event.stopPropagation(); popup.close(true); }
      }}>
      <span id={`${id}-value`} className={parseDateKey(value) ? "" : "text-muted"}>{parseDateKey(value) ? displayDate.format(parseDateKey(value)) : "Choose a date"}</span>
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-tint text-purple"><ControlGlyph name="calendar" size={16} /></span>
    </button>
    {control.message}
    <PacePopoverSurface panel={popup.panel} id={calendarId} labelId={`${id}-label`} kind="dialog" onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); popup.close(true); }
    }}>
      <div>
        <div className="flex items-center justify-between gap-1.5 border-b border-line bg-linear-to-br from-tint via-surface to-blue-tint px-3 py-2.5">
          <button type="button" aria-label={monthMode ? "Previous year" : "Previous month"} aria-disabled={!canMove(-1)} className={navClass} onClick={() => moveMonth(-1)}><ControlGlyph name="left" /></button>
          <button type="button" aria-label={`${label}; ${monthMode ? "show dates" : "choose month and year"}`} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-control px-1.5 text-center font-display text-[1.45rem] leading-tight font-medium tracking-tight hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple" onClick={changeMode}>
            <span id={`${id}-month`} aria-live="polite">{label}</span><ControlGlyph name="down" size={14} />
          </button>
          <button type="button" aria-label={monthMode ? "Next year" : "Next month"} aria-disabled={!canMove(1)} className={navClass} onClick={() => moveMonth(1)}><ControlGlyph name="right" /></button>
        </div>
        {monthMode ? <div key={year} role="group" aria-label={`Months in ${year}`} className="grid grid-cols-3 gap-1 p-2 motion-safe:animate-pace-reveal">
          {Array.from({ length: 12 }, (_, index) => {
            const choice = new Date(0);
            choice.setHours(12, 0, 0, 0);
            choice.setFullYear(year, index, 1);
            const current = index === month;
            return <button key={index} type="button" data-current-month={current ? "" : undefined} aria-label={monthFormatter.format(choice)} disabled={!monthWithin(year, index)}
              className={`min-h-11 rounded-control text-sm font-bold transition-colors enabled:hover:bg-tint disabled:cursor-not-allowed disabled:text-muted ${current ? paceControlSelected : ""} focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-purple`}
              onClick={() => { focusNext.current = "day"; setCursorOverride(clamp(formatDateKey(choice))); setMonthMode(false); }}>{monthShort.format(choice)}</button>;
          })}
        </div> : <div key={`${year}-${month}`} role="grid" aria-labelledby={`${id}-month`} className="px-0.5 py-1.5 motion-safe:animate-pace-reveal">
          <div role="row" className="grid grid-cols-7">{weekdays.map(([short, full]) => <span key={short} role="columnheader" aria-label={full} className="py-2 text-center text-xs font-bold text-muted">{short}</span>)}</div>
          {Array.from({ length: 6 }, (_, week) => <div role="row" key={week} className="grid grid-cols-7">
            {grid.slice(week * 7, week * 7 + 7).map((key) => {
              const day = parseDateKey(key);
              const inMonth = sameMonth(key, year, month);
              const allowed = inMonth && within(key);
              const current = key === cursor;
              const selected = inMonth && key === value;
              return <div key={key} role="gridcell" aria-selected={selected} aria-disabled={!allowed || undefined}>
                <button type="button" data-current-day={current ? "" : undefined} disabled={!allowed} tabIndex={current ? 0 : -1}
                  aria-label={fullDate.format(day)} aria-current={key === today ? "date" : undefined}
                  onKeyDown={gridKey} onClick={() => select(key)}
                  className="group grid min-h-11 w-full place-items-center rounded-control text-sm font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-purple disabled:cursor-not-allowed">
                  <span className={`relative grid size-9 place-items-center rounded-[12px] transition-colors duration-150 ${selected ? paceControlSelected : allowed ? "group-hover:bg-tint" : "text-muted"} ${!inMonth ? "bg-paper" : ""}`}>
                    {day.getDate()}{key === today && <span aria-hidden="true" className="absolute bottom-0.5 size-1 rounded-full bg-accent" />}
                  </span>
                </button>
              </div>;
            })}
          </div>)}
        </div>}
        <div className="flex items-center justify-between gap-2 border-t border-line bg-paper/70 px-3 py-1.5">
          <button type="button" onClick={() => within(today) && select(today)} disabled={!within(today)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-sm font-bold text-purple enabled:hover:bg-tint disabled:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple"><ControlGlyph name="calendar" size={15} />Today</button>
          <div className="flex gap-1.5">
            {!props.required && value && <button type="button" onClick={() => select("")} className="min-h-11 rounded-full px-2.5 text-sm font-bold text-purple hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple">Clear</button>}
            <button type="button" onClick={() => popup.close(true)} className="min-h-11 rounded-full border border-line px-3 text-sm font-bold text-purple-deep hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple">Close</button>
          </div>
        </div>
      </div>
    </PacePopoverSurface>
  </div>;
}
