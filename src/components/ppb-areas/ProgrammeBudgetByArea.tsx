"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  areaSlug,
  areaStyle,
  splitMoney,
} from "@/components/look";
import { SidePanel } from "@/components/look/SidePanel";
import { clearSidebarHash, navigateToSidebar } from "@/hooks/useDeepLink";
import { formatBudget } from "@/lib/entities";
import type {
  BudgetArea,
  BudgetLine,
  BudgetOffice,
  ProgrammeBudgetAreas,
} from "@/lib/ppb-areas";
import styles from "./ppb-areas.module.css";

const HASH = "regular-budget";
const pct = (part: number, whole: number) =>
  `${Math.round((part / whole) * 1000) / 10}%`;

type Open = { office: BudgetOffice; area: BudgetArea; line: BudgetLine | null };

/** "By priority area": the nine priority areas (and Other work), then
 * sections and offices, then subprogrammes or missions, with 2025
 * expenditure right-aligned on one scale. Each office and subprogramme opens
 * a side panel with its funding, its source and its mandates and results on
 * the sister sites. `#regular-budget=<node id>` opens the same panel, so
 * links made for the current page keep working; other node ids (parts,
 * sections, components) open the current page. */
export function ProgrammeBudgetByArea({
  data,
}: {
  data: ProgrammeBudgetAreas;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Open | null>(null);
  const max = Math.max(
    ...data.areas.flatMap((area) =>
      area.offices.map((office) => office.amount),
    ),
  );
  const index = useMemo(() => {
    const map = new Map<string, Open>();
    for (const area of data.areas)
      for (const office of area.offices) {
        map.set(office.id, { office, area, line: null });
        for (const line of office.lines)
          if (line.id) map.set(line.id, { office, area, line });
      }
    return map;
  }, [data]);

  const readHash = useCallback(() => {
    const prefix = `#${HASH}=`;
    const hash = window.location.hash;
    if (!hash.startsWith(prefix)) {
      setOpen(null);
      return;
    }
    const id = decodeURIComponent(hash.slice(prefix.length));
    const found = index.get(id);
    if (!found) {
      router.replace(`/secretariat/programme-budget/?view=current${hash}`, {
        scroll: false,
      });
      return;
    }
    if (found.line)
      setExpanded((current) => new Set(current).add(found.office.id));
    setOpen(found);
  }, [index, router]);
  useEffect(() => {
    const frame = requestAnimationFrame(readHash);
    window.addEventListener("hashchange", readHash);
    window.addEventListener("popstate", readHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", readHash);
      window.removeEventListener("popstate", readHash);
    };
  }, [readHash]);

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const show = (id: string) => navigateToSidebar(HASH, id);
  const total = splitMoney(formatBudget(data.total));

  return (
    <LookScope className="mx-auto max-w-6xl px-6 pt-8 pb-16 md:px-12 lg:px-16">
      <header className="max-w-3xl">
        <Eyebrow>UN Secretariat · Programme budget</Eyebrow>
        <DisplayTitle
          as="h1"
          className="mt-3"
          lead={`${total.value} ${total.unit}`}
        >
          {" "}
          of expenditure in {data.year}, by priority area
        </DisplayTitle>
        <p className={`${styles.lead} mt-5`}>
          The programme budget pays for the Secretariat’s departments, offices
          and political missions. These are its expenditures in {data.year},
          from the regular budget, other assessed contributions and voluntary
          (extrabudgetary) contributions, as reported in the proposed programme
          budget for {data.edition} (A/81/6).
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Each office is placed in its main priority area, as on UN Results and
          the Mandate Registry. The budget itself does not split expenditure by
          priority area, so an area total is the sum of the offices placed in
          it. Most peacekeeping operations have a budget of their own and are
          not here.
        </p>
      </header>

      <nav aria-label="Priority areas" className="mt-8">
        <div className={styles.split} aria-hidden>
          {data.areas.map((area) => (
            <a
              key={area.name}
              href={`#area-${areaSlug(area.name)}`}
              tabIndex={-1}
              style={{
                ...areaStyle(area.name),
                flexGrow: area.amount,
                flexBasis: 0,
              }}
              title={`${area.name}: ${formatBudget(area.amount)}`}
            />
          ))}
        </div>
        <ul className={`${styles.legend} mt-4`}>
          {data.areas.map((area) => (
            <li key={area.name} style={areaStyle(area.name)}>
              <a href={`#area-${areaSlug(area.name)}`}>
                <span className={styles.dot} aria-hidden />
                <span className={styles.legendName}>{area.name}</span>
                <span className={styles.number}>
                  {formatBudget(area.amount)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-14 grid gap-14">
        {data.areas.map((area) => (
          <section
            key={area.name}
            id={`area-${areaSlug(area.name)}`}
            aria-labelledby={`area-title-${areaSlug(area.name)}`}
            className={styles.area}
            style={areaStyle(area.name)}
          >
            <div className={styles.areaHead}>
              <h2
                id={`area-title-${areaSlug(area.name)}`}
                className={styles.areaTitle}
              >
                {area.name}
              </h2>
              <p className={styles.areaAmount}>{formatBudget(area.amount)}</p>
              <p className={styles.areaShare}>
                {pct(area.amount, data.total)} of the programme budget ·{" "}
                {area.offices.length}{" "}
                {area.offices.length === 1 ? "office" : "offices"}
              </p>
            </div>
            <ul className={styles.rows}>
              {area.offices.map((office) => (
                <OfficeRow
                  key={office.id}
                  office={office}
                  max={max}
                  expanded={expanded.has(office.id)}
                  onToggle={() => toggle(office.id)}
                  onShow={show}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {open && (
        <SidePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              clearSidebarHash();
              setOpen(null);
            }
          }}
          color={open.area.color}
          eyebrow={open.area.name}
          title={open.line ? open.line.label : open.office.label}
          meta={
            open.line
              ? `${open.line.kind === "subprogramme" ? `Subprogramme ${open.line.number} · ` : ""}${open.office.code ?? open.office.label} · Section ${open.office.section.code}`
              : `Section ${open.office.section.code}: ${open.office.section.label}`
          }
          style={areaStyle(open.area.name)}
        >
          <Detail
            item={open.line ?? open.office}
            office={open.office}
            year={data.year}
          />
        </SidePanel>
      )}
    </LookScope>
  );
}

function OfficeRow({
  office,
  max,
  expanded,
  onToggle,
  onShow,
}: {
  office: BudgetOffice;
  max: number;
  expanded: boolean;
  onToggle: () => void;
  onShow: (id: string) => void;
}) {
  const hasLines = office.lines.length > 0;
  const meta = [
    office.code && office.code !== office.label ? office.code : null,
    `Section ${office.section.code}`,
    hasLines
      ? `${office.lines.filter((line) => line.kind !== "remainder").length} ${office.lines.some((line) => line.kind === "mission") ? "missions" : "subprogrammes"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <>
      {hasLines ? (
        <ChevronRight aria-hidden className={styles.chevron} />
      ) : (
        <span aria-hidden />
      )}
      <span className={styles.rowName}>
        {office.label}
        <span className={styles.rowMeta}>{meta}</span>
      </span>
      <span className={styles.rowAmount}>{formatBudget(office.amount)}</span>
      <span className={styles.bar} aria-hidden>
        <span style={{ width: `${(office.amount / max) * 100}%` }} />
      </span>
    </>
  );
  return (
    <li>
      {hasLines ? (
        <button
          type="button"
          className={styles.row}
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {body}
        </button>
      ) : (
        <button
          type="button"
          className={styles.row}
          onClick={() => onShow(office.id)}
        >
          {body}
        </button>
      )}
      {hasLines && expanded && (
        <div className={styles.lines}>
          <ul>
            {office.lines.map((line) => {
              const lineBody = (
                <>
                  <span className={styles.rowName}>
                    {line.number && (
                      <span className={styles.lineNumber}>{line.number}</span>
                    )}
                    {line.label}
                  </span>
                  <span className={styles.rowAmount}>
                    {formatBudget(line.amount)}
                  </span>
                  <span className={styles.bar} aria-hidden>
                    <span style={{ width: `${(line.amount / max) * 100}%` }} />
                  </span>
                </>
              );
              return (
                <li key={line.id ?? "remainder"}>
                  {line.id ? (
                    <button
                      type="button"
                      className={styles.row}
                      onClick={() => onShow(line.id!)}
                    >
                      {lineBody}
                    </button>
                  ) : (
                    <div className={`${styles.row} text-muted-foreground`}>
                      {lineBody}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className={styles.officeLink}
            onClick={() => onShow(office.id)}
          >
            The whole office: funding, mandates and results
          </button>
        </div>
      )}
    </li>
  );
}

const fundingLabels = {
  regular_budget: "Regular budget",
  other_assessed: "Other assessed contributions",
  extrabudgetary: "Voluntary (extrabudgetary) contributions",
} as const;

function Detail({
  item,
  office,
  year,
}: {
  item: BudgetLine | BudgetOffice;
  office: BudgetOffice;
  year: number;
}) {
  const money = splitMoney(formatBudget(item.amount));
  const links = item.links;
  const mandatesOffice = links.mandatesOffice ?? office.links.mandatesOffice;
  const currentHref = `/secretariat/programme-budget/?view=current#${HASH}=${encodeURIComponent(item.id ?? office.id)}`;
  return (
    <div className="grid gap-8">
      <section aria-label="Expenditure">
        <p className={styles.panelFigure}>
          {money.value}
          <span className={styles.panelUnit}> {money.unit}</span>
        </p>
        <p className={`${styles.note} mt-1`}>
          Expenditure {year}, all funding sources
        </p>
        <div className={`${styles.split3} mt-4`}>
          {(Object.keys(fundingLabels) as (keyof typeof fundingLabels)[])
            .filter((key) => typeof item.values[key] === "number")
            .map((key) => (
              <div key={key}>
                <span>{fundingLabels[key]}</span>
                <span className={styles.number}>
                  {formatBudget(item.values[key]!)}
                </span>
              </div>
            ))}
        </div>
        {item.chf && (
          <p className={`${styles.note} mt-2`}>
            Reported in Swiss francs and converted at the UN budget rate.
          </p>
        )}
        {item.sources.length > 0 && (
          <p className={`${styles.note} mt-3`}>
            Source:{" "}
            {item.sources.map((source, index) => (
              <span key={source.url}>
                {index > 0 && ", "}
                <a href={source.url} className={styles.link}>
                  {source.label}
                </a>
              </span>
            ))}
          </p>
        )}
      </section>

      <section aria-labelledby="across-sites">
        <h3
          id="across-sites"
          className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase"
        >
          Across the sites
        </h3>
        <dl className={`${styles.facets} mt-3`}>
          <div>
            <dt>Mandates</dt>
            <dd>
              {links.mandates ? (
                <a href={links.mandates.href} className={styles.link}>
                  {links.mandates.count.toLocaleString("en")}{" "}
                  {links.mandates.count === 1 ? "mandate" : "mandates"} cited
                  <ArrowUpRight
                    aria-hidden
                    className="ms-0.5 inline size-3.5"
                  />
                </a>
              ) : (
                <span className="text-muted-foreground">
                  No exact match in the Mandate Registry
                </span>
              )}
              {mandatesOffice && (
                <a
                  href={mandatesOffice.href}
                  className={`${styles.link} text-sm`}
                >
                  All mandates of {mandatesOffice.code}
                  <ArrowUpRight
                    aria-hidden
                    className="ms-0.5 inline size-3.5"
                  />
                </a>
              )}
            </dd>
          </div>
          <div>
            <dt>Resources</dt>
            <dd>
              <span>
                {formatBudget(item.amount)} expenditure {year}
              </span>
              <a href={currentHref} className={`${styles.link} text-sm`}>
                Find it in the budget tree
              </a>
            </dd>
          </div>
          <div>
            <dt>Results</dt>
            <dd>
              {links.results ? (
                <a href={links.results} className={styles.link}>
                  See the results on UN Results
                  <ArrowUpRight
                    aria-hidden
                    className="ms-0.5 inline size-3.5"
                  />
                </a>
              ) : (
                <span className="text-muted-foreground">
                  No exact match on UN Results
                </span>
              )}
            </dd>
          </div>
        </dl>
        <p className={`${styles.note} mt-3`}>
          Mandates counts are documents that the budget cites for this location;
          counts of different locations overlap and are not added.
        </p>
      </section>
    </div>
  );
}
