"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ChevronRight, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { inkOn } from "@/components/look/goals";
import { srcAttrs } from "@/components/look/SourceOverlay";
import { squarify, type Box } from "./squarify";
import { pathOf, resolvePath, type ZNode, type ZTrail } from "./types";
import styles from "./zoom.module.css";

export type ZoomTreemapProps = {
  root: ZNode;
  /** Keys from the root to the selected node (controlled). */
  path: readonly string[];
  onPathChange: (path: string[]) => void;
  /** Accessible name of the map. */
  label: string;
  format: (value: number) => string;
  /** The panel for the selected node (right of the map, below on phones). */
  renderPanel?: (trail: ZTrail) => ReactNode;
  /** Text of the first breadcrumb. */
  rootLabel?: string;
  /** CSS height of the map. */
  height?: string;
  /** A short line under each cell label ("12 offices"). */
  cellNote?: (node: ZNode) => string | null;
  /** Dataset and field of the cell values (Sources overlay). */
  source: { from: string; note?: string };
  className?: string;
};

type Cell = Box & { node: ZNode };

/** Assumed size before the first measurement (static HTML): wide. */
const FALLBACK = { width: 1000, height: 560 };
const DURATION = 420;

const inkFor = (color: string | undefined) =>
  color && /^#[0-9a-f]{6}$/i.test(color) ? inkOn(color) : "#ffffff";

/**
 * A treemap you can zoom into: click (or Enter) on a cell to show what is
 * inside it, the breadcrumbs (or Escape) to go up. The cell area is the
 * value. The zoom animates (not with reduced motion). Keyboard: one tab
 * stop for the cells, arrow keys move between neighbours, Home/End, Enter
 * or Space opens, Escape or Backspace goes up. The panel shows the selected
 * node; a node without children is selected without zooming.
 */
