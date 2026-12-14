/** Download for /system/functions: expenditure by function. */
import {
  UN_FUNCTIONS,
  type FunctionExpenseYear,
  type FunctionExpenses,
  type UnFunctionKey,
} from "@/lib/functions";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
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

const ROUTE = "/system/functions";

interface FunctionData {
  meta: FunctionExpenses["meta"];
  data: (FunctionExpenseYear & { sourceCodes: Record<string, string[]> })[];
}

const COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  {
    key: "function",
    type: "text",
    description: "Key of the CEB function.",
  },
  {
    key: "function_label",
    type: "text",
    description: "Name of the CEB function.",
  },
  ORGANIZATION_COLUMN,
  AMOUNT_COLUMN,
  {
    key: "classification",
    type: "text",
    description:
      "current for the CEB function classification used from 2018, legacy for the one used before 2018, which has the combined category “Other (combined Normative and Technical Cooperation)”.",
  },
  SOURCE_ORGANIZATION_CODES_COLUMN,
  ROW_TYPE_COLUMN,
];

const functions: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "Each row is one organization’s expenditure on one CEB function in one year. An organization’s rows for a year add up to its expenditure on the Organizations page.",
    "CEB used a different function classification before 2018. Open UN keeps the old category “Other (combined Normative and Technical Cooperation)” as it is, without dividing it among the current functions, so comparisons across 2018 need care.",
  ],
  build(reader) {
    const data = reader.json<FunctionData>("function-expenses.json");
    const start = data.meta.classificationStartYear;
    if (!Number.isInteger(start))
      throw new Error("function-expenses: no classificationStartYear");
    const labels = new Map<string, string>(
      UN_FUNCTIONS.map(({ key, label }) => [key, label]),
    );
    const order = UN_FUNCTIONS.map(({ key }) => key);
    const rows: Row[] = [];
    for (const year of datasetYears(ROUTE, data.meta.years)) {
      const entry = data.data.find((item) => item.year === year);
      if (!entry) throw new Error(`function-expenses: no data for ${year}`);
      const where = `function-expenses ${year}`;
      checkEqual(
        Object.values(entry.functions).reduce((sum, value) => sum + value, 0),
        entry.total,
        `${where}: functions vs total`,
      );
      const byFunction = new Map<string, number>();
      const byOrganization = new Map<string, number>();
      for (const [organization, amounts] of Object.entries(entry.entities)) {
        for (const key of Object.keys(amounts))
          if (!labels.has(key)) throw new Error(`${where}: function ${key}`);
        for (const key of order) {
          const amount = amounts[key as UnFunctionKey];
          if (amount === undefined) continue;
          byFunction.set(key, (byFunction.get(key) ?? 0) + amount);
          byOrganization.set(
            organization,
            (byOrganization.get(organization) ?? 0) + amount,
          );
          rows.push({
            year,
            function: key,
            function_label: labels.get(key)!,
            organization,
            amount_usd: cents(amount),
            classification: year < start ? "legacy" : "current",
            source_organization_codes: codesOf(
              entry.sourceCodes,
              organization,
              where,
            ),
            row_type: "reported_named",
          });
        }
      }
      for (const key of new Set([
        ...byFunction.keys(),
        ...Object.keys(entry.functions),
      ]))
        checkEqual(
          byFunction.get(key) ?? 0,
          entry.functions[key as UnFunctionKey] ?? 0,
          `${where} ${key}: organizations vs function total`,
        );
      checkAgainstExpenditure(
        reader,
        year,
        byOrganization,
        "function-expenses",
      );
    }
    return {
      tables: [
        {
          name: "function_expenditure",
          description:
            "One organization’s expenditure on one CEB function in one year.",
          columns: COLUMNS,
          rows,
        },
      ],
      sourceDates: cebSourceDates(reader, ["expenses_sub_agency.csv"]),
    };
  },
};

export default functions;
