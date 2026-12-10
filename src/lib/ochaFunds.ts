import type { OchaMetric, OchaFundType } from "@/types/ocha";

export const OCHA_SOURCE = "https://pfdata.unocha.org/";
export const OCHA_TYPES: Record<
  OchaFundType,
  { label: string; color: string }
> = {
  CERF: { label: "Central Emergency Response Fund", color: "#009edb" },
  CBPF: { label: "Country-based and regional pooled funds", color: "#bb663c" },
};
export const OCHA_METRICS: Record<
  OchaMetric,
  { label: string; note: string; color: string }
> = {
  paid: {
    label: "Contributions received",
    note: "Contributions paid to OCHA pooled funds, grouped by the contribution's fiscal year. Outstanding pledges are shown separately in fund details. Contributions are not expenditure.",
    color: "#009edb",
  },
  allocations: {
    label: "Grants approved",
    note: "Funding approved for projects of UN organizations, NGOs and other partners (OCHA calls these allocations), grouped by allocation year. An approval is not a cash transfer or reported expenditure. It can use contributions received in earlier years.",
    color: "#bb663c",
  },
};
export function ochaFundHref(id: string, year: number) {
  return `/system/pooled-funds/?year=${year}#ocha-fund=${encodeURIComponent(id)}`;
}
/** Sum observed source amounts; a group without an observation stays unavailable. */
export function sumOchaAmounts(values: (number | null | undefined)[]) {
  const observed = values.filter((value): value is number => value != null);
  return observed.length
    ? observed.reduce((sum, value) => sum + value, 0)
    : null;
}
