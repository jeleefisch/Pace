"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { findTypeaheadOption } from "@/components/ui/pace-control-helpers.mjs";
import { ControlGlyph, PacePopoverSurface, paceControlSelected, paceControlTrigger, usePaceControl, usePacePopover } from "@/components/ui/PaceControlCore";

export default function PaceSelect({ options, placeholder = "Choose an option", ...props }) {
  const control = usePaceControl(props, (value) => !value
    ? (props.required ? "Choose an option to continue." : "")
    : options.some((option) => option.value === value) ? "" : "Choose an available option.");
  const { id, value, invalid, trigger } = control;
  const menu = usePacePopover(trigger);
  const selectedIndex = options.findIndex((item) => item.value === value);
  const [active, setActive] = useState(Math.max(0, selectedIndex));
  const [keyboardActive, setKeyboardActive] = useState(false);
  const search = useRef({ term: "", time: 0 });
  const menuId = `${id}-menu`;
  const noOptions = Boolean(props.disabled || !options.length);

  useLayoutEffect(() => {
    if (!menu.open || !menu.panel.current) return;
    const panel = menu.panel.current;
    const option = panel.querySelector(`[data-option-index="${active}"]`);
    if (!option) return;
    const menuBox = panel.getBoundingClientRect();
    const optionBox = option.getBoundingClientRect();
    if (optionBox.bottom > menuBox.bottom) panel.scrollBy({ top: optionBox.bottom - menuBox.bottom + 5 });
    if (optionBox.top < menuBox.top) panel.scrollBy({ top: optionBox.top - menuBox.top - 5 });
  }, [active, menu.open]);

  function openAt(index, byKeyboard = false) {
    if (noOptions) return;
    setActive(Math.max(0, Math.min(options.length - 1, index)));
    setKeyboardActive(byKeyboard);
    menu.setOpen(true);
  }
  function select(index) {
    if (options[index]) control.choose(options[index].value);
    menu.close(true);
  }
  function onKeyDown(event) {
    const { key } = event;
    if (key === "Escape" && menu.open) { event.preventDefault(); event.stopPropagation(); menu.close(true); return; }
    if (key === "Tab") { menu.close(); return; }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (menu.open) select(active);
      else openAt(selectedIndex < 0 ? 0 : selectedIndex, true);
      return;
    }
    if (key === "ArrowDown" || key === "ArrowUp" || key === "Home" || key === "End") {
      event.preventDefault();
      if (key === "Home") openAt(0, true);
      else if (key === "End") openAt(options.length - 1, true);
      else if (!menu.open && selectedIndex < 0) openAt(key === "ArrowDown" ? 0 : options.length - 1, true);
      else openAt(menu.open ? active + (key === "ArrowDown" ? 1 : -1) : selectedIndex, true);
      return;
    }
    if (key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const now = performance.now();
      const letter = key.toLocaleLowerCase();
      const term = now - search.current.time < 650 ? search.current.term + letter : letter;
      search.current = { term, time: now };
      const from = menu.open ? active : selectedIndex;
      const match = findTypeaheadOption(options, from, term, letter);
      if (match >= 0) { event.preventDefault(); openAt(match, true); }
    }
  }

  return <div className={`relative min-w-0 ${props.className ?? ""}`}>
    {control.label}{control.field}
    <button ref={trigger} id={id} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={menu.open} aria-controls={menuId}
      aria-activedescendant={menu.open && options[active] ? `${menuId}-${active}` : undefined}
      aria-labelledby={`${id}-label ${id}-value`} aria-required={props.required || undefined} aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined}
      disabled={noOptions} onKeyDown={onKeyDown} onClick={() => menu.open ? menu.close() : openAt(selectedIndex < 0 ? 0 : selectedIndex)}
      className={`${paceControlTrigger} ${invalid ? "border-[#ab5265]" : menu.open ? "border-purple bg-tint" : "border-[#b7a9c7] bg-surface"} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple`}>
      <span id={`${id}-value`} className={`min-w-0 wrap-break-word ${selectedIndex < 0 ? "text-muted" : ""}`}>{options[selectedIndex]?.label ?? placeholder}</span>
      <span className={`grid size-6 shrink-0 place-items-center rounded-full bg-tint text-purple transition-transform duration-200 ease-pace ${menu.open ? "rotate-180" : ""}`}><ControlGlyph name="down" size={16} /></span>
    </button>
    {control.message}
    {options.length > 0 && <PacePopoverSurface panel={menu.panel} id={menuId} kind="listbox" labelId={`${id}-label`}>
      <div role="presentation" className="space-y-0.5 p-1.5">
        {options.map((option, index) => {
          const selected = index === selectedIndex;
          const activeOption = index === active;
          return <div key={option.value} role="option" id={`${menuId}-${index}`} data-option-index={index} aria-selected={selected}
            onMouseMove={() => { if (active !== index) setActive(index); setKeyboardActive(false); }} onMouseDown={(event) => event.preventDefault()}
            onClick={() => select(index)}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-control px-3 py-2 text-sm wrap-break-word transition-colors duration-150 ${selected ? paceControlSelected : activeOption && keyboardActive ? "bg-tint font-bold ring-1 ring-purple/35 ring-inset" : "font-semibold hover:bg-tint"}`}>
            <span className="min-w-0">{option.label}</span>{selected && <ControlGlyph name="check" size={16} />}
          </div>;
        })}
      </div>
    </PacePopoverSurface>}
  </div>;
}
