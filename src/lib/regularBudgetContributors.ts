import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import type {
  BudgetNodeSource,
  RegularBudgetContributor,
  RegularBudgetContributorsData,
  RegularBudgetPaymentStatus,
} from "@/types";

/** Physical circular page holding this Member State's rate and assessment. */
export function regularBudgetAssessmentSources(
  member: RegularBudgetContributor,
  data: RegularBudgetContributorsData,
): BudgetNodeSource[] {
  if (!member.pdfPage) return [];
  return [
    {
      ...data.meta.sources.assessment_document,
      label: `${member.name} · ${data.meta.year} assessment`,
      rowLabel: member.name,
      columnHeader: `Assessment rate; ${data.meta.assessment_amount_column}`,
      pdfPage: member.pdfPage,
      operand: { amount: member.assessment_amount, currency: "USD" },
      pdfPageScope: "row",
      pageStatus: "extracted_pdf_row",
    },
  ];
}

export const REGULAR_BUDGET_STATUS_ORDER: readonly RegularBudgetPaymentStatus[] =
  ["paid_on_time", "paid_late", "not_paid_in_full"];

/**
 * The honour roll lists Member States that paid in full: section I within its
 * 30-day due period, section II later. Others are not listed. Labels describe
 * the listing, not a finding about the Member State. The unlisted status is
 * neutral grey, so it does not read as "paid".
 */
export const REGULAR_BUDGET_STATUS_STYLES: Record<
  RegularBudgetPaymentStatus,
  {
    label: string;
    /** Tile and area fill. */
    color: string;
    /** Legend marker; stronger than a pale fill. */
    swatch: string;
    textColor?: string;
    borderColor?: string;
  }
> = {
  paid_on_time: {
    label: "Paid in full within 30 days",
    color: "var(--color-un-green-shade)",
    swatch: "var(--color-un-green-shade)",
  },
  paid_late: {
    label: "Paid in full after 30 days",
    color: "var(--color-un-green)",
    swatch: "var(--color-un-green)",
    textColor: "var(--color-un-green-shade)",
  },
  not_paid_in_full: {
    label: "Not listed as paid in full",
    color: "var(--color-un-gray-tint)",
    swatch: "var(--color-un-gray-shade)",
    textColor: "var(--color-un-gray-shade)",
    borderColor: "var(--color-un-gray)",
  },
};

export const formatAssessmentCurrency = sharedFormatBudget;

export function formatAssessmentDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