export function ZoomTreemap({
  root,
  path,
  onPathChange,
  label,
  format,
  renderPanel,
  rootLabel = root.label,
  height = "clamp(22rem, 62vh, 38rem)",
  cellNote,
  source,
  className,
}: ZoomTreemapProps) {
  const trail = useMemo(() => resolvePath(root, path), [root, path]);
  const selected = trail[trail.length - 1];
  // The level on screen: the selected node, or its parent for a leaf.
  const focusDepth = selected.children?.length
    ? trail.length - 1
    : Math.max(0, trail.length - 2);
  const focus = trail[focusDepth];
  const focusPath = pathOf(trail.slice(0, focusDepth + 1));

  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLUListElement>(null);
  const [size, setSize] = useState(FALLBACK);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0)
        setSize({ width: rect.width, height: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const layout = useCallback(
    (node: ZNode): Cell[] =>
      squarify(
        [...(node.children ?? [])]
          .filter((child) => child.value > 0)
          .sort((a, b) => b.value - a.value)
          .map((child) => ({ value: child.value, data: child })),
        { x: 0, y: 0, width: size.width, height: size.height },
      ).map(({ data, ...box }) => ({ ...box, node: data })),
    [size],
  );
  const cells = useMemo(() => layout(focus), [layout, focus]);

  // ---------------------------------------------------------------- zoom
  const previous = useRef<{ path: string[]; cells: Cell[] } | null>(null);
  const focusKey = focusPath.join("/");
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { path: focusPath, cells };
    const element = layer.current;
    if (!before || !element) return;
    const old = before.path;
    if (old.join("/") === focusKey) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const pct = (box: Box) => ({
      x: (box.x / size.width) * 100,
      y: (box.y / size.height) * 100,
      w: (box.width / size.width) * 100,
      h: (box.height / size.height) * 100,
    });
    let from: string | null = null;
    const isPrefix = (a: string[], b: string[]) =>
      a.length < b.length && a.every((key, index) => b[index] === key);
    if (isPrefix(old, focusPath)) {
      // In: the new level grows out of its cell on the old level.
      const key = focusPath[old.length];
      const cell = before.cells.find((item) => item.node.key === key);
      if (cell) {
        const r = pct(cell);
        from = `translate(${r.x}%, ${r.y}%) scale(${r.w / 100}, ${r.h / 100})`;
      }
    } else if (isPrefix(focusPath, old)) {
      // Out: the old level shrinks back into its cell on the new level.
      const key = old[focusPath.length];
      const cell = cells.find((item) => item.node.key === key);
      if (cell && cell.width > 0 && cell.height > 0) {
        const r = pct(cell);
        from = `scale(${100 / r.w}, ${100 / r.h}) translate(${-r.x}%, ${-r.y}%)`;
      }
    }
    if (!from) return;
    element.animate(
      [
        { transform: from, opacity: 0.55 },
        { transform: "none", opacity: 1 },
      ],
      { duration: DURATION, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    // focusPath and cells belong to focusKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  // ---------------------------------------------------------- keyboard
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [active, setActive] = useState<string | null>(null);
  const activeKey =
    active && cells.some((cell) => cell.node.key === active)
      ? active
      : (cells[0]?.node.key ?? null);
  /** Where focus goes after the next render: a cell key. */
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    // The path comes back through the URL a render later: wait until the
    // cell exists.
    const key = pendingFocus.current;
    const button = key ? buttons.current.get(key) : undefined;
    if (!button) return;
    pendingFocus.current = null;
    button.focus({ preventScroll: true });
  });

  const go = (next: string[], focusCell?: string) => {
    if (focusCell !== undefined) pendingFocus.current = focusCell;
    onPathChange(next);
  };
  const open = (node: ZNode) => {
    const next = [...focusPath, node.key];
    if (node.children?.length) {
      const first = [...node.children].sort((a, b) => b.value - a.value)[0];
      setActive(first?.key ?? null);
      go(next, first?.key ?? "");
    } else {
      setActive(node.key);
      go(next, node.key);
    }
  };
  const up = () => {
    if (!focusPath.length) return;
    const back = focusPath[focusPath.length - 1];
    setActive(back);
    go(focusPath.slice(0, -1), back);
  };

  const onKeyDown = (event: KeyboardEvent, cell: Cell) => {
    const centre = (box: Box) => ({
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    });
    const here = centre(cell);
    const direction: Record<string, [number, number]> = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowDown: [0, 1],
      ArrowUp: [0, -1],
    };
    let target: Cell | undefined;
    if (direction[event.key]) {
      const [dx, dy] = direction[event.key];
      let best = Infinity;
      for (const other of cells) {
        if (other === cell) continue;
        const c = centre(other);
        const along = (c.x - here.x) * dx + (c.y - here.y) * dy;
        if (along <= 1) continue;
        const across = Math.abs((c.x - here.x) * dy + (c.y - here.y) * dx);
        const score = along + across * 2;
        if (score < best) {
          best = score;
          target = other;
        }
      }
    } else if (event.key === "Home") target = cells[0];
    else if (event.key === "End") target = cells[cells.length - 1];
    else if (event.key === "Escape" || event.key === "Backspace") {
      if (selected !== focus) {
        // A selected leaf: clear the selection first, stay on this level.
        event.preventDefault();
        go(focusPath, cell.node.key);
      } else if (focusPath.length) {
        event.preventDefault();
        up();
      }
      return;
    } else return;
    event.preventDefault();
    if (target) {
      setActive(target.node.key);
      buttons.current.get(target.node.key)?.focus();
    }
  };

  const children = focus.children?.length ?? 0;
  const drawn = cells.length;
  const announce = `${focus.label}: ${format(focus.value)}, ${children} ${children === 1 ? "part" : "parts"}${drawn < children ? `, ${children - drawn} too small to draw` : ""}.`;

  return (
    <div className={cn(styles.root, className)}>
      <nav aria-label={`${label}: levels`} className={styles.crumbs}>
        <ol>
          {trail.slice(0, focusDepth + 1).map((node, index) => {
            const current = index === focusDepth;
            return (
              <li key={index}>
                {index > 0 && (
                  <ChevronRight aria-hidden className={styles.crumbSep} />
                )}
                {current ? (
                  <span aria-current="location" className={styles.crumbHere}>
                    {index === 0 ? rootLabel : node.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.crumb}
                    onClick={() => {
                      const key = trail[index + 1]?.key ?? null;
                      setActive(key);
                      go(pathOf(trail.slice(0, index + 1)), key ?? undefined);
                    }}
                  >
                    {index === 0 ? rootLabel : (node.short ?? node.label)}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        {focusDepth > 0 && (
          <button
            type="button"
            className={styles.upButton}
            onClick={up}
            aria-label="Zoom out one level"
          >
            <ZoomOut aria-hidden className="size-4" /> Up
          </button>
        )}
      </nav>
      <div className={styles.grid} data-panel={renderPanel ? "" : undefined}>
        <div
          ref={frame}
          className={styles.frame}
          style={{ height }}
        >
          <ul
            ref={layer}
            className={styles.layer}
            aria-label={`${label}: ${focusDepth === 0 ? rootLabel : focus.label}`}
          >
            {cells.map((cell) => {
              const { node } = cell;
              const w = cell.width;
              const h = cell.height;
              const big = w > 120 && h > 64;
              const mid = !big && w > 56 && h > 30;
              const ink = inkFor(node.color);
              const isSelected = selected === node;
              const note = big ? cellNote?.(node) : null;
              return (
                <li
                  key={node.key}
                  className={styles.cellItem}
                  style={{
                    left: `${(cell.x / size.width) * 100}%`,
                    top: `${(cell.y / size.height) * 100}%`,
                    width: `${(w / size.width) * 100}%`,
                    height: `${(h / size.height) * 100}%`,
                  }}
                >
                  <button
                    type="button"
                    ref={(element) => {
                      if (element) buttons.current.set(node.key, element);
                      else buttons.current.delete(node.key);
                    }}
                    tabIndex={node.key === activeKey ? 0 : -1}
                    className={styles.cell}
                    data-selected={isSelected ? "" : undefined}
                    data-parent={node.children?.length ? "" : undefined}
                    style={{ background: node.color ?? "#3b3936", color: ink }}
                    aria-label={`${node.label}: ${format(node.value)}${node.children?.length ? `, ${node.children.length} inside; open` : ""}`}
                    title={`${node.label}: ${format(node.value)}`}
                    onFocus={() => setActive(node.key)}
                    onKeyDown={(event) => onKeyDown(event, cell)}
                    onClick={() => open(node)}
                    {...srcAttrs("data", source.from, source.note)}
                  >
                    {(big || mid) && (
                      <span className={styles.cellText}>
                        <span className={styles.cellValue}>
                          {format(node.value)}
                        </span>
                        <span
                          className={styles.cellLabel}
                          data-small={mid ? "" : undefined}
                        >
                          {big ? node.label : (node.short ?? node.label)}
                        </span>
                        {note && <span className={styles.cellNote}>{note}</span>}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        {renderPanel && (
          <aside className={styles.panel} aria-label="Details">
            {renderPanel(trail)}
          </aside>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
