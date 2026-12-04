"use client";

import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { FacetLink, Facets } from "@/components/look";
import { Src } from "@/components/look/SourceOverlay";
import { formatBudget } from "@/lib/entities";
import type { PpbNodeData } from "@/lib/ppb-zoom";
import type { Funding } from "@/lib/ppb-areas-model";
import { programmeHref } from "./programme-page";
import type { ZNode, ZTrail } from "./types";
import styles from "./panel.module.css";

const FUNDING_LABELS: Record<Funding, string> = {
  regular_budget: "Regular budget",
  other_assessed: "Other assessed contributions",
  extrabudgetary: "Voluntary (extrabudgetary) contributions",
};
const FUNDING_ORDER: Funding[] = [
  "regular_budget",
  "other_assessed",
  "extrabudgetary",
];

const share = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 1000) / 10}%` : "–";

/** The side panel of a programme budget node (part, section, office,
 * subprogramme, priority area), for the zoomable treemaps. */
export function PpbPanel({
  trail,
  year,
  file,
  document,
  onOpen,
  mapHref,
  rootTitle = "All offices and sections",
}: {
  /** Title of the panel at the top level. */
  rootTitle?: string;
  trail: ZTrail;
  year: number;
  /** Dataset file name (Sources overlay). */
  file: string;
  document: { symbol: string; url: string | null };
  /** Opens a child of the selected node. */
  onOpen: (node: ZNode) => void;
  /** Link to this node in the full programme budget map (on the home). */
  mapHref?: (data: PpbNodeData) => string | null;
}) {
  const node = trail[trail.length - 1];
  const parent = trail.length > 1 ? trail[trail.length - 2] : null;
  const data = (node.data ?? {}) as Partial<PpbNodeData>;
  const children = [...(node.children ?? [])].sort((a, b) => b.value - a.value);
  const values = data.values ?? {};
  const fundingTotal = FUNDING_ORDER.reduce(
    (sum, key) => sum + (values[key] ?? 0),
    0,
  );
  const links = data.links ?? {};
  const isRoot = trail.length === 1;
  const isSubprogramme =
    data.kind === "line" && data.lineKind === "subprogramme";
  const map = mapHref?.(data as PpbNodeData) ?? null;

  return (
    <div className={styles.panel} style={{ ["--panel-color" as string]: node.color ?? "#3b3936" }}>
      <p className={styles.eyebrow}>
        <span aria-hidden className={styles.dot} />
        <Src kind="data" from={`${file}: nodes[].kind, code`}>
          {isRoot ? `Programme budget ${year}` : node.level}
        </Src>
        {data.section && data.kind !== "section" && node.level?.startsWith("Section") !== true && (
          <Src kind="data" from={`${file}: section code`}>
            {" "}
            · section {data.section.code}
          </Src>
        )}
      </p>
      <h3 className={styles.title}>
        <Src kind="data" from={`${file}: nodes[].label (entity.name for offices)`}>
          {isRoot ? rootTitle : node.label}
        </Src>
      </h3>
      {data.officeCode && data.kind === "office" && (
        <p className={styles.meta}>
          <Src kind="data" from={`${file}: nodes[].entity.acronym`}>
            {data.officeCode}
          </Src>
          {data.area && (
            <Src
              kind="data"
              from="src/data/sister-programmes-2027.json: offices[id].priority (UN Results)"
            >
              {" "}
              · {data.area}
            </Src>
          )}
        </p>
      )}
      <p className={styles.figure}>
        <Src kind="data" from={`${file}: nodes[].amount (sum of the offices below)`}>
          {formatBudget(node.value)}
        </Src>
      </p>
      <p className={styles.figureNote}>
        <Src kind="agent" from="Copy of this panel">
          expenditure in {year}, all funding sources
          {parent && !isRoot
            ? ` · ${share(node.value, parent.value)} of ${trail.length === 2 ? "the whole budget" : (parent.short ?? parent.label)}`
            : ""}
        </Src>
      </p>

      {node.note && (
        <p className="mt-3 text-sm text-muted-foreground">
          <Src kind="agent" from="src/lib/ppb-zoom.ts: SPECIAL_SECTIONS">
            {node.note}
          </Src>
        </p>
      )}

      {fundingTotal > 0 && (
        <section className={styles.block} aria-label="By funding source">
          <h4 className={styles.blockTitle}>By funding source</h4>
          <ul className={styles.bars}>
            {FUNDING_ORDER.filter((key) => (values[key] ?? 0) > 0).map((key) => (
              <li key={key}>
                <span className={styles.barLabel}>
                  <span>{FUNDING_LABELS[key]}</span>
                  <Src kind="data" from={`${file}: nodes[].values.${key}`}>
                    {formatBudget(values[key] ?? 0)}
                  </Src>
                </span>
                <span className={styles.track} aria-hidden>
                  <span
                    className={styles.bar}
                    style={{ width: share(values[key] ?? 0, fundingTotal) }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {children.length > 0 && (
        <section className={styles.block} aria-label="Inside">
          <h4 className={styles.blockTitle}>
            <Src kind="agent" from="Copy of this panel">
              Inside · {children.length}
            </Src>
          </h4>
          <ul className={styles.list}>
            {children.slice(0, 8).map((child) => (
              <li key={child.key}>
                <button
                  type="button"
                  className={styles.listButton}
                  onClick={() => onOpen(child)}
                >
                  <span
                    aria-hidden
                    className={styles.swatch}
                    style={{ background: child.color }}
                  />
                  <span className={styles.listLabel}>
                    <Src kind="data" from={`${file}: nodes[].label`}>
                      {child.short && child.short !== child.label
                        ? `${child.short} · ${child.label}`
                        : child.label}
                    </Src>
                  </span>
                  <Src kind="data" from={`${file}: nodes[].amount`} className={styles.listValue}>
                    {formatBudget(child.value)}
                  </Src>
                </button>
              </li>
            ))}
          </ul>
          {children.length > 8 && (
            <p className={styles.small}>
              <Src kind="agent" from="Copy of this panel">
                {children.length - 8} more in the map.
              </Src>
            </p>
          )}
        </section>
      )}

      {(data.kind === "office" || isSubprogramme) && (
        <div className={styles.block}>
          <Facets
            id={`zoom-facets-${node.key}`}
            facets={{
              mandates: links.mandates ? (
                <FacetLink href={links.mandates.href}>
                  <Src
                    kind="data"
                    from="src/data/sister-programmes-2027.json: mandates.count (Mandate Registry API, ppb2027)"
                  >
                    {links.mandates.count.toLocaleString("en")}{" "}
                    {links.mandates.count === 1 ? "mandate" : "mandates"} cited
                  </Src>
                </FacetLink>
              ) : (
                <span className={styles.muted}>
                  <Src kind="agent" from="Copy of this panel">
                    No match in Mandate Registry data
                  </Src>
                </span>
              ),
              open:
                data.programme || map ? (
                  <span className="grid gap-1">
                    {data.programme && (
                      <Link
                        href={programmeHref(data.programme)}
                        className={styles.inlineLink}
                      >
                        <Src
                          kind="agent"
                          from="Copy of this panel"
                          note="Record from data/programme-backbone.json (matched by Open node id or entity code)"
                        >
                          {data.programme.sp
                            ? "Full programme page"
                            : "Programme page of the office"}
                        </Src>
                        <ArrowRight aria-hidden className="size-3.5" />
                      </Link>
                    )}
                    {map && (
                      <Link href={map} className={styles.inlineLink}>
                        <Src kind="agent" from="Copy of this panel">
                          Open in the programme budget map
                        </Src>
                        <ArrowRight aria-hidden className="size-3.5" />
                      </Link>
                    )}
                  </span>
                ) : null,
              results: links.results ? (
                <FacetLink href={links.results}>
                  <Src kind="agent" from="Copy of this panel">
                    See the results
                  </Src>
                </FacetLink>
              ) : (
                <span className={styles.muted}>
                  <Src kind="agent" from="Copy of this panel">
                    No match in UN Results data
                  </Src>
                </span>
              ),
            }}
            note={
              links.mandates ? (
                <Src kind="repo" from="src/data/sister-programmes-2027.json: countDefinition">
                  Mandates: documents cited at this place of the proposed
                  programme budget for 2027. Counts of different places can
                  overlap.
                </Src>
              ) : undefined
            }
          />
        </div>
      )}

      {data.sources && data.sources.length > 0 && (
        <section className={styles.block} aria-label="Sources">
          <h4 className={styles.blockTitle}>Source</h4>
          <ul className={styles.sources}>
            {data.sources.slice(0, 4).map((source) => (
              <li key={source.url}>
                <FileText aria-hidden className="size-3.5 shrink-0" />
                <a href={source.url}>
                  <Src kind="data" from={`${file}: nodes[].metricSources.expenditure`}>
                    {source.label}
                  </Src>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isRoot && (
        <p className={styles.small}>
          <Src kind="data" from={`${file}: meta.documentSymbol`}>
            Expenditure {year} as reported in{" "}
            {document.url ? (
              <a href={document.url}>{document.symbol}</a>
            ) : (
              document.symbol
            )}
            .
          </Src>
        </p>
      )}
    </div>
  );
}
