"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ChevronDown, Search, X } from "lucide-react";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  SectionTitle,
  splitMoney,
} from "@/components/look";
import {
  FUNDING,
  money,
  percent,
  plainName,
} from "@/components/system-orgs/model";
import type {
  ContributorProfileData,
  PickerEntry,
  RegularBudgetYear,
} from "@/lib/contributor-profile";
import type {
  ContributorData,
  ContributorYearAmounts,
} from "@/lib/contributors";
import { loadStaticData, loadYearData } from "@/lib/data";
import orgStyles from "@/components/system-orgs/orgs.module.css";
import ownStyles from "./profile.module.css";

/* Page, intro, year and search styles are those of the Organizations
 * version; the rest is this page's own. */
const styles = { ...orgStyles, ...ownStyles };

/* The CEB financing types of contributor data, with the fifth one that the
 * 2015–2017 data has (historical R05/R07–R12 codes). */
const TYPES = [
  { key: "Assessed", trend: "assessed", ...FUNDING.Assessed },
  {
    key: "Voluntary un-earmarked",
    trend: "voluntary_unearmarked",
    ...FUNDING["Voluntary un-earmarked"],
  },
  {
    key: "Voluntary earmarked",
    trend: "voluntary_earmarked",
    ...FUNDING["Voluntary earmarked"],
  },
  { key: "Other", trend: "other", ...FUNDING.Other },
  {
    key: "Unresolved",
    trend: "unresolved",
    label: "Other financing instruments",
    short: "other instruments",
    color: "#8a857d",
    explain:
      "Older CEB financing codes that do not fit the four types (only 2015–2017).",
  },
] as const;
type TrendKey = (typeof TYPES)[number]["trend"];

const STATUS: Record<RegularBudgetYear["status"], string> = {
  paid_on_time: "Paid in full on time",
  paid_late: "Paid in full after due date",
  not_paid_in_full: "Not listed as paid in full",
};

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const date = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

function setParams(changes: Record<string, string | null>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes))
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  window.history.replaceState(null, "", url);
}

type Trends = { contributors: Record<string, ContributorYearAmounts[]> };

/** Version "Contributor profile" of /system/contributors: pick one
 * contributor (`?c=<name>`) and a year (`?year=`), see what it gave to
 * which organizations by financing type and over time; for Member States
 * also the UN Secretariat's regular-budget assessment and honour roll, as
 * a separate dataset. */
