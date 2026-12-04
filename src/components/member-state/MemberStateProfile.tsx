"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, Link2, Printer } from "lucide-react";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  SectionTitle,
  longMoney,
  withBasePath,
} from "@/components/look";
import { Src, srcAttrs } from "@/components/look/SourceOverlay";
import { MemberStatePicker } from "@/components/home/MemberStatePicker";
import { FUNDING, FUNDING_ORDER } from "@/components/system-orgs/model";
import { formatBudget } from "@/lib/entities";
import type { MemberStateProfile as Profile } from "@/lib/member-state-profile";

/* Version "Member State profile" of /system/contributors
 * (`?view=profile&c=<name>`): everything one Member State does across the
 * UN Secretariat and the UN System, one block per dataset. Each block names
 * its dataset and year. Blocks are never added together. The data of one
 * State is one static JSON file (/profiles/member-states/<ISO3>.json). */

type Entry = { name: string; iso3: string };

const STATUS: Record<
  Profile["regularBudget"]["years"][number]["status"],
  { label: string; short: string; color: string }
> = {
  paid_on_time: { label: "Paid in full on time", short: "On time", color: "#17742c" },
  paid_late: { label: "Paid in full after the due date", short: "Late", color: "#fe9b48" },
  not_paid_in_full: { label: "Not paid in full", short: "Not in full", color: "#710a03" },
};

const date = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${iso}T00:00:00Z`))
    : "–";
const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 1000) / 10}%` : "–";
/** "the largest", "the 4th largest". */
const rankText = (n: number) => {
  if (n === 1) return "the largest";
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `the ${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]} largest`;
};

export function MemberStateProfile({ states }: { states: Entry[] }) {
  const params = useSearchParams();
  const name = params.get("c");
  const entry = states.find((state) => state.name === name) ?? null;
  // Loaded data, keyed by the State it belongs to (no reset in the effect).
  const [loaded, setLoaded] = useState<{
    iso3: string;
    profile?: Profile;
    error?: string;
  } | null>(null);
  useEffect(() => {
    if (!entry) return;
    let live = true;
    fetch(withBasePath(`/profiles/member-states/${entry.iso3}.json`))
      .then((response) => {
        if (!response.ok)
          throw new Error(`Profile of ${entry.name}: HTTP ${response.status}`);
        return response.json() as Promise<Profile>;
      })
      .then((data) => live && setLoaded({ iso3: entry.iso3, profile: data }))
      .catch(
        (reason: Error) =>
          live && setLoaded({ iso3: entry.iso3, error: reason.message }),
      );
    return () => {
      live = false;
    };
  }, [entry]);
  const current = entry && loaded?.iso3 === entry.iso3 ? loaded : null;
  const profile = current?.profile ?? null;
  const error = current?.error ?? null;

  return (
    <LookScope className="mx-auto max-w-6xl px-6 pt-10 pb-16 md:px-12 md:pt-14 lg:px-16">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-x-12">
        <div className="lg:col-span-7">
          <Eyebrow>
            <Src kind="agent" from="Copy of the Member State profile">
              Member State profile · Open UN
            </Src>
          </Eyebrow>
          <DisplayTitle
            as="h1"
            className="mt-3"
            lead={
              entry ? (
                <Src kind="data" from="src/data/member-states.json: name">
                  {entry.name}
                </Src>
              ) : (
                <Src kind="agent" from="Copy of the Member State profile">
                  One Member State,
                </Src>
              )
            }
          >
            <Src kind="agent" from="Copy of the Member State profile">
              {entry ? " in the United Nations" : " across the UN"}
            </Src>
          </DisplayTitle>
          <p className="mt-4 max-w-2xl text-[0.9375rem] leading-relaxed text-muted-foreground">
            <Src kind="agent" from="Copy of the Member State profile">
              What it is assessed and whether it paid on time, what it gives to
              each organization of the UN System and to trust funds, and the
              expenditure of the UN System in the country. Each block comes from its
              own report and year; the blocks are not added together.
            </Src>
          </p>
        </div>
        <div className="lg:col-span-5">
          <MemberStatePicker
            names={states.map((state) => state.name)}
            label={entry ? "Another Member State" : "Find a Member State"}
          />
        </div>
      </div>

      {!entry && <Chooser states={states} unknown={name} />}
      {error && (
        <p role="alert" className="mt-10 text-sm text-[#710a03]">
          {error}
        </p>
      )}
      {entry && !profile && !error && (
        <p role="status" className="mt-10 text-sm text-muted-foreground">
          Loading the profile of {entry.name}…
        </p>
      )}
      {profile && <ProfileBody profile={profile} />}
    </LookScope>
  );
}

