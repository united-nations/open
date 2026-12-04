"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Search, X } from "lucide-react";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  SectionTitle,
  goalColors,
  splitMoney,
} from "@/components/look";
import { clearSidebarHash, navigateToSidebar } from "@/hooks/useDeepLink";
import type {
  OrgYear,
  SystemOrg,
  SystemOrganizations,
} from "@/lib/system-orgs";
import { Sparkline, StackBar } from "./charts";
import {
  FUNDING,
  FUNDING_ORDER,
  GROUPS,
  mainFunding,
  money,
  monogram,
  number,
  orgColor,
  orgTitle,
  percent,
  plainName,
  staffLine,
  toneStyle,
} from "./model";
import { OrgPanel } from "./OrgPanel";
import styles from "./orgs.module.css";

const HASH = "entity";

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** The year in the URL (`?year=`), else the latest year. */
function useYear(data: SystemOrganizations) {
  const raw = Number(useSearchParams().get("year"));
  return data.years.includes(raw) ? raw : data.defaultYear;
}

/** Sets `?year=` without a navigation (the default year drops it); keeps
 * `?view=` and the open panel. */
function setYearParam(year: number, defaultYear: number) {
  const url = new URL(window.location.href);
  if (year === defaultYear) url.searchParams.delete("year");
  else url.searchParams.set("year", String(year));
  window.history.replaceState(null, "", url);
}

/** Version "By type of organization" of /system/organizations: the
 * organizations grouped as on UN Results and the Mandate Registry, each a
 * card with its expenditure, trend, financing and staff; a side panel per
 * organization (`#entity=<CEB code>`, also `#entity=<code>@<year>`). */
