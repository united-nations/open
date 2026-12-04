import type { CSSProperties } from "react";
import {
  Boxes,
  Building2,
  GraduationCap,
  Landmark,
  Link2,
  Shapes,
  type LucideIcon,
} from "lucide-react";
import { goalColors, inkOn } from "@/components/look";
import { formatBudget } from "@/lib/entities";
import type { FundingKey, OrgYear, SystemOrg } from "@/lib/system-orgs";

/* Names, groups and colours of the UN System organizations, as on the
 * Organizations page of UN Results (results/src/components/system-orgs/
 * model.ts) and the Organization directory of the Mandate Registry
 * prototype, so that the three sites show organizations the same way. Keep
 * them in step with Results. Client-safe: no data files here. */

export const money = formatBudget;

/** The groups of the UN System Chart, in the order of Results. */
export const GROUPS: {
  key: string;
  name: string;
  one: string;
  color: string;
  icon: LucideIcon;
  description: string;
}[] = [
  {
    key: "UN Secretariat",
    name: "UN Secretariat and peacekeeping",
    one: "UN Secretariat",
    color: "#0a6fb0",
    icon: Landmark,
    description:
      "The departments and offices of the UN Secretariat with the special political missions, peacekeeping operations, and UNODC, which is part of the Secretariat but reports to CEB on its own.",
  },
  {
    key: "Funds and Programmes",
    name: "Funds and Programmes",
    one: "Fund or programme",
    color: "#1f7a4c",
    icon: Boxes,
    description:
      "Set up by the General Assembly. Each has an executive board or assembly that approves its plans and budget.",
  },
  {
    key: "Research and Training",
    name: "Research and Training",
    one: "Research and training",
    color: "#b03a5b",
    icon: GraduationCap,
    description:
      "Institutes for research and training, each with its own board or council.",
  },
  {
    key: "Specialized Agencies",
    name: "Specialized Agencies",
    one: "Specialized agency",
    color: "#8a3b8f",
    icon: Building2,
    description:
      "Separate organizations with their own constitution, members and governing bodies, linked to the UN by agreement.",
  },
  {
    key: "Related Organizations",
    name: "Related Organizations",
    one: "Related organization",
    color: "#a86400",
    icon: Link2,
    description:
      "Separate organizations, most set up by their own treaty, that work with the UN under a cooperation agreement.",
  },
  {
    key: "Other Entities",
    name: "Other Entities",
    one: "Other entity",
    color: "#4b6475",
    icon: Shapes,
    description:
      "Other UN bodies with their own governing arrangements, for example UNHCR, UNOPS and UN Women.",
  },
];

export const groupOf = (key: string) => {
  const group = GROUPS.find((item) => item.key === key);
  if (!group) throw new Error(`Unknown UN System group ${key}`);
  return group;
};

/* Plain names of Results (plainNames in its model.ts). The official name
 * stays visible in the side panel. */
const plainNames: Record<string, string> = {
  UNHCR: "UN Refugee Agency",
  UNRWA: "UN agency for Palestine refugees",
  UNESCO: "UN agency for education, science and culture",
  "UN Women": "UN agency for gender equality",
  UNFCCC: "UN Climate Change secretariat",
  CTBTO: "Nuclear-Test-Ban Treaty Organization",
  UNAIDS: "Joint UN Programme on HIV/AIDS",
  UNICRI: "UN crime and justice research institute",
  IRMCT: "Mechanism for the criminal tribunals",
  OPCW: "Organisation for the Prohibition of Chemical Weapons",
  UNOPS: "UN Office for Project Services",
  UNCCD: "UN Convention to Combat Desertification",
  "UN-Habitat": "UN Human Settlements Programme",
  "UN Secretariat": "Departments, offices and political missions",
  "Peacekeeping Operations": "UN peacekeeping operations",
  ILO: "International Labour Organization",
};