export function ContributorProfile({ data }: { data: ContributorProfileData }) {
  const params = useSearchParams();
  const rawYear = Number(params.get("year"));
  const year = data.years.includes(rawYear) ? rawYear : data.defaultYear;
  const name = params.get("c");
  const entry = data.picker.find((item) => item.name === name) ?? null;

  const [donors, setDonors] = useState<{
    year: number;
    rows: Record<string, ContributorData>;
  } | null>(null);
  const [trends, setTrends] = useState<Trends | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!entry) return;
    let live = true;
    loadYearData<Record<string, ContributorData>>("donors", year)
      .then((rows) => live && setDonors({ year, rows }))
      .catch((reason: Error) => live && setError(reason.message));
    return () => {
      live = false;
    };
  }, [entry, year]);
  useEffect(() => {
    if (!entry || trends) return;
    loadStaticData<Trends>("contributor-trends.json")
      .then(setTrends)
      .catch((reason: Error) => setError(reason.message));
  }, [entry, trends]);

  const record =
    entry && donors?.year === year ? (donors.rows[entry.name] ?? null) : null;
  const rows = useMemo(() => {
    if (!record || record.record_kind !== "reported_named") return [];
    return Object.entries(record.contributions)
      .map(([code, amounts]) => ({
        code,
        amounts,
        total: Object.values(amounts).reduce((sum, value) => sum + value, 0),
      }))
      .filter((row) => row.total !== 0)
      .sort((a, b) => b.total - a.total);
  }, [record]);
  const byType = TYPES.map((type) =>
    rows.reduce((sum, row) => sum + (row.amounts[type.key] ?? 0), 0),
  );
  const total = byType.reduce((sum, value) => sum + value, 0);
  const loaded = !entry || (donors?.year === year && donors !== null);

  return (
    <LookScope className={styles.page}>
      <header className={styles.intro}>
        <div className={styles.introTop}>
          <Eyebrow>UN System · Contributor profile</Eyebrow>
          <label className={styles.year}>
            <span>Year</span>
            <select
              value={year}
              onChange={(event) =>
                setParams({
                  year:
                    Number(event.target.value) === data.defaultYear
                      ? null
                      : event.target.value,
                })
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
        {entry && loaded && record ? (
          <>
            <DisplayTitle as="h1" className="mt-3" lead={`${entry.name}:`}>
              {" "}
              {formatBig(total)} in {year}
            </DisplayTitle>
            <p className={styles.headlineNote}>
              Contributions and other revenue from {entry.name}, as reported by{" "}
              {rows.length} UN System{" "}
              {rows.length === 1 ? "organization" : "organizations"}.
            </p>
          </>
        ) : entry ? (
          <DisplayTitle as="h1" className="mt-3" lead={entry.name}>
            {" "}
            {loaded ? `in ${year}` : ""}
          </DisplayTitle>
        ) : (
          <DisplayTitle as="h1" className="mt-3" lead="Who pays">
            {" "}
            for the UN System, and for what?
          </DisplayTitle>
        )}
        {name && !entry && (
          <p className={styles.unknown} role="status">
            “{name}” is not a named contributor in the CEB data. Choose a
            contributor below.
          </p>
        )}
        <Picker data={data} current={entry} />
      </header>

      {error && (
        <p className={styles.error}>Data could not be loaded: {error}</p>
      )}

      {!entry && <QuickPicks data={data} />}

      {entry && loaded && !record && (
        <p className={styles.emptyYear}>
          {entry.name} is not a named contributor in the CEB data for {year}.
          Its latest year is {entry.latestYear}:{" "}
          <button
            type="button"
            className={styles.textButton}
            onClick={() =>
              setParams({
                year:
                  entry.latestYear === data.defaultYear
                    ? null
                    : String(entry.latestYear),
              })
            }
          >
            show {entry.latestYear}
          </button>
          .
        </p>
      )}

      {entry && record && (
        <>
          <section aria-labelledby="types-title" className={styles.band}>
            <Heading id="types-title" stats={`${year}`}>
              By type of contribution
            </Heading>
            <ul className={styles.types}>
              {TYPES.map((type, index) =>
                byType[index] === 0 ? null : (
                  <li key={type.key}>
                    <span
                      aria-hidden
                      className={styles.swatch}
                      style={{ background: type.color }}
                    />
                    <span className={styles.typeName}>{type.label}</span>
                    <span className={styles.typeFigure}>
                      {money(byType[index])}{" "}
                      <span>{percent(Math.max(byType[index], 0) / total)}</span>
                    </span>
                    <span className={styles.typeExplain}>{type.explain}</span>
                  </li>
                ),
              )}
            </ul>
          </section>

          <ToWhom
            rows={rows}
            year={year}
            defaultYear={data.defaultYear}
            names={data.organizations}
          />

          {trends && (
            <OverTime
              points={trends.contributors[entry.name] ?? []}
              year={year}
              years={data.years}
              defaultYear={data.defaultYear}
            />
          )}
        </>
      )}

      {entry?.kind === "member" && (
        <RegularBudget
          name={entry.name}
          rows={data.regularBudget[entry.name] ?? []}
          year={year}
        />
      )}

      <section className={styles.about} aria-labelledby="about-title">
        <h2 id="about-title" className={styles.aboutTitle}>
          About these figures
        </h2>
        <ul>
          <li>
            Contributions are revenue that each organization reports to the UN
            System Chief Executives Board for Coordination (CEB), by contributor
            and financing type. A contributor’s total is the sum over
            organizations; money that one organization passes on to another can
            appear twice.
          </li>
          <li>
            Only named contributors are listed. Grouped or unnamed revenue (“No
            contributor”, “Private sector”, pooled funds as a group) stays on
            the{" "}
            <Link href="/system/contributors/?view=current">current page</Link>.
          </li>
          <li>
            Member States are the {data.match.memberStates} of the UN
            Secretariat’s list of assessments. The two datasets use the same
            names: {data.match.matched} of {data.match.memberStates} match
            exactly
            {data.match.notInCeb.length
              ? `; not in the CEB data: ${data.match.notInCeb.join(", ")}`
              : ""}
            .
            {data.match.cebStatusDiffers.length > 0 &&
              ` The CEB data marks ${listNames(data.match.cebStatusDiffers)} as not Member States; this page follows the Secretariat list.`}
          </li>
          <li>
            US dollars, not adjusted for inflation.{" "}
            <Link href="/about/#ceb-methodology">About the data</Link>
          </li>
        </ul>
      </section>
    </LookScope>
  );
}

/** A section title (the look SectionTitle) with its figures on a line of
 * their own, so a count never wraps alone under the title. */
function Heading({
  id,
  stats,
  children,
}: {
  id: string;
  stats?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.heading}>
      <SectionTitle id={id}>{children}</SectionTitle>
      {stats && <p className={styles.stats}>{stats}</p>}
    </div>
  );
}

const listNames = (names: string[]) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

function formatBig(value: number) {
  const parts = splitMoney(money(value));
  return parts.unit ? `${parts.value} ${parts.unit}` : parts.value;
}

