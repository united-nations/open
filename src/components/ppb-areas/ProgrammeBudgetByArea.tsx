"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { secretariatFundingCrosswalk } from "@un-eosg/ui/funding-sources";
import {
  DisplayTitle,
  Eyebrow,
  FacetLink,
  Facets,
  LookScope,
  areaSlug,
  areaStyle,
  longMoney,
  splitMoney,
} from "@/components/look";
import { SidePanel } from "@/components/look/SidePanel";
import { clearSidebarHash, navigateToSidebar } from "@/hooks/useDeepLink";
import { loadYearData } from "@/lib/data";
import { formatBudget } from "@/lib/entities";
import type { ProgrammeBudgetAreasPage } from "@/lib/ppb-areas";
import {
  buildProgrammeBudgetAreas,
  FUNDING,
  type BudgetArea,
  type BudgetLine,
  type BudgetOffice,
  type Funding,
  type PpbFile,
  type ProgrammeBudgetAreas,
} from "@/lib/ppb-areas-model";
import styles from "./ppb-areas.module.css";

const HASH = "regular-budget";
/** Offices shown per area before "Show all". */
const TOP_OFFICES = 5;
const pct = (part: number, whole: number) =>
  `${Math.round((part / whole) * 1000) / 10}%`;

type Open = { office: BudgetOffice; area: BudgetArea; line: BudgetLine | null };

/** One-line definitions of the funding sources (shared @un-eosg/ui copy). */
const fundingExplanation = (key: Funding) => {
  const found = secretariatFundingCrosswalk.find((item) => item.key === key);
  if (!found) throw new Error(`No explanation for funding source ${key}`);
  return found.explanation;
};
const fundingLabels: Record<Funding, string> = {
  regular_budget: "Regular budget",
  other_assessed: "Other assessed contributions",
  extrabudgetary: "Voluntary (extrabudgetary) contributions",
};

/** The year in the URL (`?year=`), else the latest year. */
function useYear(page: ProgrammeBudgetAreasPage) {
  const raw = Number(useSearchParams().get("year"));
  return page.years.includes(raw) ? raw : page.defaultYear;
}

/** Sets `?year=` without a navigation (the default year drops it). */
function setYearParam(year: number, defaultYear: number) {
  const url = new URL(window.location.href);
  if (year === defaultYear) url.searchParams.delete("year");
  else url.searchParams.set("year", String(year));
  window.history.replaceState(null, "", url);
}

/** The data of one year: the default year comes built from the server;
 * other years are fetched and built here from the same file family. */
function useYearData(page: ProgrammeBudgetAreasPage, year: number) {
  const [loaded, setLoaded] = useState<ProgrammeBudgetAreas | null>(null);
  const [failed, setFailed] = useState<{ year: number; error: string } | null>(
    null,
  );
  useEffect(() => {
    if (year === page.defaultYear) return;
    let active = true;
    loadYearData<PpbFile>("budget-ppb-expenditure", year)
      .then((file) => {
        if (!active) return;
        setLoaded(
          buildProgrammeBudgetAreas(file, {
            edition: page.snapshotEdition,
            mandatesVersion: page.mandatesVersion,
            offices: {},
            subprogrammes: {},
            byKey: page.byKey,
            areaBySection: page.areaBySection,
          }),
        );
      })
      .catch((reason: unknown) => {
        console.error(reason);
        if (active)
          setFailed({
            year,
            error: reason instanceof Error ? reason.message : String(reason),
          });
      });
    return () => {
      active = false;
    };
  }, [page, year]);
  if (year === page.defaultYear) return { data: page.initial, error: null };
  return {
    data: loaded?.year === year ? loaded : null,
    error: failed?.year === year ? failed.error : null,
  };
}

/** "By priority area": the nine priority areas (and Other work), then
 * sections and offices, then subprogrammes or missions, with expenditure
 * right-aligned on one scale. Each office and subprogramme opens a side
 * panel with its funding, its source and its mandates and results on the
 * sister sites. `#regular-budget=<node id>` opens the same panel, so links
 * made for the current page keep working; other node ids (parts, sections,
 * components) open the current page. */
