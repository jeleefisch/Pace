"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export const paceControlTrigger = "flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-control border px-3 py-2 text-left text-sm font-semibold text-purple-deep transition duration-200 ease-pace enabled:hover:border-purple/55 enabled:hover:bg-tint disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted";
export const paceControlSelected = "bg-(image:--pace-active) font-extrabold text-purple-deep";

const glyphPaths = {
  down: "m7 10 5 5 5-5",
  left: "m14 7-5 5 5 5",
  right: "m10 7 5 5-5 5",
  calendar: "M7 3v4m10-4v4M4 10h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm3 9h.01m3 0h.01m3 0h.01m-6 3h.01m3 0h.01",
  check: "m5 12 4 4 10-10",
};

export function ControlGlyph({ name, size = 17 }) {
  return <svg aria-hidden="true" className="shrink-0" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={glyphPaths[name]} /></svg>;
}

export function usePaceControl(props, validate) {
  const { defaultValue, name, onChange } = props;
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const controlled = props.value !== undefined;
  const [local, setLocal] = useState(defaultValue ?? "");
  const [checked, setChecked] = useState(false);
  const input = useRef(null);
  const trigger = useRef(null);
  const value = controlled ? (props.value ?? "") : local;
  const error = validate(String(value));
  const invalid = checked && Boolean(error);

  useLayoutEffect(() => { if (input.current) input.current.setCustomValidity(error); }, [error]);
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return undefined;
    function reset() {
      const next = defaultValue ?? "";
      setLocal(next);
      setChecked(false);
      onChange?.(next);
    }
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [defaultValue, name, onChange]);

  const field = <input
    ref={input}
    type="text"
    data-pace-validation=""
    aria-hidden="true"
    tabIndex={-1}
    autoComplete="off"
    className="pointer-events-none absolute size-px opacity-0"
    name={name || undefined}
    value={value}
    onChange={() => {}}
    disabled={props.disabled}
    onInvalid={(event) => {
      event.preventDefault();
      setChecked(true);
      const first = event.currentTarget.form?.querySelector("input:invalid,textarea:invalid,select:invalid");
      if (first === event.currentTarget) trigger.current?.focus();
    }}
  />;

  return {
    id,
    input,
    trigger,
    field,
    value,
    invalid,
    label: <label id={`${id}-label`} htmlFor={id} className={props.hideLabel ? "sr-only" : "mb-1.5 block text-sm font-bold text-ink"}>{props.label}</label>,
    message: invalid ? <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm font-semibold text-[#9b2f46]">{error}</p> : null,
    choose(next) {
      if (!controlled) setLocal(next);
      setChecked(true);
      onChange?.(next);
    },
  };
}

export function usePacePopover(trigger, calendar = false) {
  const [open, setOpen] = useState(false);
  const panel = useRef(null);

  useLayoutEffect(() => {
    const element = panel.current;
    const anchor = trigger.current;
    if (!element || !anchor) return undefined;
    const native = typeof element.showPopover === "function";
    if (!open) {
      if (native && element.matches(":popover-open")) element.hidePopover();
      else delete element.dataset.fallbackOpen;
      return undefined;
    }
    if (native && !element.matches(":popover-open")) element.showPopover();
    if (!native) element.dataset.fallbackOpen = "";

    const viewport = window.visualViewport;
    function place() {
      if (!element || !anchor) return;
      const bounds = anchor.getBoundingClientRect();
      const viewWidth = viewport?.width ?? document.documentElement.clientWidth;
      const viewHeight = viewport?.height ?? window.innerHeight;
      const leftEdge = viewport?.offsetLeft ?? 0;
      const topEdge = viewport?.offsetTop ?? 0;
      const margin = viewWidth < 360 ? 4 : 12;
      const gap = 7;
      if (bounds.bottom < topEdge || bounds.top > topEdge + viewHeight) { setOpen(false); return; }
      const width = Math.max(0, Math.min(viewWidth - margin * 2, calendar ? 344 : Math.max(188, Math.min(560, bounds.width))));
      element.style.width = `${width}px`;
      const panelHeight = Math.min(calendar ? 470 : 314, element.scrollHeight + 2);
      const below = topEdge + viewHeight - bounds.bottom - margin - gap;
      const above = bounds.top - topEdge - margin - gap;
      const up = below < panelHeight && above > below;
      const room = up ? above : below;
      const detached = calendar ? room < panelHeight : room < 100;
      const height = Math.min(panelHeight, detached ? viewHeight - margin * 2 : room);
      const left = Math.max(leftEdge + margin, Math.min(bounds.left, leftEdge + viewWidth - width - margin));
      element.dataset.side = detached ? "overlay" : up ? "above" : "below";
      element.style.left = `${left}px`;
      element.style.maxHeight = `${Math.max(0, height)}px`;
      element.style.top = `${detached ? topEdge + Math.max(margin, (viewHeight - height) / 2) : up ? bounds.top - gap - height : bounds.bottom + gap}px`;
    }
    place();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    observer?.observe(anchor);
    const contents = element.firstElementChild;
    if (contents) observer?.observe(contents);
    function dismissOutside(event) {
      if (event.target instanceof Node && !anchor.contains(event.target) && !element.contains(event.target)) setOpen(false);
    }
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, [calendar, open, trigger]);

  function close(refocus = false) {
    setOpen(false);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  }
  return { open, setOpen, panel, close };
}

export function PacePopoverSurface({ panel, id, children, kind, labelId, onKeyDown }) {
  return <div ref={panel} id={id} role={kind} aria-labelledby={labelId} popover="manual" data-pace-picker={kind} onKeyDown={onKeyDown}
    className="z-40 overflow-x-hidden overflow-y-auto overscroll-contain rounded-panel border border-[#d9cce9] bg-surface font-sans text-purple-deep shadow-[0_12px_36px_#48376b24,0_2px_10px_#48376b12]">
    {children}
  </div>;
}