/** Search one contributor by name; Member States first in equal matches. */
function Picker({
  data,
  current,
}: {
  data: ContributorProfileData;
  current: PickerEntry | null;
}) {
  const [query, setQuery] = useState("");
  const terms = norm(query).split(/\s+/).filter(Boolean);
  const hits = terms.length
    ? data.picker
        .filter((item) => terms.every((term) => norm(item.name).includes(term)))
        .slice(0, 8)
    : [];
  return (
    <div className={styles.picker}>
      <label className={styles.search}>
        <Search aria-hidden className={styles.searchIcon} />
        <span className="sr-only">Find a contributor</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={
            current
              ? "Another contributor: a country or an organization"
              : "Find a contributor: a country or an organization"
          }
          aria-controls="contributor-hits"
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
      {terms.length > 0 && (
        <ul id="contributor-hits" className={styles.hits} aria-live="polite">
          {hits.length ? (
            hits.map((item) => (
              <li key={item.name}>
                <button
                  type="button"
                  onClick={() => {
                    setParams({ c: item.name });
                    setQuery("");
                  }}
                >
                  <span>{item.name}</span>
                  <span className={styles.hitKind}>{kindLabel(item)}</span>
                </button>
              </li>
            ))
          ) : (
            <li className={styles.noHit}>No named contributor matches.</li>
          )}
        </ul>
      )}
    </div>
  );
}

const kindLabel = (item: PickerEntry) =>
  item.kind === "member"
    ? "Member State"
    : item.kind === "government"
      ? "Government, not a Member State"
      : "Organization or fund";

