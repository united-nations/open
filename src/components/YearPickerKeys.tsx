"use client";

import {
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

/** The year buttons of the open list that the trigger controls. */
function yearOptions(trigger: HTMLElement): HTMLButtonElement[] {
  const id = trigger.getAttribute("aria-controls");
  const list = id ? document.getElementById(id) : null;
  return list
    ? Array.from(
        list.querySelectorAll<HTMLButtonElement>(
          "button[aria-pressed]:not(:disabled)",
        ),
      )
    : [];
}

function focusSelected(trigger: HTMLElement) {
  const options = yearOptions(trigger);
  (
    options.find((option) => option.getAttribute("aria-pressed") === "true") ??
    options[0]
  )?.focus();
}

/**
 * Keyboard support for the year list of FinancialPanelPeriodSelector (a
 * button that opens a list of year buttons). Arrow Up and Down on the
 * button open the list; in the list they move between the years, and Home
 * and End go to the first and last year. The list opens on the selected
 * year. React events bubble from the list's portal to this element.
 */
export function YearPickerKeys({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = () =>
    root.current?.querySelector<HTMLButtonElement>("button[aria-expanded]") ??
    null;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const button = trigger();
    if (!button) return;
    const target = event.target as HTMLElement;
    if (target === button) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      if (button.getAttribute("aria-expanded") === "true")
        focusSelected(button);
      // Opening moves the focus into the list (see onFocus).
      else button.click();
      return;
    }
    const options = yearOptions(button);
    const index = options.findIndex((option) => option === target);
    if (index < 0) return;
    const moves: Partial<Record<string, number>> = {
      ArrowDown: Math.min(index + 1, options.length - 1),
      ArrowUp: Math.max(index - 1, 0),
      Home: 0,
      End: options.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    options[next].focus();
  }

  // When the list opens, focus moves to its first year: move it on to the
  // selected year.
  function onFocus(event: FocusEvent<HTMLDivElement>) {
    const button = trigger();
    if (!button || event.relatedTarget !== button) return;
    const options = yearOptions(button);
    const target: EventTarget = event.target;
    if (!options.some((option) => option === target)) return;
    focusSelected(button);
  }

  return (
    <div
      ref={root}
      className="contents"
      onKeyDown={onKeyDown}
      onFocus={onFocus}
    >
      {children}
    </div>
  );
}
