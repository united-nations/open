export type OchaMetric = "paid" | "allocations";
export type OchaFundType = "CERF" | "CBPF";
export interface OchaAmounts {
  paid: number | null;
  pledged: number | null;
  allocations: number | null;
}
export interface OchaFund {
  id: string;
  name: string;
  type: OchaFundType;
  scopeNote?: string;
}
export interface OchaContributor {
  name: string;
  sourceType: string;
  portalName: string | null;
  paid: number;
  pledged: number;
}
export interface OchaAllocation {
  name: string;
  amount: number;
  sourceType?: string | null;
  portalName?: string | null;
}
export interface OchaProject {
  code: string;
  title: string | null;
  organization: string;
  country: string;
  amount: number;
  reportedProjectBudget: number | null;
}
export interface OchaFundDetail extends OchaAmounts {
  contributors: OchaContributor[];
  organizations: OchaAllocation[];
  countries: OchaAllocation[];
  sectors: OchaAllocation[];
  projects: OchaProject[];
}
export interface OchaAnnual {
  year: number;
  snapshotAt: string;
  totals: OchaAmounts;
  funds: Record<string, OchaAmounts>;
}
export interface OchaYear extends OchaAnnual {
  funds: Record<string, OchaFundDetail>;
}
export interface OchaIndex {
  meta: { years: number[]; snapshotAt: string; source: string };
  funds: Record<string, OchaFund>;
  annual: OchaAnnual[];
}