function Chooser({ states, unknown }: { states: Entry[]; unknown: string | null }) {
  return (
    <section className="mt-12" aria-label="All Member States">
      {unknown && (
        <p role="alert" className="mb-4 text-sm">
          <Src kind="agent" from="Copy of the Member State profile">
            “{unknown}” is not one of the 193 Member States in the list of the
            regular budget. Choose one below, or see{" "}
            <Link
              className="underline"
              href={`/system/contributors/?view=contributor&c=${encodeURIComponent(unknown)}`}
            >
              its revenue in the CEB data
            </Link>
            .
          </Src>
        </p>
      )}
      <ul className="columns-2 gap-x-6 text-sm sm:columns-3 lg:columns-4">
        {states.map((state) => (
          <li key={state.iso3} className="break-inside-avoid py-0.5">
            <Link
              href={`/system/contributors/?view=profile&c=${encodeURIComponent(state.name)}`}
              className="text-[var(--link)] hover:underline"
            >
              {state.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ShareBar({ name }: { name: string }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button
        type="button"
        className="inline-flex h-9 items-center gap-2 rounded-full bg-[#1a1a1a] px-4 text-sm font-medium text-white hover:bg-[#3b3936] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
        onClick={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete("sources");
          navigator.clipboard.writeText(url.toString()).then(
            () => {
              setCopied("yes");
              window.setTimeout(() => setCopied(null), 4000);
            },
            (reason: Error) => {
              setCopied("failed");
              console.error("Copy the link:", reason);
            },
          );
        }}
      >
        {copied === "yes" ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
        {copied === "yes" ? "Link copied" : `Copy the link to ${name}`}
      </button>
      <span role="status" aria-live="polite" className={copied ? "self-center text-sm" : "sr-only"}>
        {copied === "yes"
          ? "The link is on your clipboard."
          : copied === "failed"
            ? "The browser did not let us copy. Copy the address from the address bar."
            : ""}
      </span>
      <button
        type="button"
        className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium shadow-[inset_0_0_0_1px_#d9d4cc] hover:bg-[#f7f5f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
        onClick={() => window.print()}
      >
        <Printer aria-hidden className="size-4" /> Print
      </button>
    </div>
  );
}

/** One block: dataset and year on top, never mixed with another block. */
function Block({
  id,
  eyebrow,
  title,
  light,
  file,
  children,
  source,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  light?: ReactNode;
  file: string;
  children: ReactNode;
  source?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="mt-14 break-inside-avoid border-t border-[#e8e4dc] pt-8 sm:mt-16"
    >
      <Eyebrow>
        <Src kind="agent" from="Copy of the Member State profile" note={`Dataset: public/data/${file}`}>
          {eyebrow}
        </Src>
      </Eyebrow>
      <SectionTitle id={id} className="mt-2" light={light}>
        {title}
      </SectionTitle>
      <div className="mt-6">{children}</div>
      {source && (
        <p className="mt-5 text-xs leading-relaxed text-muted-foreground">{source}</p>
      )}
    </section>
  );
}

function Bars({
  rows,
  file,
  field,
  color = "var(--data-navy)",
  max: givenMax,
}: {
  rows: { key: string; label: ReactNode; value: number; extra?: ReactNode }[];
  file: string;
  field: string;
  color?: string;
  max?: number;
}) {
  const max = givenMax ?? Math.max(1, ...rows.map((row) => Math.abs(row.value)));
  const negative = rows.filter((row) => row.value < 0).length;
  return (
    <>
    <ul className="grid gap-2.5">
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
          <span className="truncate" {...srcAttrs("data", `public/data/${file}`, "Row label (organization, mission, fund or type)")}>
            {row.label}
          </span>
          <Src kind="data" from={`public/data/${file}: ${field}`} className="tabular-nums">
            {formatBudget(row.value)}
            {row.extra}
          </Src>
          <span aria-hidden className="col-span-2 block h-1.5 rounded bg-[#e8e4dc]">
            <span
              className="block h-full rounded"
              style={{ width: `${(Math.max(0, row.value) / max) * 100}%`, background: color }}
            />
          </span>
        </li>
      ))}
    </ul>
    {negative > 0 && (
      <p className="mt-2 text-xs text-muted-foreground">
        <Src kind="agent" from="Copy of the Member State profile">
          {negative === 1 ? "One amount is" : `${negative} amounts are`} below
          zero in the source: a refund or a correction of an earlier year. No
          bar is drawn for {negative === 1 ? "it" : "them"}.
        </Src>
      </p>
    )}
    </>
  );
}

function Figure({
  value,
  label,
  from,
  href,
  dataset,
}: {
  value: ReactNode;
  label: ReactNode;
  from: string;
  href: string;
  /** Dataset and year, under the label. */
  dataset: string;
}) {
  return (
    <div className="flex flex-col gap-1 border-t border-[#d9d4cc] pt-4">
      <p className="order-3 text-xs text-muted-foreground">
        <Src kind="agent" from="Copy of the Member State profile">
          {dataset}
        </Src>
      </p>
      <dd className="order-1 text-[clamp(1.5rem,1.2rem+0.9vw,2.125rem)] leading-none font-light tracking-tight tabular-nums">
        <Src kind="data" from={from}>
          {value}
        </Src>
      </dd>
      <dt className="order-2 text-sm leading-snug text-muted-foreground">
        <a href={href} className="hover:text-foreground hover:underline">
          {label}
        </a>
      </dt>
    </div>
  );
}

function ProfileBody({ profile }: { profile: Profile }) {
  const rb = profile.regularBudget;
  const rbNow = rb.years[rb.years.length - 1];
  const pko = profile.peacekeeping;
  const rev = profile.cebRevenue;
  const recipient = profile.recipient;
  const rbFile = `regular-budget-contributors-${rbNow.year}.json`;
  const ceba = profile.cebAssessments;
  const pkoRevenue = rev?.byOrg.find((row) => row.code === "Peacekeeping Operations");
  const pkoCeb = ceba?.rows.find((row) => row.code === "Peacekeeping Operations");
  return (
    <>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          <Src kind="agent" from="Copy of the Member State profile">
            Seven figures from seven datasets, each with its own year and
            basis. They are not added. Select one to see its block.
          </Src>
        </p>
        <ShareBar name={profile.name} />
      </div>
      <dl className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Figure
          value={longMoney(formatBudget(rbNow.assessment))}
          from={`public/data/${rbFile}: assessment_amount`}
          href="#ms-rb"
          dataset={`UN Secretariat regular budget, ${rbNow.year}`}
          label={
            <>
              assessment · {rbNow.rate}% of the budget, {rankText(rbNow.rank)} ·{" "}
              <b style={{ color: STATUS[rbNow.status].color }}>
                {STATUS[rbNow.status].label.toLowerCase()}
              </b>
            </>
          }
        />
        <Figure
          value={pko ? longMoney(formatBudget(pko.net)) : "None"}
          from={pko ? `public/data/${pko.file}: net_assessment` : "no row in the dataset"}
          href="#ms-pko"
          dataset={`Peacekeeping assessments, ${profile.datasets.peacekeeping} (1 July to 30 June)`}
          label={pko ? `net assessment, ${rankText(pko.rank)}` : "no peacekeeping assessment"}
        />
        <Figure
          value={rev ? longMoney(formatBudget(rev.total)) : "None"}
          from={rev ? `public/data/${rev.file}: sum of contributions` : "no row in the dataset"}
          href="#ms-ceb"
          dataset={`CEB revenue by contributor, ${profile.datasets.cebRevenue}`}
          label={
            rev
              ? `revenue of ${rev.byOrg.length} UN System organizations from ${profile.name}`
              : "no revenue reported"
          }
        />
        <Figure
          value={
            ceba
              ? longMoney(formatBudget(ceba.rows.reduce((sum, row) => sum + row.assessed, 0)))
              : "None"
          }
          from={ceba ? `public/data/${ceba.file}: sum of rows[][1] assessed` : "no row in the dataset"}
          href="#ms-ceb-assessed"
          dataset={`CEB assessments voted and received, ${profile.datasets.cebAssessments}`}
          label={
            ceba
              ? `assessed by ${ceba.rows.length} organizations; received for the year: ${formatBudget(
                  ceba.rows.reduce((sum, row) => sum + row.received, 0),
                )}${ceba.rows.some((row) => row.sourceError) ? " (with rows that have a source error)" : ""}`
              : "no assessments listed"
          }
        />
        <Figure
          value={profile.trustFunds ? longMoney(formatBudget(profile.trustFunds.total)) : "None"}
          from={profile.trustFunds ? `public/data/${profile.trustFunds.file}: amount_usd` : "no row in the dataset"}
          href="#ms-tf"
          dataset={`Secretariat trust funds, ${profile.datasets.trustFunds}`}
          label={profile.trustFunds ? "to trust funds of the UN Secretariat (gross flows)" : "no trust-fund contributions"}
        />
        <Figure
          value={profile.mptf ? longMoney(formatBudget(profile.mptf.deposits)) : "None"}
          from={profile.mptf ? `public/data/${profile.mptf.file}: deposit` : "no row in the dataset"}
          href="#ms-mptf"
          dataset={`Multi-Partner Trust Fund Office (MPTF Office), ${profile.datasets.mptf}`}
          label={
            profile.mptf
              ? `deposited in ${profile.mptf.funds.length} pooled ${profile.mptf.funds.length === 1 ? "fund" : "funds"}`
              : "no deposits"
          }
        />
        <Figure
          value={recipient ? longMoney(formatBudget(recipient.total)) : "None"}
          from={recipient ? `public/data/${recipient.file}: total` : "no row in the dataset"}
          href="#ms-country"
          dataset={`CEB expenditure by country, ${profile.datasets.country}`}
          label={
            recipient
              ? `expenditure of UN System organizations in ${profile.name}`
              : "no expenditure reported in the country"
          }
        />
      </dl>
      {pko && (pkoRevenue || pkoCeb) && (
        <p className="mt-6 max-w-4xl text-sm leading-relaxed text-muted-foreground">
          <Src kind="agent" from="Copy of the Member State profile" note="Values: peacekeeping net_assessment; donors Peacekeeping Operations; ceb-assessments Peacekeeping Operations row">
            Peacekeeping shows in three blocks with three figures:{" "}
            {formatBudget(pko.net)} is the net assessment for{" "}
            {pko.period} (gross minus the staff assessment credit)
            {pkoRevenue
              ? `; ${formatBudget(pkoRevenue.total)} is the revenue that CEB reports for calendar year ${rev!.year}, gross`
              : ""}
            {pkoCeb
              ? `; ${formatBudget(pkoCeb.assessed)} assessed and ${formatBudget(pkoCeb.received)} received are the CEB figures for calendar year ${ceba!.year}`
              : ""}
            . The periods and the bases are different, so the figures are
            different. Do not add them.
          </Src>
        </p>
      )}

      <Block
        id="ms-rb"
        eyebrow={`UN Secretariat · regular budget · ${rb.years[0].year}–${rbNow.year}`}
        title={`${rbNow.rate}% of the regular budget`}
        light={` in ${rbNow.year}, ${STATUS[rbNow.status].label.toLowerCase()}`}
        file={rbFile}
        source={
          <Src kind="data" from={`public/data/${rbFile}: meta.sources`}>
            Assessments: {rb.sources.map((source, index) => (
              <span key={source.label}>
                {index > 0 && " · "}
                {source.url ? <a className="underline" href={source.url}>{source.label}</a> : source.label}
              </span>
            ))}
            . Payment status as on the honour roll of each year (as of{" "}
            {date(rbNow.asOf)} for {rbNow.year}); outstanding balances from the
            Fifth Committee presentation of the year, at their own date. In{" "}
            {rb.counts.year}: {rb.counts.onTime} Member States paid on time,{" "}
            {rb.counts.late} late, {rb.counts.notInFull} not in full.
          </Src>
        }
      >
        <ol className="flex flex-wrap gap-1.5" aria-label="Honour roll, year by year">
          {rb.years.map((year) => (
            <li
              key={year.year}
              className="flex min-w-[4.5rem] flex-col rounded-lg px-2.5 py-2 text-xs"
              style={{
                background: `color-mix(in oklab, ${STATUS[year.status].color} 14%, white)`,
                boxShadow: `inset 0 3px 0 ${STATUS[year.status].color}`,
              }}
            >
              <span className="font-semibold tabular-nums" {...srcAttrs("data", "public/data/regular-budget-contributors-<year>.json: meta.year")}>{year.year}</span>
              <Src kind="data" from="public/data/regular-budget-contributors-<year>.json: payment_status">
                {STATUS[year.status].short}
              </Src>
            </li>
          ))}
        </ol>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm tabular-nums">
            <caption className="sr-only">Regular budget assessment and payment, by year</caption>
            <thead className="text-xs text-muted-foreground" {...srcAttrs("agent", "Copy of the Member State profile")}>
              <tr>
                <th className="py-2 pr-4 font-medium">Year</th>
                <th className="py-2 pr-4 font-medium">Rate</th>
                <th className="py-2 pr-4 font-medium">Assessment</th>
                <th className="py-2 pr-4 font-medium">Paid in full</th>
                <th className="py-2 font-medium">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {[...rb.years].reverse().map((year) => (
                <tr key={year.year} className="border-t border-[#e8e4dc]">
                  <td className="py-2 pr-4 font-semibold" {...srcAttrs("data", `public/data/regular-budget-contributors-${year.year}.json: meta.year`)}>{year.year}</td>
                  <td className="py-2 pr-4" {...srcAttrs("data", `public/data/regular-budget-contributors-${year.year}.json: assessment_rate`)}>{year.rate}%</td>
                  <td className="py-2 pr-4">
                    <Src kind="data" from={`public/data/regular-budget-contributors-${year.year}.json: assessment_amount`}>
                      {formatBudget(year.assessment)}
                    </Src>
                  </td>
                  <td className="py-2 pr-4">
                    <Src kind="data" from={`public/data/regular-budget-contributors-${year.year}.json: payment_status, payment_date, meta.due_date`}>
                      {year.status === "not_paid_in_full"
                        ? `No (as of ${date(year.asOf)})`
                        : `${date(year.paymentDate)}${year.status === "paid_late" ? ` (due ${date(year.dueDate)})` : ""}`}
                    </Src>
                  </td>
                  <td className="py-2">
                    <Src kind="data" from={`public/data/regular-budget-outstanding-${year.year}.json: outstanding_amount`}>
                      {year.outstanding
                        ? `${formatBudget(year.outstanding.amount)} (${date(year.outstanding.asOf)})`
                        : "–"}
                    </Src>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      {pko ? (
        <Block
          id="ms-pko"
          eyebrow={`UN Secretariat · peacekeeping · ${pko.fiscalYear}`}
          title={longMoney(formatBudget(pko.net))}
          light={` net peacekeeping assessment for ${pko.period}`}
          file={pko.file}
          source={
            <Src kind="data" from={`public/data/${pko.file}: meta.source_page`}>
              Mission assessment documents of the Committee on Contributions (
              <a className="underline" href={pko.sources[0].url ?? undefined}>
                list
              </a>
              ). Gross {formatBudget(pko.gross)}; net = gross minus the staff
              assessment credit. Fiscal years run from 1 July to 30 June. No
              payment status in this dataset.
              {pko.sourceName
                ? ` The source of ${pko.fiscalYear} spells the name “${pko.sourceName}”; it is matched to ${profile.name}.`
                : ""}
            </Src>
          }
        >
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-semibold" {...srcAttrs("agent", "Copy of the Member State profile")}>By mission</h3>
              <Bars
                file={pko.file}
                field="missions[].net_assessment"
                rows={pko.missions.map((mission) => ({
                  key: mission.code,
                  label: (
                    <span title={mission.name}>
                      <b>{mission.code}</b> {mission.name}
                    </span>
                  ),
                  value: mission.net,
                }))}
              />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold" {...srcAttrs("agent", "Copy of the Member State profile")}>Year by year (net)</h3>
              <Bars
                file="peacekeeping-contributors-<year>.json"
                field="net_assessment"
                color="var(--data-ink-soft)"
                rows={pko.history.map((row) => ({
                  key: row.fiscalYear,
                  label: row.fiscalYear,
                  value: row.net,
                }))}
              />
            </div>
          </div>
        </Block>
      ) : (
        <Missing id="ms-pko" title="No peacekeeping assessment" file="peacekeeping-contributors-<latest>.json" text={`${profile.name} has no peacekeeping assessment for ${profile.datasets.peacekeeping}.`} />
      )}

      {rev ? (
        <Block
          id="ms-ceb"
          eyebrow={`UN System · revenue reported to CEB · ${rev.year}`}
          title={longMoney(formatBudget(rev.total))}
          light={` to ${rev.byOrg.length} organizations`}
          file={rev.file}
          source={
            <Src kind="agent" from="Copy of the Member State profile" note={`public/data/${rev.file}`}>
              What the organizations report to the UN System Chief Executives
              Board for Coordination (CEB) as revenue from {profile.name}. The
              lines “UN Secretariat” and “Peacekeeping Operations” hold the
              assessments above on another basis: do not add this block to the
              assessments.
            </Src>
          }
        >
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-semibold" {...srcAttrs("agent", "Copy of the Member State profile")}>By type of contribution</h3>
              <Bars
                file={rev.file}
                field="contributions[org][type], summed by type"
                rows={FUNDING_ORDER.filter((key) => rev.byType[key]).map((key) => ({
                  key,
                  label: FUNDING[key].label,
                  value: rev.byType[key],
                }))}
              />
              {rev.history.length > 1 && (
                <>
                  <h3 className="mt-8 mb-3 text-sm font-semibold" {...srcAttrs("agent", "Copy of the Member State profile")}>Year by year</h3>
                  <ol className="flex h-24 items-end gap-1" aria-label="Revenue from this Member State, year by year">
                    {rev.history.map((row) => {
                      const max = Math.max(...rev.history.map((item) => item.total));
                      return (
                        <li
                          key={row.year}
                          className="flex-1 rounded-t bg-[var(--data-navy-45)]"
                          style={{ height: `${Math.max(2, (row.total / max) * 100)}%` }}
                          title={`${row.year}: ${formatBudget(row.total)}`}
                          aria-label={`${row.year}: ${formatBudget(row.total)}`}
                        />
                      );
                    })}
                  </ol>
                  <p className="mt-1 flex justify-between text-xs text-muted-foreground">
                    <span>{rev.history[0].year}</span>
                    <span>{rev.history[rev.history.length - 1].year}</span>
                  </p>
                </>
              )}
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold" {...srcAttrs("agent", "Copy of the Member State profile")}>By organization</h3>
              <Bars
                file={rev.file}
                field="contributions[org], all types"
                rows={rev.byOrg.slice(0, 12).map((row) => ({
                  key: row.code,
                  label: (
                    <Link href={`/system/organizations/#entity=${encodeURIComponent(row.code)}`} className="hover:underline">
                      {row.name}
                    </Link>
                  ),
                  value: row.total,
                }))}
              />
              {rev.byOrg.length > 12 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  And {rev.byOrg.length - 12} more organizations.
                </p>
              )}
            </div>
          </div>
        </Block>
      ) : (
        <Missing id="ms-ceb" title="No revenue reported to CEB" file="donors-<latest>.json" text={`No UN System organization reports revenue from ${profile.name} to CEB for ${profile.datasets.cebRevenue}.`} />
      )}

      {profile.cebAssessments ? (
        <Block
          id="ms-ceb-assessed"
          eyebrow={`UN System · assessments voted and received · ${profile.cebAssessments.year}`}
          title="Assessed and received,"
          light=" organization by organization"
          file={profile.cebAssessments.file}
          source={
            <Src kind="data" from={`public/data/${profile.cebAssessments.file}: source`}>
              CEB statistics of assessments voted and received (
              <a className="underline" href={profile.cebAssessments.source.url ?? undefined}>
                source
              </a>
              ). Received in the year for that year, and received in the year
              for earlier years. A third view of assessments: do not add it to
              the blocks above.
            </Src>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm tabular-nums">
              <caption className="sr-only">Assessments voted and received by organization</caption>
              <thead className="text-xs text-muted-foreground" {...srcAttrs("agent", "Copy of the Member State profile")}>
                <tr>
                  <th className="py-2 pr-4 font-medium">Organization</th>
                  <th className="py-2 pr-4 text-right font-medium">Assessed</th>
                  <th className="py-2 pr-4 text-right font-medium">Received for {profile.cebAssessments.year}</th>
                  <th className="py-2 pr-4 text-right font-medium">Share</th>
                  <th className="py-2 text-right font-medium">Received for earlier years</th>
                </tr>
              </thead>
              <tbody>
                {profile.cebAssessments.rows.map((row) => (
                  <tr key={row.code} className="border-t border-[#e8e4dc]">
                    <td className="py-2 pr-4" {...srcAttrs("data", "public/data/entities.json: entity_long (by CEB code)")}>{row.name}</td>
                    <td className="py-2 pr-4 text-right">
                      <Src kind="data" from={`public/data/${profile.cebAssessments!.file}: rows[][1] assessed`}>
                        {formatBudget(row.assessed)}
                      </Src>
                    </td>
                    <td className="py-2 pr-4 text-right">
                      <Src kind="data" from={`public/data/${profile.cebAssessments!.file}: rows[][2] received current year`}>
                        {formatBudget(row.received)}
                      </Src>
                    </td>
                    <td className="py-2 pr-4 text-right" {...srcAttrs("data", "received / assessed (computed, same row)")}>
                      {row.sourceError ? (
                        <span className="text-[#710a03]" title={row.sourceError}>
                          Source error*
                        </span>
                      ) : (
                        pct(row.received, row.assessed)
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <Src kind="data" from={`public/data/${profile.cebAssessments!.file}: rows[][3] received prior years`}>
                        {formatBudget(row.receivedPrior)}
                      </Src>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {profile.cebAssessments.rows.some((row) => row.sourceError) && (
            <ul className="mt-4 grid gap-1 text-xs leading-relaxed text-[#710a03]">
              {profile.cebAssessments.rows
                .filter((row) => row.sourceError)
                .map((row) => (
                  <li key={row.code}>
                    <Src kind="data" from="data/ceb-assessments-source-errors.json (checked at build time)">
                      * {row.name}: {row.sourceError} The figures are shown as
                      published, with no share.
                    </Src>
                  </li>
                ))}
            </ul>
          )}
        </Block>
      ) : (
        <Missing id="ms-ceb-assessed" title="No CEB assessments" file="ceb-assessments-<latest>.json" text={`CEB lists no assessments of ${profile.name} for ${profile.datasets.cebAssessments}.`} />
      )}

      {profile.trustFunds ? (
        <Block
          id="ms-tf"
          eyebrow={`UN Secretariat · trust funds · ${profile.trustFunds.year}`}
          title={longMoney(formatBudget(profile.trustFunds.total))}
          light=" to trust funds of the Secretariat"
          file={profile.trustFunds.file}
          source={
            <Src kind="data" from={`public/data/${profile.trustFunds.file}: meta.source`}>
              <a className="underline" href={profile.trustFunds.source.url ?? undefined}>
                {profile.trustFunds.source.label}
              </a>
              . Gross flows to funds, net of refunds; not cash received.
            </Src>
          }
        >
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-semibold" {...srcAttrs("agent", "Copy of the Member State profile")}>By office</h3>
              <Bars
                file={profile.trustFunds.file}
                field="destinations[].flows[].amount_usd, by entity_code"
                rows={profile.trustFunds.byEntity.slice(0, 10).map((row) => ({
                  key: row.code,
                  label: (
                    <>
                      {row.code === "OTHER" || row.code === "Not mapped" ? (
                        row.name
                      ) : row.name === row.code ? (
                        <b>{row.code}</b>
                      ) : (
                        <>
                          <b>{row.code}</b> {row.name}
                        </>
                      )}{" "}
                      <span className="text-muted-foreground">
                        · {row.funds} {row.funds === 1 ? "fund" : "funds"}
                      </span>
                    </>
                  ),
                  value: row.amount,
                }))}
              />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold" {...srcAttrs("agent", "Copy of the Member State profile")}>By type of flow</h3>
              <Bars
                file={profile.trustFunds.file}
                field="flows[].amount_usd, by label"
                color="var(--data-ink-soft)"
                rows={profile.trustFunds.byType.map((row) => ({
                  key: row.label,
                  label: row.label,
                  value: row.amount,
                }))}
              />
            </div>
          </div>
        </Block>
      ) : (
        <Missing id="ms-tf" title="No Secretariat trust funds" file="trust-fund-contributors-<latest>.json" text={`${profile.name} made no contributions to trust funds of the UN Secretariat in ${profile.datasets.trustFunds}.`} />
      )}

      {profile.mptf ? (
        <Block
          id="ms-mptf"
          eyebrow={`Multi-Partner Trust Fund Office · ${profile.mptf.year}`}
          title={longMoney(formatBudget(profile.mptf.deposits))}
          light={` deposited in ${profile.mptf.funds.length} pooled ${profile.mptf.funds.length === 1 ? "fund" : "funds"}`}
          file={profile.mptf.file}
          source={
            <Src kind="agent" from="Copy of the Member State profile" note={`public/data/${profile.mptf.file}: funds[].contributors[] (sourceType GOVERNMENT, portalName)`}>
              Deposits of the Government of {profile.name} as the
              Multi-Partner Trust Fund Office (MPTF Office) reports them. The
              funds pass the money on to UN organizations, so it shows again in
              their revenue above.
            </Src>
          }
        >
          <Bars
            file={profile.mptf.file}
            field="funds[id].contributors[].deposit"
            rows={profile.mptf.funds.slice(0, 10).map((fund) => ({
              key: fund.id,
              label: (
                <Link href={`/system/pooled-funds/?year=${profile.mptf!.year}#fund=${encodeURIComponent(`${fund.id}@${profile.mptf!.year}`)}`} className="hover:underline">
                  {fund.name}
                </Link>
              ),
              value: fund.deposit,
            }))}
          />
        </Block>
      ) : (
        <Missing id="ms-mptf" title="No deposits with the Multi-Partner Trust Fund Office" file="pooled-funds-<latest>.json" text={`${profile.name} made no deposits to Multi-Partner Trust Fund Office (MPTF Office) funds in ${profile.datasets.mptf}.`} />
      )}

      {recipient ? (
        <Block
          id="ms-country"
          eyebrow={`UN System · expenditure in the country · ${recipient.year}`}
          title={longMoney(formatBudget(recipient.total))}
          light={` expenditure in ${profile.name}`}
          file={recipient.file}
          source={
            <Src kind="agent" from="Copy of the Member State profile" note={`public/data/${recipient.file}: total, entities; uninfo-countries-index.json`}>
              Expenditure that UN System organizations report to CEB by
              country. {recipient.programmeCountry
                ? `${profile.name} has a UN country team with a Cooperation Framework (UNINFO).`
                : `${profile.name} has no UNINFO country profile of its own.`}{" "}
              The other side of the money: not to be added to or set off
              against the blocks above.
            </Src>
          }
        >
          <Bars
            file={recipient.file}
            field="entities[org]"
            color="#5b5852"
            rows={recipient.byOrg.slice(0, 12).map((row) => ({
              key: row.code,
              label: row.name,
              value: row.amount,
            }))}
          />
          <p className="mt-5 print:hidden">
            <Link
              href={`/system/locations/#country=${profile.iso3}`}
              className="inline-flex items-center gap-1 text-sm font-medium text-[var(--link)] hover:underline"
            >
              Open {profile.name} on the map <ArrowRight aria-hidden className="size-4" />
            </Link>
          </p>
        </Block>
      ) : (
        <Missing id="ms-country" title="No expenditure in the country" file="country-expenses-<latest>.json" text={`No UN System organization reports expenditure in ${profile.name} to CEB for ${profile.datasets.country}.`} />
      )}

      <section className="mt-16 rounded-2xl bg-[#f7f5f1] p-6 text-sm leading-relaxed text-muted-foreground">
        <h2 className="mb-2 font-semibold text-foreground" {...srcAttrs("agent", "Copy of the Member State profile")}>About these figures</h2>
        <Src kind="agent" from="Copy of the Member State profile" note="Match: src/data/member-states.json (scripts/prepare-member-states.mjs)">
          Each block is its own dataset, with its own year and basis: assessments are
          what is owed, CEB revenue is what organizations report as received,
          trust-fund flows are gross, MPTF Office deposits pass on to other
          organizations, and country expenditure is the other side. That is
          why this page never adds them. Names are matched exactly to the 193
          Member States of the regular budget list (ISO code {profile.iso3}).
        </Src>
      </section>
    </>
  );
}

function Missing({ id, title, text, file }: { id: string; title: string; text: string; file: string }) {
  return (
    <section aria-labelledby={id} className="mt-14 border-t border-[#e8e4dc] pt-8 sm:mt-16">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        <Src kind="agent" from="Copy of the Member State profile" note={`No row in public/data/${file}`}>
          {text}
        </Src>
      </p>
    </section>
  );
}
