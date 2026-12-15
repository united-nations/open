"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useMapTouchScroll } from "@/hooks/useMapTouchScroll";

/** Wheel distance (px) for one zoom step; a trackpad pinch sends small deltas. */
const WHEEL_STEP = 60;
/** The library animates a zoom step for 250 ms; do not start a new one sooner. */
const STEP_INTERVAL_MS = 260;
/** After this pause, a new gesture starts from zero. */
const GESTURE_RESET_MS = 300;

/** Safari sends trackpad pinches as non-standard gesture events. */
interface GestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

/**
 * Zoom one step at the pointer. The map package keeps its d3 zoom behaviour
 * private and, with zoom buttons, ignores wheel events. Its d3 double-click
 * handler stays active and zooms at the pointer (×2, Shift ×0.5, within the
 * scale extent), so a double click on the map SVG is the zoom entry point.
 */
function zoomAt(svg: SVGSVGElement, x: number, y: number, zoomIn: boolean) {
  svg.dispatchEvent(
    new MouseEvent("dblclick", {
      clientX: x,
      clientY: y,
      shiftKey: !zoomIn,
      // Only the d3 listener on the SVG itself must see this event.
      bubbles: false,
      cancelable: true,
      view: window,
    }),
  );
}

function mapSvg(container: HTMLElement, target: EventTarget | null) {
  if (!(target instanceof Element) || !container.contains(target)) return null;
  const svg = target.closest("svg");
  // Legend and overlay icons are separate SVGs; only the map SVG zooms.
  return svg && !svg.hasAttribute("data-map-legend-circle") ? svg : null;
}

/** What one selects on the map, for the hint below it ("country", "mission"…). */
export function MapInteraction({
  children,
  subject,
}: {
  children: ReactNode;
  subject: string;
}) {
  const [interactive, setInteractive] = useState(false);
  const map = useMapTouchScroll(interactive);
  useEffect(() => {
    const container = map.current;
    if (!container) return;
    // The map package renders its own symbol-only zoom buttons.
    const labelControls = () => {
      for (const button of container.querySelectorAll(".zoom-buttons button")) {
        const symbol = button.textContent?.trim();
        if (symbol === "+") button.setAttribute("aria-label", "Zoom in");
        if (symbol === "–" || symbol === "−" || symbol === "-")
          button.setAttribute("aria-label", "Zoom out");
      }
    };
    labelControls();
    const observer = new MutationObserver(labelControls);
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    const container = map.current;
    if (!container) return;
    let distance = 0;
    let lastEvent = 0;
    let lastStep = 0;
    const step = (svg: SVGSVGElement, x: number, y: number, now: number) => {
      if (now - lastStep < STEP_INTERVAL_MS) return;
      lastStep = now;
      // Wheel up (and a pinch that spreads) leaves a positive distance.
      zoomAt(svg, x, y, distance > 0);
      distance = 0;
    };

    // Ctrl + wheel is a mouse zoom and also what Chrome, Edge and Firefox send
    // for a trackpad pinch; Cmd + wheel is the macOS habit. A plain wheel
    // keeps scrolling the page.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      const svg = mapSvg(container, event.target);
      if (!svg) return;
      event.preventDefault();
      const now = performance.now();
      const delta =
        event.deltaY *
        (event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? window.innerHeight
            : 1);
      // A new gesture or a change of direction starts again from zero.
      if (
        now - lastEvent > GESTURE_RESET_MS ||
        Math.sign(delta) !== Math.sign(-distance)
      )
        distance = 0;
      lastEvent = now;
      // Wheel down (positive) zooms out; keep at most one pending step.
      distance = Math.max(-WHEEL_STEP, Math.min(WHEEL_STEP, distance - delta));
      if (Math.abs(distance) >= WHEEL_STEP)
        step(svg, event.clientX, event.clientY, now);
    };

    // Safari: pinch scale relative to the gesture start.
    let gestureScale = 1;
    const onGestureStart = (event: Event) => {
      if (!mapSvg(container, event.target)) return;
      event.preventDefault();
      gestureScale = (event as GestureEvent).scale || 1;
    };
    const onGestureChange = (event: Event) => {
      const svg = mapSvg(container, event.target);
      if (!svg) return;
      event.preventDefault();
      const gesture = event as GestureEvent;
      const ratio = gesture.scale / gestureScale;
      if (ratio < 1.5 && ratio > 1 / 1.5) return;
      const now = performance.now();
      if (now - lastStep < STEP_INTERVAL_MS) return;
      gestureScale = gesture.scale;
      distance = ratio > 1 ? WHEEL_STEP : -WHEEL_STEP;
      step(svg, gesture.clientX, gesture.clientY, now);
    };

    container.addEventListener("wheel", onWheel, { passive: false });
    // Only a trackpad pinch in desktop Safari. On touch screens, Safari sends
    // the same events for a two-finger pinch: that stays the page zoom (or
    // d3's own pinch, after "Enable map panning").
    const trackpad = window.matchMedia("(pointer: fine)").matches;
    if (trackpad) {
      container.addEventListener("gesturestart", onGestureStart);
      container.addEventListener("gesturechange", onGestureChange);
    }
    return () => {
      container.removeEventListener("wheel", onWheel);
      container.removeEventListener("gesturestart", onGestureStart);
      container.removeEventListener("gesturechange", onGestureChange);
    };
  }, [map]);

  return (
    <>
      <button
        type="button"
        aria-pressed={interactive}
        onClick={() => setInteractive(!interactive)}
        className="mb-2 hidden min-h-11 rounded-sm border border-gray-300 px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-un-blue any-pointer-coarse:block"
      >
        {interactive ? "Stop panning map" : "Enable map panning"}
      </button>
      <div ref={map} data-financial-map="">
        {children}
      </div>
      <p className="mt-2 text-xs text-gray-500" data-map-hint="">
        <span className="any-pointer-coarse:hidden">
          Select a {subject} for details. Drag to move the map; use + and − or
          Ctrl + scroll to zoom.
        </span>
        <span className="hidden any-pointer-coarse:inline">
          Tap a {subject} for details.{" "}
          {interactive
            ? "Drag to move the map; pinch or use + and − to zoom. Select “Stop panning map” to scroll the page again."
            : "Use + and − to zoom. To drag or pinch the map, select “Enable map panning”."}
        </span>
      </p>
    </>
  );
}
