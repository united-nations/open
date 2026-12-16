import type { BudgetNodeSource } from "@/types";

/**
 * Sections of the proposed programme budget whose expenditure tables carry
 * a footnote that the expenditure is not final. Reviewed list from a scan of
 * the published documents (2026-12 data review, content T1): A/80/6 for 2024
 * expenditure, A/81/6 for 2025 expenditure. Update it with each edition.
 */
export const NOT_FINAL_EXPENDITURE_SECTIONS: Readonly<
  Record<number, { document: string; sections: readonly string[] }>
> = {
  2024: {
    document: "A/80/6",
    sections: [
      "6",
      "14",
      "17",
      "19",
      "22",
      "25",
      "27",
      "29D",
      "29E",
      "29F",
      "30",
    ],
  },
  2025: {
    document: "A/81/6",
    sections: ["4", "6", "10", "11", "12", "13", "19", "20", "25", "27", "30"],
  },
};

/**
 * The reference of an expenditure figure whose source section says that the
 * expenditure is not final, or undefined.
 */
export function notFinalReference(
  year: number,
  references: readonly BudgetNodeSource[],
): BudgetNodeSource | undefined {
  const edition = NOT_FINAL_EXPENDITURE_SECTIONS[year];
  if (!edition) return undefined;
  return references.find((source) => {
    const match = source.symbol.match(/^(A\/\d+\/6) \(Sect\. (\w+)\)/);
    return (
      match !== null &&
      match[1] === edition.document &&
      edition.sections.includes(match[2])
    );
  });
}
