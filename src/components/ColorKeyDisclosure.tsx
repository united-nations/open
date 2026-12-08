"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ColorKeyItem {
  key: string;
  label: string;
  /** One or two sentences that explain the term. */
  explanation?: string;
  /** The fill of this item in the chart while the key is active. */
  color: string;
  selected: boolean;
  disabled?: boolean;
  onToggle?: () => void;
}

/** A strip of fills (all items on the closed button, one fill per item). */
function Swatch({
  colors,
  className,
}: {
  colors: readonly string[];
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-3 w-14 shrink-0 overflow-hidden rounded-sm ring-1 ring-black/10",
        className,
      )}
    >
      {colors.map((color, index) => (
        <span
          key={`${color}-${index}`}
          className="h-full flex-1"
          style={{ backgroundColor: color }}
        />
      ))}
    </span>
  );
}

/**
 * The key of a breakdown that the chart shows only on request (funding
 * sources, financing instruments). By default the chart keeps the hues of
 * its groups. While the key is open (or previewed with the pointer), the caller
 * colors every tile by the breakdown instead (`onActiveChange`), so that one
 * color means one item everywhere. Open, each item has its color, its
 * explanation, and a toggle that shows or hides it in the chart. At least
 * one item stays shown: the caller decides that in
 * `onToggle`.
 */
export function ColorKeyDisclosure({
  title,
  showLabel,
  hideLabel,
  items,
  note,
  className,
  onActiveChange,
}: {
  /** Name of the breakdown, such as "Funding sources". */
  title: string;
  /** Button text while closed, such as "Color by funding source". */
  showLabel: string;
  /** Button text while open, such as "Back to budget parts". */
  hideLabel: string;
  items: readonly ColorKeyItem[];
  /** One line under the items. */
  note?: ReactNode;
  className?: string;
  /**
   * True while the key is open, or while the pointer rests on the closed
   * button (a preview after a short delay, so that a pointer that only
   * crosses the button does not recolor the chart).
   */
  onActiveChange?: (active: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const previewTimer = useRef<number | undefined>(undefined);
  const active = open || preview;
  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);
  useEffect(() => () => window.clearTimeout(previewTimer.current), []);
  const startPreview = () => {
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => setPreview(true), 300);
  };
  const endPreview = () => {
    window.clearTimeout(previewTimer.current);
    setPreview(false);
  };
  const panelId = useId();
  const shown = items.filter((item) => item.selected && !item.disabled);
  const allShown = shown.length === items.filter((i) => !i.disabled).length;
  return (
    <div
      // Closed, the key shares its row with the other filters; open, it
      // takes the full row so that its panel has room.
      className={cn(open ? "w-full" : "w-full sm:w-auto", className)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          endPreview();
          setOpen((value) => !value);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") startPreview();
        }}
        onPointerLeave={endPreview}
        className="group flex w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-border bg-white px-3 py-1.5 text-left text-sm text-gray-900 transition-colors hover:border-gray-400 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue aria-expanded:bg-gray-50 sm:inline-flex sm:w-auto"
      >
        <Swatch
          colors={items
            .filter((item) => item.selected && !item.disabled)
            .map((item) => item.color)}
          className="w-16"
        />
        <span className="font-medium">{open ? hideLabel : showLabel}</span>
        <span className="flex items-center gap-1 text-gray-600">
          {allShown ? "All shown" : `${shown.length} of ${items.length} shown`}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-gray-500 transition-transform",
              open && "rotate-180",
            )}
          />
        </span>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="mt-2 max-w-3xl rounded-md border border-border bg-white p-3"
      >
        <ul className="space-y-1" role="group" aria-label={title}>
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                aria-pressed={item.selected}
                disabled={item.disabled || !item.onToggle}
                onClick={item.onToggle}
                className="group/item flex w-full items-start gap-3 rounded-md px-2 py-2 text-left hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-un-blue disabled:cursor-not-allowed disabled:hover:bg-transparent"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border",
                    item.selected && !item.disabled
                      ? "border-un-blue-dark bg-un-blue-dark text-white"
                      : "border-gray-400 bg-white",
                  )}
                >
                  {item.selected && !item.disabled && (
                    <Check className="size-3" strokeWidth={3} />
                  )}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1",
                    (!item.selected || item.disabled) && "opacity-60",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Swatch colors={[item.color]} className="w-6" />
                    <span className="text-sm font-medium text-gray-900">
                      {item.label}
                    </span>
                  </span>
                  {item.explanation && (
                    <span className="mt-0.5 block text-sm leading-snug text-gray-600">
                      {item.explanation}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {note && (
          <p className="mt-2 border-t border-gray-100 px-2 pt-2 text-xs text-gray-600">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}
