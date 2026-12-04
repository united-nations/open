import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../public/data/manifest.json";
import type { ContributorData } from "@/lib/contributors";

/* Data of the "Contributor profile" version of /system/contributors, read
 * at build time. Two datasets, kept apart and never added:
 * - CEB revenue by contributor (donors-YYYY): the picker list here; the
 *   amounts of one contributor are loaded in the browser.
 * - The UN Secretariat's regular-budget assessments and honour roll
 *   (regular-budget-contributors-YYYY, -outstanding-YYYY): Member States
 *   only, embedded here because the files are small.
 * Contributors are keyed by name in both. The match is exact; the summary
 * says what does not match. */

const read = <T>(file: string): T =>
  JSON.parse(
    readFileSync(path.join(process.cwd(), "public", "data", file), "utf8"),
  ) as T;

type RbContributors = {
  meta: { year: number; as_of: string; due_date: string };
  contributors: {
    name: string;
    assessment_rate: number;
    assessment_amount: number;
    payment_status: "paid_on_time" | "paid_late" | "not_paid_in_full";
    payment_date: string | null;
  }[];
};
type RbOutstanding = {
  meta: { year: number; as_of: string };
  contributors: { name: string; outstanding_amount: number }[];
};

export type PickerEntry = {
  name: string;
  /** "member" from the Secretariat list of Member States; else CEB status. */
  kind: "member" | "government" | "other";
  /** CEB total of the latest year where it is a named contributor. */
  latest: number;
  latestYear: number;
};

export type RegularBudgetYear = {
  year: number;
  asOf: string;
  dueDate: string;
  rate: number;
  assessment: number;
  status: "paid_on_time" | "paid_late" | "not_paid_in_full";
  paymentDate: string | null;
  /** Outstanding balance at another date (asOf of that file). */
  outstanding: { amount: number; asOf: string } | null;
};

export function contributorProfileData() {
  const years = manifest.donors.years;
  const latestBy = new Map<string, { total: number; year: number }>();
  const cebStatus = new Map<string, string>();
  for (const year of years) {
    const donors = read<Record<string, ContributorData>>(`donors-${year}.json`);
    for (const [name, donor] of Object.entries(donors)) {
      if (donor.record_kind !== "reported_named") continue;
      let total = 0;
      for (const row of Object.values(donor.contributions))
        for (const value of Object.values(row)) total += value;
      latestBy.set(name, { total, year });
      cebStatus.set(name, donor.status);
    }
  }

  const regularBudget = new Map<string, RegularBudgetYear[]>();
  const rbYears = manifest.regularBudgetContributors.years;
  for (const year of rbYears) {
    const file = read<RbContributors>(
      `regular-budget-contributors-${year}.json`,
    );
    const outstanding = manifest.regularBudgetOutstanding.years.includes(year)
      ? read<RbOutstanding>(`regular-budget-outstanding-${year}.json`)
      : null;
    for (const row of file.contributors) {
      const owed = outstanding?.contributors.find(
        (item) => item.name === row.name,
      );
      const list = regularBudget.get(row.name) ?? [];
      list.push({
        year,
        asOf: file.meta.as_of,
        dueDate: file.meta.due_date,
        rate: row.assessment_rate,
        assessment: row.assessment_amount,
        status: row.payment_status,
        paymentDate: row.payment_date,
        outstanding:
          owed && outstanding
            ? { amount: owed.outstanding_amount, asOf: outstanding.meta.as_of }
            : null,
      });
      regularBudget.set(row.name, list);
    }
  }

  const memberStates = [...regularBudget.keys()];
  const picker: PickerEntry[] = [...latestBy]
    .map(([name, latest]) => ({
      name,
      kind: regularBudget.has(name)
        ? ("member" as const)
        : cebStatus.get(name) === "organization"
          ? ("other" as const)
          : ("government" as const),
      latest: Math.round(latest.total),
      latestYear: latest.year,
    }))
    .sort((a, b) => b.latest - a.latest);

  // Organization names for the "to whom" list (CEB codes of this site).
  const trends = read<{ entities: Record<string, unknown> }>(
    "entity-trends.json",
  );
  const entities =
    read<{ entity: string; entity_long: string }[]>("entities.json");
  const organizations = Object.fromEntries(
    Object.keys(trends.entities).map((code) => [
      code,
      entities.find((row) => row.entity === code)?.entity_long ?? code,
    ]),
  );

  return {
    years,
    organizations,
    defaultYear: manifest.donors.default,
    picker,
    regularBudget: Object.fromEntries(regularBudget),
    match: {
      memberStates: memberStates.length,
      matched: memberStates.filter((name) => latestBy.has(name)).length,
      notInCeb: memberStates.filter((name) => !latestBy.has(name)),
      /** Member States that CEB does not mark as Member States. */
      cebStatusDiffers: memberStates.filter(
        (name) => latestBy.has(name) && cebStatus.get(name) !== "member",
      ),
    },
  };
}

export type ContributorProfileData = ReturnType<typeof contributorProfileData>;
