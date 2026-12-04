import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../public/data/manifest.json";
import crosswalk from "@/data/member-states.json";
import type { ContributorData } from "@/lib/contributors";

/* The Member State profile (version "Member State profile" of
 * /system/contributors): everything one Member State does across the UN
 * Secretariat and the UN System, read at build time from eight datasets
 * and written as one small JSON file per Member State
 * (/profiles/member-states/<ISO3>.json, a static route).
 *
 * Every block keeps its own dataset, year and basis. Nothing is added
 * across blocks: an assessment is what is owed, CEB revenue is what
 * organizations report as received (it already holds the assessments on
 * another basis), trust-fund flows are gross, and MPTF Office deposits are
 * passed on to organizations and show again in their revenue. Names are
 * matched exactly through src/data/member-states.json (ISO codes and the
 * four 2025 peacekeeping spellings). */

const read = <T>(file: string): T =>
  JSON.parse(
    readFileSync(path.join(process.cwd(), "public", "data", file), "utf8"),
  ) as T;

export type MemberState = (typeof crosswalk.memberStates)[number];
export const memberStates: MemberState[] = crosswalk.memberStates;

type Status = "paid_on_time" | "paid_late" | "not_paid_in_full";
type Source = { label: string; url: string | null };

export type MemberStateProfile = {
  name: string;
  iso2: string;
  iso3: string;
  /** Year (or fiscal year) of each dataset, also when this State has no
   * row in it (for the "no row" text). */
  datasets: {
    peacekeeping: string;
    cebRevenue: number;
    cebAssessments: number;
    trustFunds: number;
    mptf: number;
    country: number;
  };
  regularBudget: {
    file: string;
    years: {
      year: number;
      rate: number;
      assessment: number;
      status: Status;
      paymentDate: string | null;
      dueDate: string;
      asOf: string;
      /** Rank by assessment (1 = largest) among the 193. */
      rank: number;
      outstanding: { amount: number; asOf: string } | null;
    }[];
    counts: { year: number; onTime: number; late: number; notInFull: number };
    sources: Source[];
  };
  peacekeeping: {
    file: string;
    fiscalYear: string;
    period: string;
    /** The name in the source when it differs (2025 export). */
    sourceName: string | null;
    gross: number;
    net: number;
    rank: number;
    missions: { code: string; name: string; net: number }[];
    history: { fiscalYear: string; net: number }[];
    sources: Source[];
  } | null;
  cebRevenue: {
    file: string;
    year: number;
    total: number;
    byType: Record<string, number>;
    byOrg: { code: string; name: string; total: number; types: Record<string, number> }[];
    history: { year: number; total: number }[];
    cebStatus: string | null;
  } | null;
  cebAssessments: {
    file: string;
    year: number;
    rows: {
      code: string;
      name: string;
      assessed: number;
      received: number;
      receivedPrior: number;
      /** A known error of the source (data/ceb-assessments-source-errors.json). */
      sourceError: string | null;
    }[];
    source: Source;
  } | null;
  trustFunds: {
    file: string;
    year: number;
    total: number;
    byType: { label: string; amount: number }[];
    byEntity: { code: string; name: string; amount: number; funds: number }[];
    source: Source;
  } | null;
  mptf: {
    file: string;
    year: number;
    deposits: number;
    funds: { id: string; name: string; deposit: number }[];
  } | null;
  recipient: {
    file: string;
    year: number;
    total: number;
    byOrg: { code: string; name: string; amount: number }[];
    /** Has a UNINFO country profile (a UN country team with a
     * Cooperation Framework). */
    programmeCountry: boolean;
  } | null;
};

const latest = (key: keyof typeof manifest) =>
  (manifest[key] as { default: number }).default;
const years = (key: keyof typeof manifest) =>
  (manifest[key] as { years: number[] }).years;

const TREND_FIELDS = [
  "assessed",
  "voluntary_unearmarked",
  "voluntary_earmarked",
  "other",
  "unresolved",
] as const;

