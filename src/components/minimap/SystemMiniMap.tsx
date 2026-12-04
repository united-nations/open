"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { MiniMapData, MiniMapGroup } from "./data";
import { miniMapStyles as s } from "./styles";

type Props = {
  data: MiniMapData;
  /** The URL of a block (a link), or … */
  hrefFor?: (group: MiniMapGroup) => string;
  /** … a click handler (a button). Neither: a static figure. */
  onSelect?: (group: MiniMapGroup) => void;
  selectedId?: string;
  /** Smaller numbers and padding, for a home page teaser. */
  compact?: boolean;
  /** Light dots for rows that are not CEB members (default true). */
  markCeb?: boolean;
  /** Accessible name of the whole figure. */
  label?: string;
  /** Captions of the band rows (by="type"); no caption without it. */
  bandLabels?: Record<string, string>;
  /** Open UN: the size of a block (for example its expenditure) instead of
   * its count; null = not sized (a narrow hatched block). */
  sizeOf?: (group: MiniMapGroup) => number | null;
  /** Open UN: the figure of a block instead of its count. */
  figureOf?: (group: MiniMapGroup) => ReactNode;
  /** Open UN: one small line under the label of a block. */
  noteOf?: (group: MiniMapGroup) => ReactNode;
  /** Open UN: the source of the figures (Sources overlay). */
  figureSource?: string;
  /** Open UN: the legend line; default: the CEB dot legend. */
  legend?: ReactNode;
  className?: string;
};

/**
 * A compact map of the UN System chart: one block per type (or principal
 * organ), its width growing with the number of entities, one dot per entity.
 * Copy-ready: see README.md in this folder.
 */
export function SystemMiniMap({
  data,
  hrefFor,
  onSelect,
  selectedId,
  compact = false,
  markCeb = true,
  label = `UN System chart: ${data.total} entities by ${data.by}`,
  bandLabels,
  sizeOf,
  figureOf,
  noteOf,
  figureSource,
  legend,
  className,
}: Props) {
  // Sized blocks grow with their share of the largest block; a block keeps
  // a minimum width (styles) so its name stays readable.
  const sizes = new Map(
    data.groups.map((group) => [group.id, sizeOf ? sizeOf(group) : group.count]),
  );
  const largest = Math.max(1, ...[...sizes.values()].map((value) => value ?? 0));
  // Groups with a `band` show in one row per band (organizations first).
  const rows: { band?: string; groups: MiniMapGroup[] }[] = [];
  for (const group of data.groups) {
    const last = rows[rows.length - 1];
    if (last && last.band === group.band) last.groups.push(group);
    else rows.push({ band: group.band, groups: [group] });
  }
  return (
    <div className={cn(s.wrapper, className)}>
      {rows.map(({ band, groups }) => (
        <div key={band ?? "all"} className={s.row}>
          {band && (
            <p className={s.rowLabel}>
              {bandLabels?.[band] ?? band}{" "}
              <span className={s.rowCount}>
                {groups.reduce((sum, group) => sum + group.count, 0)}
              </span>
            </p>
          )}
          <ul
            aria-label={
              band ? `${label}: ${bandLabels?.[band] ?? band}` : label
            }
            className={s.root}
          >
            {groups.map((group) => {
              const body = (
                <>
                  <span
                    className={cn(s.count, compact && s.countCompact)}
                    data-src-kind="data"
                    data-src-from={
                      figureSource ??
                      `un-entities.json: count of rows (${data.by})`
                    }
                  >
                    {figureOf ? figureOf(group) : group.count}
                  </span>
                  <span className={s.label}>{group.label}</span>
                  {noteOf && <span className={s.note}>{noteOf(group)}</span>}
                  <span aria-hidden className={s.dots}>
                    {group.dots.map((dot) => (
                      <span
                        key={dot.code}
                        title={dot.code}
                        className={cn(s.dot, markCeb && !dot.ceb && s.dotLight)}
                        style={{ background: group.color }}
                      />
                    ))}
                  </span>
                </>
              );
              const common = {
                className: cn(
                  s.block,
                  compact && s.blockCompact,
                  sizes.get(group.id) === null && s.blockUnsized,
                ),
                style: {
                  flexGrow:
                    sizes.get(group.id) === null
                      ? 0
                      : ((sizes.get(group.id) ?? 0) / largest) * 100,
                  color: group.color,
                },
                "aria-label": `${group.label}: ${group.count}`,
                "aria-current":
                  selectedId === group.id ? ("true" as const) : undefined,
              };
              return (
                <li key={group.id} className="contents">
                  {hrefFor ? (
                    <a href={hrefFor(group)} {...common}>
                      {body}
                    </a>
                  ) : onSelect ? (
                    <button
                      type="button"
                      onClick={() => onSelect(group)}
                      {...common}
                    >
                      {body}
                    </button>
                  ) : (
                    <div {...common}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {legend ? (
        <div className={s.legend}>{legend}</div>
      ) : markCeb && (
        <p className={s.legend}>
          <span className="inline-flex items-center gap-1.5">
            <span className={cn(s.dot, "bg-[#3b3936]")} aria-hidden /> One dot
            per entity; dark = member of the Chief Executives Board (CEB)
          </span>
        </p>
      )}
    </div>
  );
}
