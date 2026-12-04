"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { goalColors, goalShortNames, inkOn } from "@/components/look";
import { SidePanel } from "@/components/look/SidePanel";
import {
  mandatesOrganizationUrl,
  resultsOrganizationUrl,
} from "@/lib/sister-sites";
import type { OrgYear, SystemOrg } from "@/lib/system-orgs";
import { MoneyTrend, StackBar } from "./charts";
import {
  FUNDING,
  FUNDING_ORDER,
  STAFF_IN_SECRETARIAT,
  groupOf,
  money,
  number,
  orgColor,
  orgTitle,
  percent,
  plainName,
  toneStyle,
} from "./model";
import styles from "./orgs.module.css";

/** Side panel of one organization (the look's SidePanel): its money and
 * staff in the chosen year, the trend, financing types, largest
 * contributors, Goals, and the same organization on the sister sites. */
export function OrgPanel({
  org,
  year,
  years,
  defaultYear,
  systemExpenditure,
  onClose,
}: {
  org: SystemOrg | null;
  year: number;
  years: number[];
  defaultYear: number;
  systemExpenditure: number | null;
  onClose: () => void;
}) {
  /* Keep the last organization rendered while the panel closes. */
  const [last, setLast] = useState(org);
  if (org && org !== last) setLast(org);
  const shown = org ?? last;
  if (!shown) return null;
  const point = shown.years.find((row) => row.year === year);
  const color = orgColor(point);
  const name = plainName(shown);
  return (
    <SidePanel
      open={org !== null}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
      color={color}
      eyebrow={groupOf(shown.group).one}
      title={
        <>
          {orgTitle(shown)}
          {name !== orgTitle(shown) && (
            <span className={styles.panelPlain}>{name}</span>
          )}
        </>
      }
      meta={
        shown.name.replace(/^United Nations\b/, "UN").replace(/'/g, "’") !==
          name && shown.name !== shown.code
          ? shown.name
          : undefined
      }
      style={toneStyle(color)}
    >
      <PanelBody
        org={shown}
        point={point}
        year={year}
        years={years}
        defaultYear={defaultYear}
        systemExpenditure={systemExpenditure}
      />
    </SidePanel>
  );
}

function PanelBody({
  org,
  point,
  year,
  years,
  defaultYear,
  systemExpenditure,
}: {
  org: SystemOrg;
  point: OrgYear | undefined;
  year: number;
  years: number[];
  defaultYear: number;
  systemExpenditure: number | null;
}) {
  const yearQuery = year === defaultYear ? "" : `?year=${year}`;
  const funding = point?.funding;
  const fundingSum = funding
    ? funding.reduce((sum, value) => sum + Math.max(value, 0), 0)
    : 0;
  const goals = point?.goals
    ? [...point.goals].sort((a, b) => b[1] - a[1])
    : null;
  const goalSum = goals ? goals.reduce((sum, row) => sum + row[1], 0) : 0;
  const staffRows = org.years.filter((row) => row.staff != null);
  const staffMax = Math.max(...staffRows.map((row) => row.staff ?? 0), 1);
  return (
    <div className={styles.panelStack}>
      <dl className={styles.panelStats}>
        <div>
          <dt>expenditure {year}</dt>
          <dd>{point?.expenditure != null ? money(point.expenditure) : "–"}</dd>
          {point?.expenditure != null && systemExpenditure ? (
            <dd className={styles.panelStatNote}>
              {percent(point.expenditure / systemExpenditure)} of the UN System
            </dd>
          ) : null}
        </div>
        <div>
          <dt>revenue {year}</dt>
          <dd>{point?.revenue != null ? money(point.revenue) : "–"}</dd>
        </div>
        <div>
          <dt>staff, end of {year}</dt>
          <dd>{point?.staff != null ? number(point.staff) : "–"}</dd>
          {org.code === "UN Secretariat" && point?.staff != null && (
            <dd className={styles.panelStatNote}>whole Secretariat</dd>
          )}
        </div>
      </dl>

      {org.description && <p className={styles.panelLead}>{org.description}</p>}

      {(org.code === "UN Secretariat" ||
        org.code === "Peacekeeping Operations") && (
        <p className={styles.panelNote}>
          CEB reports the UN Secretariat in two lines: the Secretariat with the
          special political missions, and peacekeeping operations. The{" "}
          <Link href="/secretariat/">UN Secretariat pages</Link> use the
          Secretariat’s own reports, with another scope, and show each
          department, office and mission. Do not add the two.
        </p>
      )}

      <section aria-labelledby="panel-trend">
        <h3 id="panel-trend" className={styles.panelHeading}>
          Revenue and expenditure, {years[0]}–{years[years.length - 1]}
        </h3>
        <MoneyTrend rows={org.years} year={year} />
        <p className={styles.legend}>
          <span data-series="expenditure">Expenditure</span>
          <span data-series="revenue">Revenue</span>
          <span>Line at {year}. Gaps: no report.</span>
        </p>
      </section>

      {funding && (
        <section aria-labelledby="panel-funding">
          <h3 id="panel-funding" className={styles.panelHeading}>
            Where its money comes from, {year}
          </h3>
          <ul className={styles.barRows}>
            {FUNDING_ORDER.map((key, index) =>
              funding[index] === 0 ? null : (
                <li key={key}>
                  <span className={styles.barName}>
                    {FUNDING[key].label}
                    <span className={styles.barExplain}>
                      {FUNDING[key].explain}
                    </span>
                  </span>
                  <span className={styles.barFigure}>
                    {money(funding[index])}
                    <span>
                      {percent(Math.max(funding[index], 0) / (fundingSum || 1))}
                    </span>
                  </span>
                  <span aria-hidden className={styles.barTrack}>
                    <span
                      style={{
                        width: `${(Math.max(funding[index], 0) / (fundingSum || 1)) * 100}%`,
                        background: FUNDING[key].color,
                      }}
                    />
                  </span>
                </li>
              ),
            )}
          </ul>
          {funding.some((value) => value === 0) && (
            <p className={styles.panelSmall}>
              None in {year}:{" "}
              {FUNDING_ORDER.filter((_, index) => funding[index] === 0)
                .map((key) => FUNDING[key].label.toLowerCase())
                .join(", ")}
              .
            </p>
          )}
        </section>
      )}

      {point && point.contributors.length > 0 && (
        <section aria-labelledby="panel-contributors">
          <h3 id="panel-contributors" className={styles.panelHeading}>
            Largest contributors, {year}
          </h3>
          <ol className={styles.contributors}>
            {point.contributors.map(([donor, amount]) => (
              <li key={donor}>
                <Link
                  href={`/system/contributors/?view=profile&c=${encodeURIComponent(donor)}${year === defaultYear ? "" : `&year=${year}`}`}
                >
                  {donor}
                </Link>
                <span>{money(amount)}</span>
              </li>
            ))}
          </ol>
          <p className={styles.panelSmall}>
            Named contributors only, all financing types. Unnamed and grouped
            revenue is not in this list.
          </p>
        </section>
      )}

      {goals && (
        <section aria-labelledby="panel-goals">
          <h3 id="panel-goals" className={styles.panelHeading}>
            Expenditure by Goal, {year}
          </h3>
          <StackBar
            className={styles.panelGoalBar}
            parts={goals.map(([goal, amount]) => ({
              key: goal,
              value: amount,
              color: goalColors[goal],
            }))}
          />
          <ul className={styles.goalRows}>
            {goals.slice(0, 6).map(([goal, amount]) => (
              <li key={goal}>
                <span
                  aria-hidden
                  className={styles.goalBadge}
                  style={{
                    background: goalColors[goal],
                    color: inkOn(goalColors[goal]),
                  }}
                >
                  {goal || "–"}
                </span>
                {goal ? (
                  <Link href={`/system/goals/${yearQuery}#sdg=${goal}`}>
                    {goalShortNames[goal]}
                  </Link>
                ) : (
                  <span>{goalShortNames[0]}</span>
                )}
                <span className={styles.goalFigure}>
                  {money(amount)} <span>{percent(amount / goalSum)}</span>
                </span>
              </li>
            ))}
          </ul>
          {goals.length > 6 && (
            <p className={styles.panelSmall}>
              And {goals.length - 6} more Goals with smaller amounts.
            </p>
          )}
          <p className={styles.panelSmall}>
            “Other mandated work” is expenditure that the organization does not
            link to one of the 17 Goals (CEB code X00, “Non-SDG”).
          </p>
        </section>
      )}

      <section aria-labelledby="panel-staff">
        <h3 id="panel-staff" className={styles.panelHeading}>
          Staff
        </h3>
        {staffRows.length ? (
          <>
            <ul className={styles.staffBars} aria-label="Staff by year">
              {staffRows.map((row) => (
                <li
                  key={row.year}
                  data-current={row.year === year || undefined}
                  title={`${row.year}: ${number(row.staff ?? 0)}`}
                >
                  <span
                    style={{
                      height: `${((row.staff ?? 0) / staffMax) * 100}%`,
                    }}
                  />
                  <span className={styles.staffYear}>
                    {String(row.year).slice(2)}
                  </span>
                  <span className="sr-only">
                    {row.year}: {number(row.staff ?? 0)} staff
                  </span>
                </li>
              ))}
            </ul>
            <p className={styles.panelSmall}>
              Year-end headcount of staff with a contract of one year or more
              (CEB human resources statistics). Not full-time equivalents; no
              consultants.
              {org.code === "UN Secretariat" &&
                " This figure covers the whole Secretariat, including peacekeeping, UNEP, UNODC and UN-Habitat."}
            </p>
          </>
        ) : (
          <p className={styles.panelSmall}>
            {STAFF_IN_SECRETARIAT.has(org.code)
              ? "CEB counts these staff in the UN Secretariat figure."
              : "CEB human resources statistics have no figure for this organization."}
          </p>
        )}
      </section>

      <section aria-labelledby="panel-sites">
        <h3 id="panel-sites" className={styles.panelHeading}>
          Across the sites
        </h3>
        <ul className={styles.sites}>
          {org.links.results && (
            <SiteLink
              href={resultsOrganizationUrl(org.code)}
              site="UN Results"
              text="Expenditure by Goal and function, plans and results"
            />
          )}
          {org.links.mandates && (
            <SiteLink
              href={mandatesOrganizationUrl(org.code)}
              site="Mandate Registry"
              text="Governing bodies, founding texts and contacts"
            />
          )}
          <li>
            <Link
              href={`/system/organizations/?view=current${year === defaultYear ? "" : `&year=${year}`}#entity=${encodeURIComponent(org.code)}`}
              className={styles.siteLink}
            >
              <span>
                <span className={styles.siteName}>Open UN</span>
                <span className={styles.siteText}>
                  Every figure: revenue by contributor, expenditure by country
                  and function, staff categories
                </span>
              </span>
              <ArrowRight aria-hidden />
            </Link>
          </li>
          {org.website && (
            <SiteLink
              href={org.website}
              site="Website"
              text={host(org.website)}
            />
          )}
        </ul>
        {(!org.links.results || !org.links.mandates) && (
          <p className={styles.panelSmall}>
            {!org.links.results && !org.links.mandates
              ? "UN Results and the Mandate Registry have"
              : !org.links.results
                ? "UN Results has"
                : "The Mandate Registry has"}{" "}
            no entry with the same code
            {org.code === "UNODC" && !org.links.results
              ? " (UN Results counts UNODC in its UN Secretariat card)"
              : ""}
            .
          </p>
        )}
      </section>

      <p className={styles.panelSource}>
        Revenue, expenditure and Goals: CEB financial statistics; staff: CEB
        human resources statistics. US dollars, not adjusted for inflation.
      </p>
    </div>
  );
}

function SiteLink({
  href,
  site,
  text,
}: {
  href: string;
  site: string;
  text: string;
}) {
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className={styles.siteLink}
      >
        <span>
          <span className={styles.siteName}>{site}</span>
          <span className={styles.siteText}>{text}</span>
        </span>
        <ArrowUpRight aria-hidden />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </li>
  );
}

const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");