/** Names for trust-fund destinations whose source name is only the code. */
const TF_NAMES: Record<string, string> = {
  AMISOM: "African Union Mission in Somalia",
  HSU: "Human Security Unit",
  JPO: "Junior Professional Officers Programme",
  MICT: "International Residual Mechanism for Criminal Tribunals",
  OPGA: "Office of the President of the General Assembly",
  "OSESG-GL": "Office of the Special Envoy of the Secretary-General for the Great Lakes Region",
  "OSESG-Myanmar": "Office of the Special Envoy of the Secretary-General on Myanmar",
  "OSESG-Yemen": "Office of the Special Envoy of the Secretary-General for Yemen",
  UNAKRT: "United Nations Assistance to the Khmer Rouge Trials",
  UNAMID: "African Union-United Nations Hybrid Operation in Darfur",
  UNITAD: "United Nations Investigative Team to Promote Accountability for Crimes Committed by Da'esh/ISIL",
  UNITAMS: "United Nations Integrated Transition Assistance Mission in Sudan",
  UNMAS: "United Nations Mine Action Service",
};

let cache: Map<string, MemberStateProfile> | null = null;

/** All 193 profiles, built once per build. */
export function memberStateProfiles() {
  if (cache) return cache;
  const entities = read<{ entity: string; entity_long: string }[]>(
    "entities.json",
  );
  const orgName = (code: string) =>
    entities.find((row) => row.entity === code)?.entity_long || code;
  const nameOf = new Map<string, string>();
  for (const state of memberStates) {
    nameOf.set(state.name, state.name);
    for (const alias of state.aliases) nameOf.set(alias, state.name);
  }

  // A: regular budget assessments, honour roll; A2 outstanding.
  type RbFile = {
    meta: {
      year: number;
      as_of: string;
      due_date: string;
      paid_on_time_count: number;
      paid_late_count: number;
      not_paid_in_full_count: number;
      sources?: {
        assessment_document?: { symbol: string; url: string };
        honour_roll?: { url: string };
      };
    };
    contributors: {
      name: string;
      assessment_rate: number;
      assessment_amount: number;
      payment_status: Status;
      payment_date: string | null;
    }[];
  };
  type Outstanding = {
    meta: { as_of: string };
    contributors: { name: string; outstanding_amount: number }[];
  };
  const rb = new Map<string, MemberStateProfile["regularBudget"]["years"]>();
  const rbYears = years("regularBudgetContributors");
  const rbLatest = latest("regularBudgetContributors");
  let rbMeta: RbFile["meta"] | null = null;
  for (const year of rbYears) {
    const file = read<RbFile>(`regular-budget-contributors-${year}.json`);
    if (year === rbLatest) rbMeta = file.meta;
    const owed = years("regularBudgetOutstanding").includes(year)
      ? read<Outstanding>(`regular-budget-outstanding-${year}.json`)
      : null;
    const ranked = [...file.contributors].sort(
      (a, b) => b.assessment_amount - a.assessment_amount,
    );
    for (const row of file.contributors) {
      const name = nameOf.get(row.name);
      if (!name) throw new Error(`Regular budget ${year}: unknown ${row.name}`);
      const debt = owed?.contributors.find((item) => item.name === row.name);
      const list = rb.get(name) ?? [];
      list.push({
        year,
        rate: row.assessment_rate,
        assessment: row.assessment_amount,
        status: row.payment_status,
        paymentDate: row.payment_date,
        dueDate: file.meta.due_date,
        asOf: file.meta.as_of,
        rank: ranked.indexOf(row) + 1,
        outstanding:
          debt && owed
            ? { amount: debt.outstanding_amount, asOf: owed.meta.as_of }
            : null,
      });
      rb.set(name, list);
    }
  }
  if (!rbMeta) throw new Error("No regular budget file of the latest year");

  // B: peacekeeping assessments (July–June fiscal years).
  type PkoFile = {
    meta: { fiscal_year: string; period: string; source_page: string };
    contributors: {
      name: string;
      gross_assessment: number;
      net_assessment: number;
      missions: { code: string; name: string; net_assessment: number }[];
    }[];
  };
  const pkoYear = latest("peacekeepingContributors");
  const pkoHistory = new Map<string, { fiscalYear: string; net: number }[]>();
  let pkoLatest: PkoFile | null = null;
  for (const year of years("peacekeepingContributors")) {
    const file = read<PkoFile>(`peacekeeping-contributors-${year}.json`);
    if (year === pkoYear) pkoLatest = file;
    for (const row of file.contributors) {
      const name = nameOf.get(row.name);
      if (!name) throw new Error(`Peacekeeping ${year}: unknown ${row.name}`);
      const list = pkoHistory.get(name) ?? [];
      list.push({ fiscalYear: file.meta.fiscal_year, net: row.net_assessment });
      pkoHistory.set(name, list);
    }
  }
  if (!pkoLatest) throw new Error("No peacekeeping file of the latest year");
  const pkoRanked = [...pkoLatest.contributors].sort(
    (a, b) => b.net_assessment - a.net_assessment,
  );

  // C: CEB revenue by contributor; history from contributor-trends.
  const donorsYear = latest("donors");
  const donors = read<Record<string, ContributorData>>(`donors-${donorsYear}.json`);
  const trends = read<{
    contributors: Record<
      string,
      { year: number; total?: number; available?: boolean; [key: string]: unknown }[]
    >;
  }>("contributor-trends.json");

  // D: CEB assessments voted and received.
  const cebYear = latest("cebAssessments");
  const ceb = read<{
    source: string;
    sha256: string;
    contributors: { name: string; rows: [string, number, number, number][] }[];
  }>(`ceb-assessments-${cebYear}.json`);
  const cebErrors = checkCebAssessments(ceb, cebYear, donors);

  // E: Secretariat trust funds (financial statements).
  const tfYear = latest("trustFundContributors");
  const tf = read<{
    meta: { source: { symbol: string; url: string } };
    contributors: {
      name: string;
      amount_usd: number;
      flows: { label: string; amount_usd: number }[];
      destinations?: {
        fund_code: string;
        entity_code: string | null;
        entity_name: string | null;
        flows: { amount_usd: number }[];
      }[];
    }[];
  }>(`trust-fund-contributors-${tfYear}.json`);

  // F: MPTF Office deposits (government contributors).
  const mptfYear = latest("pooledFunds");
  const pooled = read<{
    funds: Record<
      string,
      {
        contributors: {
          portalName: string | null;
          sourceType: string | null;
          deposit: number;
        }[];
      }
    >;
  }>(`pooled-funds-${mptfYear}.json`);
  const fundNames = read<{ funds: Record<string, { name: string }> }>(
    "pooled-funds.json",
  ).funds;

  // H: expenditure in the country (recipient side); UNINFO profiles.
  const countryYear = latest("countryExpenses");
  const countries = read<
    { iso3: string; total: number; entities: Record<string, number> }[]
  >(`country-expenses-${countryYear}.json`);
  const uninfo = read<Record<string, unknown>>("uninfo-countries-index.json");

  const out = new Map<string, MemberStateProfile>();
  for (const state of memberStates) {
    const rbYearsOf = (rb.get(state.name) ?? []).sort((a, b) => a.year - b.year);
    if (!rbYearsOf.length) throw new Error(`No regular budget for ${state.name}`);

    const pkoRow = pkoLatest.contributors.find(
      (row) => nameOf.get(row.name) === state.name,
    );
    const donor = donors[state.name];
    const revenueRows =
      donor?.record_kind === "reported_named"
        ? Object.entries(donor.contributions)
            .map(([code, types]) => ({
              code,
              name: orgName(code),
              types,
              total: Object.values(types).reduce((sum, value) => sum + value, 0),
            }))
            .filter((row) => row.total !== 0)
            .sort((a, b) => b.total - a.total)
        : [];
    const byType: Record<string, number> = {};
    for (const row of revenueRows)
      for (const [type, value] of Object.entries(row.types))
        byType[type] = (byType[type] ?? 0) + value;

    const cebRow = ceb.contributors.find((row) => row.name === state.name);
    const tfRow = tf.contributors.find(
      (row) => nameOf.get(row.name) === state.name,
    );
    const tfEntities = new Map<
      string,
      { code: string; name: string; amount: number; funds: Set<string> }
    >();
    for (const destination of tfRow?.destinations ?? []) {
      const code = destination.entity_code ?? "Not mapped";
      const item = tfEntities.get(code) ?? {
        code,
        name:
          code === "OTHER" || !destination.entity_name
            ? "Other funds (not mapped to one office)"
            : destination.entity_name === code && TF_NAMES[code]
              ? TF_NAMES[code]
              : destination.entity_name,
        amount: 0,
        funds: new Set<string>(),
      };
      item.amount += destination.flows.reduce(
        (sum, flow) => sum + flow.amount_usd,
        0,
      );
      item.funds.add(destination.fund_code);
      tfEntities.set(code, item);
    }
    const tfTypes = new Map<string, number>();
    for (const flow of tfRow?.flows ?? [])
      tfTypes.set(flow.label, (tfTypes.get(flow.label) ?? 0) + flow.amount_usd);

    const mptfFunds = Object.entries(pooled.funds)
      .map(([id, fund]) => ({
        id,
        name: fundNames[id]?.name ?? id,
        deposit: fund.contributors
          .filter(
            (row) =>
              row.portalName === state.name && row.sourceType === "GOVERNMENT",
          )
          .reduce((sum, row) => sum + row.deposit, 0),
      }))
      .filter((fund) => Math.abs(fund.deposit) >= 0.5)
      .sort((a, b) => b.deposit - a.deposit);

    const country = countries.find((row) => row.iso3 === state.iso3);
    const trendRows = trends.contributors[state.name] ?? [];

    out.set(state.iso3, {
      name: state.name,
      iso2: state.iso2,
      iso3: state.iso3,
      datasets: {
        peacekeeping: pkoLatest.meta.fiscal_year,
        cebRevenue: donorsYear,
        cebAssessments: cebYear,
        trustFunds: tfYear,
        mptf: mptfYear,
        country: countryYear,
      },
      regularBudget: {
        file: "regular-budget-contributors-<year>.json, regular-budget-outstanding-<year>.json",
        years: rbYearsOf,
        counts: {
          year: rbMeta.year,
          onTime: rbMeta.paid_on_time_count,
          late: rbMeta.paid_late_count,
          notInFull: rbMeta.not_paid_in_full_count,
        },
        sources: [
          ...(rbMeta.sources?.assessment_document
            ? [
                {
                  label: rbMeta.sources.assessment_document.symbol,
                  url: rbMeta.sources.assessment_document.url,
                },
              ]
            : []),
          ...(rbMeta.sources?.honour_roll
            ? [{ label: "Honour roll", url: rbMeta.sources.honour_roll.url }]
            : []),
        ],
      },
      peacekeeping: pkoRow
        ? {
            file: `peacekeeping-contributors-${pkoYear}.json`,
            fiscalYear: pkoLatest.meta.fiscal_year,
            period: pkoLatest.meta.period,
            sourceName: pkoRow.name === state.name ? null : pkoRow.name,
            gross: pkoRow.gross_assessment,
            net: pkoRow.net_assessment,
            rank: pkoRanked.indexOf(pkoRow) + 1,
            missions: pkoRow.missions
              .map((mission) => ({
                code: mission.code,
                name: mission.name,
                net: mission.net_assessment,
              }))
              .sort((a, b) => b.net - a.net),
            history: pkoHistory.get(state.name) ?? [],
            sources: [
              { label: "Assessment documents", url: pkoLatest.meta.source_page },
            ],
          }
        : null,
      cebRevenue: revenueRows.length
        ? {
            file: `donors-${donorsYear}.json`,
            year: donorsYear,
            total: revenueRows.reduce((sum, row) => sum + row.total, 0),
            byType,
            byOrg: revenueRows,
            history: trendRows
              .filter((row) => row.available !== false)
              .map((row) => ({
                year: row.year,
                total:
                  typeof row.total === "number"
                    ? row.total
                    : TREND_FIELDS.reduce(
                        (sum, key) => sum + (Number(row[key]) || 0),
                        0,
                      ),
              }))
              .sort((a, b) => a.year - b.year),
            cebStatus: donor?.status ?? null,
          }
        : null,
      cebAssessments: cebRow
        ? {
            file: `ceb-assessments-${cebYear}.json`,
            year: cebYear,
            rows: cebRow.rows
              .map(([code, assessed, received, prior]) => ({
                code,
                name: orgName(code),
                assessed,
                received,
                receivedPrior: prior,
                sourceError: cebErrors.get(`${state.name}|${code}`) ?? null,
              }))
              .sort((a, b) => b.assessed - a.assessed),
            source: { label: "CEB assessments voted and received", url: ceb.source },
          }
        : null,
      trustFunds: tfRow
        ? {
            file: `trust-fund-contributors-${tfYear}.json`,
            year: tfYear,
            total: tfRow.amount_usd,
            byType: [...tfTypes]
              .map(([label, amount]) => ({ label, amount }))
              .sort((a, b) => b.amount - a.amount),
            byEntity: [...tfEntities.values()]
              .map((item) => ({
                code: item.code,
                name: item.name,
                amount: item.amount,
                funds: item.funds.size,
              }))
              .filter((item) => item.amount !== 0)
              .sort((a, b) => b.amount - a.amount),
            source: {
              label: "Financial statements of the United Nations, 2025 (schedules of voluntary contributions)",
              url: tf.meta.source.url,
            },
          }
        : null,
      mptf: mptfFunds.length
        ? {
            file: `pooled-funds-${mptfYear}.json`,
            year: mptfYear,
            deposits: mptfFunds.reduce((sum, fund) => sum + fund.deposit, 0),
            funds: mptfFunds,
          }
        : null,
      recipient: country
        ? {
            file: `country-expenses-${countryYear}.json`,
            year: countryYear,
            total: country.total,
            byOrg: Object.entries(country.entities)
              .map(([code, amount]) => ({ code, name: orgName(code), amount }))
              .filter((row) => row.amount !== 0)
              .sort((a, b) => b.amount - a.amount),
            programmeCountry: state.iso3 in uninfo,
          }
        : null,
    });
  }
  cache = out;
  return out;
}