export const plainName = (org: Pick<SystemOrg, "code" | "name">) =>
  plainNames[org.code] ??
  org.name.replace(/^United Nations\b/, "UN").replace(/'/g, "’");

const titles: Record<string, string> = {
  "Peacekeeping Operations": "Peacekeeping",
};
/** Card and panel title: the acronym, or a short name where CEB uses a
 * long one. The hash (#entity=) keeps the CEB code. */
export const orgTitle = (org: Pick<SystemOrg, "code">) =>
  titles[org.code] ?? org.code;

const monograms: Record<string, string> = {
  "UN Secretariat": "UN",
  "Peacekeeping Operations": "PKO",
};
export const monogram = (code: string) =>
  monograms[code] ??
  (code.length <= 6
    ? code
    : code
        .split(/[\s-]+/)
        .map((word) => word[0])
        .join("")
        .toUpperCase());

/** Custom properties of an identity colour (Results toneStyle()). */
export function toneStyle(color: string) {
  return {
    "--tone": color,
    "--tone-ink": `color-mix(in oklab, ${color} 72%, black)`,
    "--tone-tint": `color-mix(in oklab, ${color} 10%, white)`,
    "--tone-tint-strong": `color-mix(in oklab, ${color} 22%, white)`,
    "--tone-on": inkOn(color),
  } as CSSProperties;
}

export const neutralTone = "#625f5a";

/** Identity colour of an organization: its largest Goal in that year (as
 * on Results); neutral where the year has no Goal data. */
export function orgColor(point: OrgYear | undefined) {
  const top = point?.goals?.reduce(
    (best, row) => (row[1] > best[1] ? row : best),
    [0, -Infinity] as [number, number],
  );
  return top && top[1] > 0 ? goalColors[top[0]] : neutralTone;
}

/** The CEB financing types in plain words. Colours: the UN System navy
 * ramp, darkest for the least flexible money. */
export const FUNDING: Record<
  FundingKey,
  { label: string; short: string; color: string; explain: string }
> = {
  Assessed: {
    label: "Assessed contributions",
    short: "assessed",
    color: "var(--data-navy)",
    explain:
      "Member States must pay these. Each pays its share on a scale that the governing body agrees.",
  },
  "Voluntary un-earmarked": {
    label: "Voluntary core contributions",
    short: "voluntary core",
    color: "var(--data-navy-70)",
    explain:
      "Given by choice and without conditions: the organization decides how to use the money.",
  },
  "Voluntary earmarked": {
    label: "Earmarked contributions",
    short: "earmarked",
    color: "var(--data-navy-45)",
    explain:
      "Given by choice for a purpose that the contributor sets: a country, a topic or a project.",
  },
  Other: {
    label: "Other revenue",
    short: "other revenue",
    color: "#c9c3b8",
    explain:
      "Revenue that is not a contribution, for example fees, sales of goods and services, and interest.",
  },
};
export const FUNDING_ORDER = Object.keys(FUNDING) as FundingKey[];

/** "62% earmarked": the largest financing type of a year. */
export function mainFunding(funding: number[] | null) {
  if (!funding) return null;
  const total = funding.reduce((sum, value) => sum + Math.max(value, 0), 0);
  if (total <= 0) return null;
  const index = funding.indexOf(Math.max(...funding));
  return {
    key: FUNDING_ORDER[index],
    share: funding[index] / total,
  };
}

export const percent = (share: number) =>
  share > 0 && share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`;

export const number = (value: number) =>
  new Intl.NumberFormat("en-US").format(value);

/** Organizations whose staff CEB HR counts inside "UN Secretariat" (its
 * HR boundary differs from the financial one: docs/ceb-personnel.md). */
export const STAFF_IN_SECRETARIAT = new Set([
  "Peacekeeping Operations",
  "UNEP",
  "UNODC",
  "UN-Habitat",
]);

/** The staff line of a card: never a ratio to money, and the Secretariat
 * figure says that it is wider than the card. */
export function staffLine(code: string, staff: number | null) {
  if (staff != null)
    return code === "UN Secretariat"
      ? `${number(staff)} staff in the whole Secretariat`
      : `${number(staff)} staff`;
  if (STAFF_IN_SECRETARIAT.has(code))
    return "Staff counted in the UN Secretariat";
  return "No staff data for this year";
}
