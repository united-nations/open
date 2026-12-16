import credits from "../../data/regular-budget-credits.json";

interface RegularBudgetCredit {
  amount: number;
  symbol: string;
  pdfPage: number;
  paragraph: number;
  basis: string;
  detailSection: string;
}

/** Credit returned in the same assessment circular (reviewed, PK-01). */
export function regularBudgetCredit(
  year: number,
): RegularBudgetCredit | undefined {
  const value = (credits as Record<string, unknown>)[String(year)];
  return value as RegularBudgetCredit | undefined;
}

/** Note: the amounts shown are before the credit; null when there is none. */
export function regularBudgetCreditNote(
  year: number,
  assessmentTotal: number,
): string | null {
  const credit = regularBudgetCredit(year);
  if (!credit) return null;
  const usd = (value: number) => `USD ${value.toLocaleString("en-US")}`;
  return `The assessments shown are before a credit. The same circular (${credit.symbol}, paragraph ${credit.paragraph}) credits ${usd(credit.amount)} back to Member States under ${credit.basis}. After the credit, the total is ${usd(assessmentTotal - credit.amount)}. Each Member State's share is in section ${credit.detailSection}.`;
}

/** Download README notes, one per circular with a credit. */
export function regularBudgetCreditDownloadNotes(): string[] {
  return Object.keys(credits)
    .filter((key) => /^\d{4}$/.test(key))
    .map((key) => {
      const credit = regularBudgetCredit(Number(key))!;
      return `In ${key}, assessment_usd is before a credit: the same circular (${credit.symbol}, paragraph ${credit.paragraph}) credits ${credit.amount.toLocaleString("en-US")} US dollars back to Member States under ${credit.basis}. The download does not deduct it; each Member State's share is in section ${credit.detailSection}.`;
    });
}
