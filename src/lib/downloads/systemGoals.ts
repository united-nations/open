/** Download for /system/goals: expenditure by Sustainable Development Goal. */
import manifest from "../../../public/data/manifest.json";
import { getSDGKey, getSDGLabel, SDG_EXTRA_GROUPS } from "@/lib/sdgs";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
  type RowType,
} from "@/lib/downloads/types";
import {
  AMOUNT_COLUMN,
  cebSourceDates,
  checkAgainstExpenditure,
  checkEqual,
  codesOf,
  datasetYears,
  ORGANIZATION_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  YEAR_COLUMN,
} from "@/lib/downloads/systemCommon";

const ROUTE = "/system/goals";

interface GoalNode {
  total: number;
  entities: Record<string, number>;
  sourceCodes: Record<string, string[]>;
  basis?: string;
  financialInformationTypes?: Record<
    string,
    {
      total: number;
      entities: Record<string, number>;
      sourceCodes: Record<string, string[]>;
    }
  >;
}

/** CEB financial information codes (CEB code list, Miscellaneous sheet). */
const ACCOUNTING_BASES: Record<string, string> = {
  EXP: "Expense (IPSAS/IFRS), accrual basis",
  BUD: "Budgetary expenditure",
  BUG: "Budgetary expenditure (historical code)",
};

/** Goals 1–17, then Non-SDG (0) and Not specified (-1), as on the page. */
const GOAL_NUMBERS = [
  ...Array.from({ length: 17 }, (_, index) => index + 1),
  ...Object.keys(SDG_EXTRA_GROUPS)
    .map(Number)
    .sort((a, b) => b - a),
];

function rowType(number: number): RowType {
  if (number >= 1) return "reported_named";
  if (getSDGKey(number) === "non_sdg") return "reported_aggregate";
  if (getSDGKey(number) === "sdg_not_specified") return "calculated_balance";
  throw new Error(`Unknown goal ${number}`);
}

const GOAL_KEY_REPORTED =
  "1 to 17 for the Sustainable Development Goals and non_sdg for expenditure that organizations report as Non-SDG";

const GOAL_COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  {
    key: "goal_key",
    type: "text",
    description: `${GOAL_KEY_REPORTED}, and sdg_not_specified for the calculated balance.`,
  },
  {
    key: "goal_label",
    type: "text",
    description: "Short name of the goal or group, as shown on the page.",
  },
  ORGANIZATION_COLUMN,
  AMOUNT_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  ROW_TYPE_COLUMN,
];

const BASIS_COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  { ...GOAL_COLUMNS[1], description: `${GOAL_KEY_REPORTED}.` },
  ...GOAL_COLUMNS.slice(2, 4),
  {
    key: "accounting_basis_code",
    type: "text",
    description:
      "CEB financial information code: EXP (accrual expenses), BUD or BUG (budgetary-basis expenditure).",
  },
  {
    key: "accounting_basis_label",
    type: "text",
    description: "Name of the accounting basis.",
  },
  ...GOAL_COLUMNS.slice(4),
];

const goals: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "goal_expenditure: each row is one organization’s expenditure on one goal in one year. An organization’s rows for a year add up to its expenditure on the Organizations page.",
    "Not specified is the organization’s total expenditure minus what it reports for goals 1–17 and Non-SDG. It covers missing reports as well as signed differences, and it is not divided among the goals.",
    "goal_expenditure_by_basis has the same reported figures (goals 1–17 and Non-SDG), split by the accounting basis the organization uses: accrual expenses (EXP) or budgetary-basis expenditure (BUD, historical BUG). An organization can report on both bases in the same year. The table has no rows for Not specified. Don’t add it to goal_expenditure.",
  ],
  build(reader) {
    const goalRows: Row[] = [];
    const basisRows: Row[] = [];
    for (const year of datasetYears(ROUTE, manifest.sdgExpenses.years)) {
      const data = reader.json<Record<string, GoalNode>>(
        `sdg-expenses-${year}.json`,
      );
      const keys = GOAL_NUMBERS.map(getSDGKey);
      for (const key of Object.keys(data))
        if (!keys.includes(key))
          throw new Error(`sdg-expenses-${year}: unknown key ${key}`);
      const byOrganization = new Map<string, number>();
      for (const number of GOAL_NUMBERS) {
        const key = getSDGKey(number);
        const node = data[key];
        const where = `sdg-expenses-${year} ${key}`;
        if (!node) throw new Error(`${where}: missing`);
        const type = rowType(number);
        const label = getSDGLabel(number);
        if (!label) throw new Error(`${where}: no label`);
        const base = { year, goal_key: key, goal_label: label };
        checkEqual(
          Object.values(node.entities).reduce((sum, value) => sum + value, 0),
          node.total,
          `${where}: organizations vs total`,
        );
        for (const [organization, amount] of Object.entries(node.entities)) {
          byOrganization.set(
            organization,
            (byOrganization.get(organization) ?? 0) + amount,
          );
          goalRows.push({
            ...base,
            organization,
            amount_usd: cents(amount),
            source_organization_codes: codesOf(
              node.sourceCodes,
              organization,
              where,
            ),
            row_type: type,
          });
        }
        if (type === "calculated_balance") {
          if (node.financialInformationTypes)
            throw new Error(`${where}: calculated balance with a basis split`);
          continue;
        }
        const bases = node.financialInformationTypes;
        if (!bases) throw new Error(`${where}: no financialInformationTypes`);
        const basisSums = new Map<string, number>();
        for (const [code, basis] of Object.entries(bases).sort(([a], [b]) =>
          a.localeCompare(b),
        )) {
          const basisLabel = ACCOUNTING_BASES[code];
          if (!basisLabel)
            throw new Error(`${where}: accounting basis ${code}`);
          checkEqual(
            Object.values(basis.entities).reduce(
              (sum, value) => sum + value,
              0,
            ),
            basis.total,
            `${where} ${code}: organizations vs total`,
          );
          for (const [organization, amount] of Object.entries(basis.entities)) {
            basisSums.set(
              organization,
              (basisSums.get(organization) ?? 0) + amount,
            );
            basisRows.push({
              ...base,
              organization,
              accounting_basis_code: code,
              accounting_basis_label: basisLabel,
              amount_usd: cents(amount),
              source_organization_codes: codesOf(
                basis.sourceCodes,
                organization,
                `${where} ${code}`,
              ),
              row_type: type,
            });
          }
        }
        for (const organization of new Set([
          ...basisSums.keys(),
          ...Object.keys(node.entities),
        ]))
          checkEqual(
            basisSums.get(organization) ?? 0,
            node.entities[organization] ?? 0,
            `${where} ${organization}: accounting bases vs goal`,
          );
      }
      checkAgainstExpenditure(reader, year, byOrganization, "sdg-expenses");
    }
    return {
      tables: [
        {
          name: "goal_expenditure",
          description:
            "One organization’s expenditure on one goal (or Non-SDG, or Not specified) in one year.",
          columns: GOAL_COLUMNS,
          rows: goalRows,
        },
        {
          name: "goal_expenditure_by_basis",
          description:
            "One organization’s reported expenditure on one goal (or Non-SDG) in one year, on one accounting basis.",
          columns: BASIS_COLUMNS,
          rows: basisRows,
        },
      ],
      sourceDates: cebSourceDates(reader, [
        "expenses_sdgs.csv",
        "expenses_sub_agency.csv",
      ]),
    };
  },
};

export default goals;