type CebAssessmentsFile = {
  sha256: string;
  contributors: { name: string; rows: [string, number, number, number][] }[];
};
type SourceErrorList = {
  workbookSha256: string;
  rows: {
    year: number;
    contributor: string;
    code: string;
    sheetRow: number;
    check: "received" | "assessed";
    reason: string;
  }[];
};

/** Build-time checks of the CEB assessments of the Member States. Two
 * rules: (1) received for the year <= 1.5 x assessed; (2) the assessment of
 * one organization <= the State's total "Assessed" revenue that CEB reports
 * in donors-<year>.json. A failing row stops the build, unless the reviewed
 * list data/ceb-assessments-source-errors.json names it (a known error of
 * the source workbook). A listed row that no longer fails also stops the
 * build, so the list cannot go stale. Nothing is clamped or dropped: the
 * listed rows are shown with their note. Returns "name|code" -> note. */
export function checkCebAssessments(
  ceb: CebAssessmentsFile,
  year: number,
  donors: Record<string, ContributorData>,
): Map<string, string> {
  const list = JSON.parse(
    readFileSync(
      path.join(process.cwd(), "data", "ceb-assessments-source-errors.json"),
      "utf8",
    ),
  ) as SourceErrorList;
  const known = list.rows.filter((row) => row.year === year);
  if (known.length && list.workbookSha256 !== ceb.sha256)
    throw new Error(
      `CEB assessments ${year}: the workbook changed (sha256 ${ceb.sha256}); review data/ceb-assessments-source-errors.json again`,
    );
  const isMember = new Set(memberStates.map((state) => state.name));
  const failures: string[] = [];
  const found = new Map<string, string>();
  for (const contributor of ceb.contributors) {
    if (!isMember.has(contributor.name)) continue;
    const donor = donors[contributor.name];
    const assessedRevenue =
      donor?.record_kind === "reported_named"
        ? Object.values(donor.contributions).reduce(
            (sum, types) => sum + (types.Assessed ?? 0),
            0,
          )
        : null;
    for (const [code, assessed, received] of contributor.rows) {
      const failed: ("received" | "assessed")[] = [];
      if (received > 1.5 * assessed) failed.push("received");
      if (assessedRevenue !== null && assessed > assessedRevenue)
        failed.push("assessed");
      for (const check of failed) {
        const entry = known.find(
          (row) =>
            row.contributor === contributor.name &&
            row.code === code &&
            row.check === check,
        );
        if (!entry) {
          failures.push(
            check === "received"
              ? `${contributor.name} / ${code}: received ${received} > 1.5 x assessed ${assessed}`
              : `${contributor.name} / ${code}: assessed ${assessed} > all assessed revenue ${assessedRevenue} in donors-${year}.json`,
          );
          continue;
        }
        found.set(
          `${contributor.name}|${code}`,
          `Not plausible in the source (CEB workbook, sheet “Data”, row ${entry.sheetRow}): ${entry.reason}`,
        );
      }
    }
  }
  for (const row of known)
    if (!found.has(`${row.contributor}|${row.code}`))
      failures.push(
        `${row.contributor} / ${row.code}: listed as a source error but passes the checks now; remove it from data/ceb-assessments-source-errors.json`,
      );
  if (failures.length)
    throw new Error(
      `CEB assessments ${year} fail the build checks:\n${failures.join("\n")}`,
    );
  return found;
}