export function OrganizationsByType({ data }: { data: SystemOrganizations }) {
  const router = useRouter();
  const year = useYear(data);
  const [query, setQuery] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);

  const byCode = useMemo(
    () => new Map(data.orgs.map((org) => [org.code, org])),
    [data],
  );
  const readHash = useCallback(() => {
    const prefix = `#${HASH}=`;
    const hash = window.location.hash;
    if (!hash.startsWith(prefix)) {
      setOpenCode(null);
      return;
    }
    const [code, at] = decodeURIComponent(hash.slice(prefix.length)).split("@");
    if (!byCode.has(code)) {
      // Names this version does not know (for example Secretariat
      // entities) open the current page, which knows them.
      router.replace(`/system/organizations/?view=current${hash}`, {
        scroll: false,
      });
      return;
    }
    if (at && data.years.includes(Number(at))) {
      const url = new URL(window.location.href);
      url.hash = `${HASH}=${encodeURIComponent(code)}`;
      if (Number(at) === data.defaultYear) url.searchParams.delete("year");
      else url.searchParams.set("year", at);
      window.history.replaceState(null, "", url);
    }
    setOpenCode(code);
  }, [byCode, data, router]);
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

  const point = (org: SystemOrg) => org.years.find((row) => row.year === year);
  const present = data.orgs.filter((org) => point(org)?.expenditure != null);
  const system = data.system.find((row) => row.year === year);
  const terms = norm(query).split(/\s+/).filter(Boolean);
  const matches = (org: SystemOrg) => {
    const text = norm(
      [org.code, org.name, plainName(org), org.description ?? ""].join(" "),
    );
    return terms.every((term) => text.includes(term));
  };
  const shown = present.filter(matches);
  const total = splitMoney(money(system?.expenditure ?? 0));
  const overview = data.secretariatOverview[year];
  const ceb = (code: string) => point(byCode.get(code) as SystemOrg);
  const secretariatLines =
    (ceb("UN Secretariat")?.expenditure ?? 0) +
    (ceb("Peacekeeping Operations")?.expenditure ?? 0);
  const open = openCode ? (byCode.get(openCode) ?? null) : null;

  return (
    <LookScope className={styles.page}>
      <header className={styles.intro}>
        <div className={styles.introTop}>
          <Eyebrow>UN System · Organizations</Eyebrow>
          <label className={styles.year}>
            <span>Year</span>
            <select
              value={year}
              onChange={(event) =>
                setYearParam(Number(event.target.value), data.defaultYear)
              }
            >
              {[...data.years].reverse().map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden />
          </label>
        </div>
        <DisplayTitle
          as="h1"
          className="mt-3"
          lead={`${total.value} ${total.unit}`}
        >
          {" "}
          of expenditure by {present.length} UN System organizations in {year}
        </DisplayTitle>
        <div className={styles.introGrid}>
          <div>
            <p className={styles.lead}>
              Each organization reports its revenue and expenditure to the UN
              System Chief Executives Board for Coordination (CEB). Open an
              organization to see where its money comes from, what it is used
              for, its staff and how this has changed since {data.years[0]}.
            </p>
            <p className={styles.small}>
              The totals add up what each organization reports. CEB does not
              remove money that one organization passes to another, for example
              to UNOPS or to a pooled fund, so some money is counted twice.
            </p>
          </div>
          <dl className={styles.figures}>
            <div>
              <dt>revenue in {year}</dt>
              <dd>{system?.revenue != null ? money(system.revenue) : "–"}</dd>
            </div>
            <div>
              <dt>
                staff at the end of {year}
                {system?.staff
                  ? `, in ${system.staff.organizations} organizations`
                  : ""}
              </dt>
              <dd>{system?.staff ? number(system.staff.total) : "No data"}</dd>
            </div>
          </dl>
        </div>
      </header>

      {system?.funding && (
        <FundingOverview funding={system.funding} year={year} />
      )}

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search aria-hidden className={styles.searchIcon} />
          <span className="sr-only">Search organizations</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a name or acronym"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className={styles.searchClear}
            >
              <X aria-hidden />
            </button>
          )}
        </label>
        <p role="status" className={styles.count}>
          <strong>{shown.length}</strong>{" "}
          {shown.length === 1 ? "organization" : "organizations"}
        </p>
      </div>

      <div className={styles.groups}>
        {GROUPS.map((group) => {
          const members = shown
            .filter((org) => org.group === group.key)
            .sort(
              (a, b) =>
                (point(b)?.expenditure ?? 0) - (point(a)?.expenditure ?? 0),
            );
          if (!members.length) return null;
          const all = present.filter((org) => org.group === group.key);
          const amount = all.reduce(
            (sum, org) => sum + (point(org)?.expenditure ?? 0),
            0,
          );
          const Icon = group.icon;
          return (
            <section
              key={group.key}
              aria-labelledby={`group-${group.key}`}
              className={styles.group}
              style={toneStyle(group.color)}
            >
              <div className={styles.groupHead}>
                <span aria-hidden className={styles.groupIcon}>
                  <Icon strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <SectionTitle id={`group-${group.key}`}>
                    {group.name}
                  </SectionTitle>
                  <p className={styles.groupStats}>
                    {all.length}{" "}
                    {all.length === 1 ? "organization" : "organizations"}
                  </p>
                  <p className={styles.groupText}>{group.description}</p>
                  {group.key === "UN Secretariat" && overview != null && (
                    <p className={styles.groupNote}>
                      The <Link href="/secretariat/">UN Secretariat pages</Link>{" "}
                      show {money(overview)} for {year}, not the{" "}
                      {money(secretariatLines)} of the two CEB lines here. They
                      use the Secretariat’s own reports, which also count UNEP,
                      UN-Habitat and UNODC (cards of their own here). The two
                      figures overlap: never add them.
                    </p>
                  )}
                </div>
                <p className={styles.groupAmount}>
                  {money(amount)}
                  <span>
                    {percent(amount / (system?.expenditure || 1))} of all
                  </span>
                </p>
              </div>
              <ul className={styles.grid}>
                {members.map((org) => (
                  <li key={org.code}>
                    <OrgCard
                      org={org}
                      year={year}
                      onOpen={() => navigateToSidebar(HASH, org.code)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {!shown.length && (
          <p className={styles.empty}>No organization matches “{query}”.</p>
        )}
      </div>

      <section className={styles.more} aria-labelledby="more-title">
        <h2 id="more-title" className={styles.moreTitle}>
          More on this data
        </h2>
        <ul>
          <li>
            The financial flows diagram, the staff treemap and the workforce
            trends are on the{" "}
            <Link href="/system/organizations/?view=current">
              current version of this page
            </Link>
            .
          </li>
          <li>
            Groups follow the{" "}
            <a href="https://www.un.org/en/about-us/un-system">
              UN System Chart
            </a>
            , in the order of UN Results. The World Bank Group and the IMF are
            part of the UN System but do not report to CEB.
          </li>
          <li>
            Staff are year-end headcounts from the CEB human resources
            statistics. Their organization boundaries are not those of the
            financial statistics: the UN Secretariat figure also counts
            peacekeeping, UNEP, UNODC and UN-Habitat staff.
          </li>
          <li>
            Figures are in US dollars, not adjusted for inflation. Years without
            a report are shown as gaps, not as zero.{" "}
            <Link href="/about/#ceb-methodology">About the data</Link>
          </li>
        </ul>
      </section>

      <OrgPanel
        org={open}
        year={year}
        years={data.years}
        defaultYear={data.defaultYear}
        systemExpenditure={system?.expenditure ?? null}
        onClose={() => {
          clearSidebarHash();
          setOpenCode(null);
        }}
      />
    </LookScope>
  );
}

/** Where the money comes from: one bar of the four financing types for the
 * whole UN System, each type explained in plain words. */
function FundingOverview({
  funding,
  year,
}: {
  funding: number[];
  year: number;
}) {
  const sum = funding.reduce((total, value) => total + Math.max(value, 0), 0);
  return (
    <section aria-labelledby="funding-title" className={styles.funding}>
      <h2 id="funding-title" className={styles.fundingTitle}>
        Where the money comes from
      </h2>
      <p className={styles.groupStats}>Revenue {year}</p>
      <StackBar
        className={styles.fundingBar}
        parts={FUNDING_ORDER.map((key, index) => ({
          key,
          value: funding[index],
          color: FUNDING[key].color,
        }))}
      />
      <ul className={styles.fundingList}>
        {FUNDING_ORDER.map((key, index) => (
          <li key={key}>
            <span
              aria-hidden
              className={styles.swatch}
              style={{ background: FUNDING[key].color }}
            />
            <span className={styles.fundingName}>{FUNDING[key].label}</span>
            <span className={styles.fundingFigure}>
              {money(funding[index])}{" "}
              <span>{percent(Math.max(funding[index], 0) / sum)}</span>
            </span>
            <span className={styles.fundingExplain}>
              {FUNDING[key].explain}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OrgCard({
  org,
  year,
  onOpen,
}: {
  org: SystemOrg;
  year: number;
  onOpen: () => void;
}) {
  const point = org.years.find((row) => row.year === year) as OrgYear;
  const color = orgColor(point);
  const name = plainName(org);
  const main = mainFunding(point.funding);
  return (
    <article className={styles.card} style={toneStyle(color)}>
      {point.goals && (
        <StackBar
          className={styles.cardBar}
          parts={[...point.goals]
            .sort((a, b) => b[1] - a[1])
            .map(([goal, amount]) => ({
              key: goal,
              value: amount,
              color: goalColors[goal],
            }))}
        />
      )}
      <div className={styles.cardHead}>
        <span
          aria-hidden
          className={styles.monogram}
          data-long={monogram(org.code).length > 4 || undefined}
        >
          {monogram(org.code)}
        </span>
        <div className="min-w-0">
          <h3 className={styles.cardTitle}>
            <button
              type="button"
              className={styles.cardOpen}
              onClick={onOpen}
              aria-haspopup="dialog"
            >
              {orgTitle(org)}
            </button>
          </h3>
          {name !== orgTitle(org) && <p className={styles.cardName}>{name}</p>}
        </div>
      </div>
      <div className={styles.cardMoney}>
        <div>
          <span className={styles.cardAmount}>
            {money(point.expenditure ?? 0)}
          </span>
          <span className={styles.cardLabel}>expenditure {year}</span>
        </div>
        <Sparkline
          year={year}
          label={`Expenditure of ${orgTitle(org)} by year`}
          points={org.years.map((row) => ({
            year: row.year,
            value: row.expenditure,
          }))}
        />
      </div>
      {point.funding && main && (
        <div className={styles.cardFunding}>
          <StackBar
            parts={FUNDING_ORDER.map((key, index) => ({
              key,
              value: point.funding?.[index] ?? 0,
              color: FUNDING[key].color,
            }))}
          />
          <p>
            Revenue {money(point.revenue ?? 0)}:{" "}
            <strong>
              {percent(main.share)} {FUNDING[main.key].short}
            </strong>
          </p>
        </div>
      )}
      <p className={styles.cardStaff}>{staffLine(org.code, point.staff)}</p>
    </article>
  );
}