/** Without a contributor: the largest ones of the latest year, by kind. */
function QuickPicks({ data }: { data: ContributorProfileData }) {
  const groups: [string, PickerEntry[]][] = [
    [
      "Member States",
      data.picker.filter(
        (item) =>
          item.kind === "member" && item.latestYear === data.defaultYear,
      ),
    ],
    [
      "Other contributors",
      data.picker.filter(
        (item) =>
          item.kind !== "member" && item.latestYear === data.defaultYear,
      ),
    ],
  ];
  return (
    <div className={styles.quick}>
      {groups.map(([title, items]) => (
        <section key={title} aria-labelledby={`quick-${title}`}>
          <Heading id={`quick-${title}`} stats={`Largest in ${data.defaultYear}`}>
            {title}
          </Heading>
          <ol className={styles.quickList}>
            {items.slice(0, 10).map((item) => (
              <li key={item.name}>
                <button
                  type="button"
                  onClick={() => setParams({ c: item.name })}
                >
                  <span>{item.name}</span>
                  <span className={styles.quickAmount}>
                    {money(item.latest)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function ToWhom({
  rows,
  year,
  defaultYear,
  names,
}: {
  rows: { code: string; amounts: Record<string, number>; total: number }[];
  year: number;
  defaultYear: number;
  names: Record<string, string>;
}) {
  const [all, setAll] = useState(false);
  const max = Math.max(...rows.map((row) => row.total), 1);
  const shown = all ? rows : rows.slice(0, 12);
  const yearQuery = year === defaultYear ? "" : `?year=${year}`;
  return (
    <section aria-labelledby="whom-title" className={styles.section}>
      <Heading id="whom-title" stats={`${year} · largest first`}>
        To which organizations
      </Heading>
      <ol className={styles.orgRows}>
        {shown.map((row) => (
          <li key={row.code}>
            <span className={styles.orgName}>
              <Link
                href={`/system/organizations/${yearQuery}#entity=${encodeURIComponent(row.code)}`}
              >
                {row.code === "Peacekeeping Operations"
                  ? "Peacekeeping"
                  : row.code}
              </Link>
              <span>
                {plainName({
                  code: row.code,
                  name: names[row.code] ?? row.code,
                })}
              </span>
            </span>
            <span className={styles.orgFigure}>{money(row.total)}</span>
            <span aria-hidden className={styles.orgBar}>
              <span
                style={{ width: `${(Math.max(row.total, 0) / max) * 100}%` }}
              >
                {TYPES.map((type) =>
                  (row.amounts[type.key] ?? 0) > 0 ? (
                    <span
                      key={type.key}
                      style={{
                        flexGrow: row.amounts[type.key],
                        background: type.color,
                      }}
                    />
                  ) : null,
                )}
              </span>
            </span>
            <span className="sr-only">
              {TYPES.filter((type) => row.amounts[type.key])
                .map((type) => `${type.short} ${money(row.amounts[type.key])}`)
                .join(", ")}
            </span>
          </li>
        ))}
      </ol>
      {rows.length > shown.length && (
        <button
          type="button"
          className={styles.more}
          onClick={() => setAll(true)}
        >
          Show all {rows.length} organizations <ArrowRight aria-hidden />
        </button>
      )}
      <p className={styles.note}>
        Bar colours: the financing types above. An organization opens its page.
      </p>
    </section>
  );
}

function OverTime({
  points,
  year,
  years,
  defaultYear,
}: {
  points: ContributorYearAmounts[];
  year: number;
  years: number[];
  defaultYear: number;
}) {
  const byYear = new Map(points.map((point) => [point.year, point]));
  const sumOf = (point: ContributorYearAmounts | undefined) =>
    point && point.available !== false
      ? TYPES.reduce(
          (sum, type) => sum + Math.max(point[type.trend as TrendKey] ?? 0, 0),
          0,
        )
      : 0;
  const max = Math.max(...years.map((item) => sumOf(byYear.get(item))), 1);
  return (
    <section aria-labelledby="time-title" className={styles.section}>
      <Heading
        id="time-title"
        stats={`${years[0]} to ${years[years.length - 1]}`}
      >
        Over time
      </Heading>
      <ul className={styles.columns} aria-label="Contributions by year">
        {years.map((item) => {
          const point = byYear.get(item);
          const sum = sumOf(point);
          return (
            <li key={item} data-current={item === year || undefined}>
              <button
                type="button"
                onClick={() =>
                  setParams({
                    year: item === defaultYear ? null : String(item),
                  })
                }
                aria-label={`${item}: ${sum ? money(sum) : "no data"}`}
                aria-pressed={item === year}
              >
                <span
                  className={styles.column}
                  style={{ height: `${(sum / max) * 100}%` }}
                >
                  {point &&
                    TYPES.map((type) => {
                      const value = Math.max(
                        point[type.trend as TrendKey] ?? 0,
                        0,
                      );
                      return value > 0 ? (
                        <span
                          key={type.key}
                          style={{ flexGrow: value, background: type.color }}
                        />
                      ) : null;
                    })}
                </span>
                <span className={styles.columnYear}>
                  {item === years[0] || item === years[years.length - 1]
                    ? item
                    : String(item).slice(2)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className={styles.note}>
        Choose a year to see it above. An empty year: no report as a named
        contributor.
      </p>
    </section>
  );
}

function RegularBudget({
  name,
  rows,
  year,
}: {
  name: string;
  rows: RegularBudgetYear[];
  year: number;
}) {
  const row = rows.find((item) => item.year === year) ?? null;
  return (
    <section aria-labelledby="rb-title" className={styles.rb}>
      <p className={styles.rbKicker}>Another dataset: UN Secretariat</p>
      <Heading id="rb-title">The regular budget of the UN Secretariat</Heading>
      <p className={styles.rbText}>
        Every Member State must pay a share of the Secretariat’s regular budget,
        set by the scale of assessments. The honour roll lists the Member States
        that have paid in full: first those that paid by the due date, then
        those that paid later. “Not listed as paid in full” does not mean that
        nothing was paid. These figures are assessments, not the revenue above:
        the CEB figures already count assessed contributions to the UN
        Secretariat on another basis, so never add the two.
      </p>
      {row ? (
        <dl className={styles.rbStats}>
          <div>
            <dt>assessment {year}</dt>
            <dd>{money(row.assessment)}</dd>
          </div>
          <div>
            <dt>share of the regular budget</dt>
            <dd>{row.rate}%</dd>
          </div>
          <div>
            <dt>
              payment status{" "}
              {row.status === "not_paid_in_full" ? `at ${date(row.asOf)}` : ""}
            </dt>
            <dd className={styles.rbStatus} data-status={row.status}>
              {STATUS[row.status]}
              {row.paymentDate && (
                <span>
                  {" "}
                  on {date(row.paymentDate)} (due {date(row.dueDate)})
                </span>
              )}
            </dd>
          </div>
          {row.outstanding && row.outstanding.amount > 0 && (
            <div>
              <dt>still owed on {date(row.outstanding.asOf)}</dt>
              <dd>{money(row.outstanding.amount)}</dd>
            </div>
          )}
        </dl>
      ) : (
        <p className={styles.rbText}>
          No regular-budget data for {year}. The data covers {rows[0]?.year}–
          {rows[rows.length - 1]?.year}.
        </p>
      )}
      <table className={styles.rbTable}>
        <caption className="sr-only">
          Regular-budget assessment and payment of {name} by year
        </caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Assessment</th>
            <th scope="col">Payment</th>
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((item) => (
            <tr key={item.year} data-current={item.year === year || undefined}>
              <th scope="row">{item.year}</th>
              <td>{money(item.assessment)}</td>
              <td>
                <span
                  aria-hidden
                  className={styles.dot}
                  data-status={item.status}
                />
                {STATUS[item.status]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>
        Source: UN Secretariat assessment documents and honour roll, on the{" "}
        <Link
          href={`/secretariat/programme-budget/contributors/#regular-budget-contributor=${encodeURIComponent(name)}`}
        >
          programme budget contributors page
        </Link>
        .
      </p>
    </section>
  );
}
