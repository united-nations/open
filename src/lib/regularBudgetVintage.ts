/**
 * Regular-budget outstanding balances by assessment year: an ESTIMATE made by
 * python/30-export_regular_budget_vintage_estimate.py (oldest-first rule).
 */

export interface VintageSnapshot {
  year: number;
  as_of: string;
  total_outstanding: number;
  by_vintage: Record<string, number>;
  settled_since_previous: Record<string, number> | null;
  assessed_in_year: number | null;
}

export interface VintageContributor {
  name: string;
  /** Set for states with a multi-year payment plan (see python/30). */
  payment_plan_note?: string;
  snapshots: {
    year: number;
    outstanding: number;
    /** Zero vintages are left out. */
    by_vintage: Record<string, number>;
    settled_since_previous: Record<string, number> | null;
  }[];
}

export interface RegularBudgetVintageEstimate {
  meta: {
    title: string;
    estimate: true;
    estimate_label: string;
    currency: "USD";
    snapshot_years: number[];
    /** Oldest first. */
    vintages: string[];
    vintage_labels: Record<string, string>;
    settled_label: string;
    method: string;
    assumptions: string[];
    sources: { label: string; url: string }[];
    payment_plan_states: string[];
  };
  snapshots: VintageSnapshot[];
  /** All Member States. */
  contributors: VintageContributor[];
}

export interface VintageRow {
  year: number;
  asOf: string;
  total: number;
  /** One value per vintage key; zero when nothing is open. */
  byVintage: Record<string, number>;
  /** Null for the first snapshot. */
  settled: number | null;
}

/**
 * Rows for all Member States (empty `names`) or for the sum of the named
 * states. Throws when a name is not in the file.
 */
export function vintageRows(
  data: RegularBudgetVintageEstimate,
  names: string[] = [],
): VintageRow[] {
  const zero = () =>
    Object.fromEntries(data.meta.vintages.map((key) => [key, 0]));
  if (!names.length)
    return data.snapshots.map((snapshot) => ({
      year: snapshot.year,
      asOf: snapshot.as_of,
      total: snapshot.total_outstanding,
      byVintage: { ...zero(), ...snapshot.by_vintage },
      settled: sumValues(snapshot.settled_since_previous),
    }));
  const states = names.map((name) => {
    const state = data.contributors.find((row) => row.name === name);
    if (!state) throw new Error(`No vintage estimate for ${name}`);
    return state;
  });
  return data.snapshots.map((snapshot, index) => {
    const byVintage = zero();
    let total = 0;
    let settled: number | null = index === 0 ? null : 0;
    for (const state of states) {
      const row = state.snapshots.find((item) => item.year === snapshot.year);
      if (!row) throw new Error(`${state.name}: no ${snapshot.year} snapshot`);
      total += row.outstanding;
      for (const [key, value] of Object.entries(row.by_vintage))
        byVintage[key] += value;
      if (settled !== null)
        settled += sumValues(row.settled_since_previous) ?? 0;
    }
    return {
      year: snapshot.year,
      asOf: snapshot.as_of,
      total,
      byVintage,
      settled,
    };
  });
}

function sumValues(values: Record<string, number> | null) {
  return values === null
    ? null
    : Object.values(values).reduce((sum, value) => sum + value, 0);
}

/**
 * Sequential colours from the outstanding-balance colour: the newest
 * assessment year is the lightest, the oldest the darkest.
 */
export function vintageColors(vintages: string[]): Record<string, string> {
  const last = Math.max(1, vintages.length - 1);
  return Object.fromEntries(
    vintages.map((key, index) => {
      const age = (last - index) / last;
      const mix =
        age <= 0.5
          ? `color-mix(in oklab, var(--color-au-chico) ${Math.round(45 + age * 110)}%, white)`
          : `color-mix(in oklab, var(--color-au-chico) ${Math.round(100 - (age - 0.5) * 110)}%, black)`;
      return [key, mix];
    }),
  );
}