export function ProgrammeBudgetByArea({
  page,
}: {
  page: ProgrammeBudgetAreasPage;
}) {
  const year = useYear(page);
  const { data, error } = useYearData(page, year);
  return (
    <LookScope className="mx-auto max-w-6xl px-6 pt-8 pb-16 md:px-12 lg:px-16">
      <header className="max-w-3xl">
        <div className={styles.introTop}>
          <Eyebrow>UN Secretariat · Programme budget</Eyebrow>
          <label className={styles.year}>
            <span>Year</span>
            <select
              value={year}
              onChange={(event) =>
                setYearParam(Number(event.target.value), page.defaultYear)
              }
            >
              {[...page.years].reverse().map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden />
          </label>
        </div>
        {data ? (
          <Intro data={data} />
        ) : error ? (
          <p className={`${styles.lead} mt-5`} role="alert">
            The programme budget for {year} could not be shown: {error}
          </p>
        ) : (
          <p className={`${styles.lead} mt-5`} role="status">
            Loading the programme budget for {year}…
          </p>
        )}
      </header>
      {data && <Areas key={data.year} data={data} />}
    </LookScope>
  );
}

function Intro({ data }: { data: ProgrammeBudgetAreas }) {
  const humanitarian = data.areas.find((area) => area.refugeeAgencies);
  const refugees = humanitarian?.refugeeAgencies;
  return (
    <>
      <DisplayTitle
        as="h1"
        className="mt-3"
        lead={longMoney(formatBudget(data.total))}
      >
        {" "}
        of expenditure in {data.year}, by priority area
      </DisplayTitle>
      <p className={`${styles.lead} mt-5`}>
        The programme budget pays for the Secretariat’s departments, offices
        and political missions. These are its expenditures in {data.year}, from
        all three funding sources, as reported in the proposed programme budget
        for {data.edition} ({data.document.symbol}).
      </p>
      <p className={`${styles.scope} mt-4`}>
        <strong>What this total covers.</strong> It includes the voluntary
        funds that{" "}
        {refugees
          ? `${refugees.codes.join(" and ")} report in the programme budget (${longMoney(formatBudget(refugees.amount))})`
          : "UNHCR and UNRWA report in the programme budget"}
        , and it excludes most peacekeeping operations, which have a budget of
        their own. The{" "}
        <Link href="/" className={styles.link}>
          home page
        </Link>{" "}
        and the{" "}
        <Link href="/secretariat/" className={styles.link}>
          Overview
        </Link>{" "}
        use the Secretariat’s annual report data, which has a different scope,
        so their figures for the same office or area differ.
        {data.gap && (
          <>
            {" "}
            The offices add up to {formatBudget(Math.abs(data.gap.amount))}{" "}
            {data.gap.amount > 0 ? "less" : "more"} than the printed total: in{" "}
            {data.gap.sections.length === 1 ? "section" : "sections"}{" "}
            {data.gap.sections.join(", ")}, the printed section total and its
            parts differ in the source.
          </>
        )}
      </p>
      <dl className={`${styles.sources} mt-6`}>
        {FUNDING.filter((key) => data.funding[key] != null).map((key) => (
          <div key={key}>
            <dt>
              {fundingLabels[key]}
              <span className={styles.number}>
                {formatBudget(data.funding[key]!)}
              </span>
            </dt>
            <dd>{fundingExplanation(key)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Each office is placed in its main priority area, as on UN Results and
        the Mandate Registry. The budget itself does not split expenditure by
        priority area, so an area total is the sum of the offices placed in it.
      </p>
    </>
  );
}

function Areas({ data }: { data: ProgrammeBudgetAreas }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState<Set<string>>(new Set());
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
          for (const id of [line.id, ...line.aliases])
            if (id) map.set(id, { office, area, line });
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
    const area = found.area.name;
    if (found.area.offices.indexOf(found.office) >= TOP_OFFICES)
      setShowAll((current) => new Set(current).add(area));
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

  return (
    <>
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
              title={`${area.shortName}: ${formatBudget(area.amount)}`}
            />
          ))}
        </div>
        <ul className={`${styles.legend} mt-4`}>
          {data.areas.map((area) => (
            <li key={area.name} style={areaStyle(area.name)}>
              <a
                href={`#area-${areaSlug(area.name)}`}
                title={area.name !== area.shortName ? area.name : undefined}
              >
                <span className={styles.dot} aria-hidden />
                <span className={styles.legendName}>{area.shortName}</span>
                <span className={styles.number}>
                  {formatBudget(area.amount)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-14 grid gap-14">
        {data.areas.map((area) => {
          const all = showAll.has(area.name);
          const offices = all
            ? area.offices
            : area.offices.slice(0, TOP_OFFICES);
          const hidden = area.offices.length - offices.length;
          return (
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
                  {area.shortName}
                  {area.name !== area.shortName && (
                    <span className={styles.areaFullName}>{area.name}</span>
                  )}
                </h2>
                <p className={styles.areaAmount}>
                  {formatBudget(area.amount)}
                </p>
                <p className={styles.areaShare}>
                  {pct(area.amount, data.total)} of the programme budget ·{" "}
                  {area.offices.length}{" "}
                  {area.offices.length === 1 ? "office" : "offices"}
                </p>
                {area.refugeeAgencies && (
                  <p className={styles.areaNote}>
                    {area.refugeeAgencies.codes.join(" and ")}:{" "}
                    {formatBudget(area.refugeeAgencies.amount)} of this (
                    {pct(area.refugeeAgencies.amount, area.amount)});{" "}
                    {formatBudget(area.refugeeAgencies.extrabudgetary)} of
                    that is voluntary funds that they report in the programme
                    budget.
                  </p>
                )}
              </div>
              <ul className={styles.rows}>
                {offices.map((office) => (
                  <OfficeRow
                    key={office.id}
                    office={office}
                    year={data.year}
                    max={max}
                    expanded={expanded.has(office.id)}
                    onToggle={() => toggle(office.id)}
                    onShow={show}
                  />
                ))}
              </ul>
              {area.offices.length > TOP_OFFICES && (
                <button
                  type="button"
                  className={styles.more}
                  aria-expanded={all}
                  onClick={() =>
                    setShowAll((current) => {
                      const next = new Set(current);
                      if (all) next.delete(area.name);
                      else next.add(area.name);
                      return next;
                    })
                  }
                >
                  {all
                    ? `Show the ${TOP_OFFICES} largest offices`
                    : `Show all ${area.offices.length} offices (${hidden} more)`}
                </button>
              )}
            </section>
          );
        })}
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
          eyebrow={open.area.shortName}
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
            data={data}
          />
        </SidePanel>
      )}
    </>
  );
}

function Amount({ amount, year }: { amount: number; year: number }) {
  return amount === 0 ? (
    <span className={`${styles.rowAmount} ${styles.none}`}>
      No expenditure in {year}
    </span>
  ) : (
    <span className={styles.rowAmount}>{formatBudget(amount)}</span>
  );
}

function OfficeRow({
  office,
  year,
  max,
  expanded,
  onToggle,
  onShow,
}: {
  office: BudgetOffice;
  year: number;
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
      <Amount amount={office.amount} year={year} />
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
                  <Amount amount={line.amount} year={year} />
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

function Detail({
  item,
  office,
  data,
}: {
  item: BudgetLine | BudgetOffice;
  office: BudgetOffice;
  data: ProgrammeBudgetAreas;
}) {
  const { year } = data;
  const money = splitMoney(formatBudget(item.amount));
  const links = item.links;
  const mandatesOffice = links.mandatesOffice ?? office.links.mandatesOffice;
  const currentHref = `/secretariat/programme-budget/?view=current#${HASH}=${encodeURIComponent(item.id ?? office.id)}`;
  return (
    <div className="grid gap-8">
      <section aria-label="Expenditure">
        {item.amount === 0 ? (
          <p className={styles.panelNone}>No expenditure in {year}</p>
        ) : (
          <p className={styles.panelFigure}>
            {money.value}
            <span className={styles.panelUnit}> {money.unit}</span>
          </p>
        )}
        <p className={`${styles.note} mt-1`}>
          Expenditure {year}, all funding sources
        </p>
        <div className={`${styles.split3} mt-4`}>
          {FUNDING.filter((key) => typeof item.values[key] === "number").map(
            (key) => (
              <div key={key}>
                <span>{fundingLabels[key]}</span>
                <span className={styles.number}>
                  {formatBudget(item.values[key]!)}
                </span>
              </div>
            ),
          )}
        </div>
        {"aliases" in item && item.aliases.length > 0 && (
          <p className={`${styles.note} mt-2`}>
            The budget prints this subprogramme in two tables, one per funding
            source; the amounts are added here.
          </p>
        )}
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

      <Facets
        id="ppb-across-sites"
        facets={{
          mandates:
            links.mandates || mandatesOffice ? (
              <>
                {links.mandates && (
                  <FacetLink href={links.mandates.href}>
                    {links.mandates.count.toLocaleString("en")}{" "}
                    {links.mandates.count === 1 ? "mandate" : "mandates"} cited
                  </FacetLink>
                )}
                {mandatesOffice && (
                  <FacetLink href={mandatesOffice.href}>
                    All mandates cited for {mandatesOffice.code}
                  </FacetLink>
                )}
              </>
            ) : (
              <span className="text-muted-foreground">
                No exact match in the Mandate Registry
              </span>
            ),
          open: (
            <Link href={currentHref} className={styles.link}>
              Find it in the budget tree
            </Link>
          ),
          results: links.results ? (
            <FacetLink href={links.results}>See the results</FacetLink>
          ) : (
            <span className="text-muted-foreground">
              No exact match on UN Results
            </span>
          ),
        }}
        note={
          data.fullLinks
            ? "Mandates counts are documents that the budget cites for this location; counts of different locations overlap and are not added."
            : `Links for ${year} go to the office only: the links to single subprogrammes and their mandate counts exist for the latest year.`
        }
      />
    </div>
  );
}
