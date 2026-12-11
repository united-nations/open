import { SHOW_STAFF, SHOW_UNINFO } from "@/lib/featureFlags";
import { CEB_ASSESSMENTS_SOURCE } from "@/lib/cebAssessments";
import { srcAttrs } from "@/lib/sources/attrs";

const PAGE_SOURCES = {
  financialSituationTable: {
    href: "https://www.unsceb.org/assets/media/reports/report-3983-A81408-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2026.pdf#page=28",
    label: "CEB financial situation report, table 7",
  },
  fifthCommittee: {
    href: "https://www.un.org/en/ga/fifth/",
    label: "Fifth Committee",
  },
  peacekeepingSession: {
    href: "https://www.un.org/en/ga/fifth/80/main80.shtml",
    label: "Fifth Committee session documents",
  },
  mptf: {
    href: "https://mptf.undp.org/",
    label: "Multi-Partner Trust Fund Office Gateway",
  },
  ocha: {
    href: "https://pfdata.unocha.org/",
    label: "OCHA Pooled Funds Data Hub",
  },
  personnel: {
    href: "https://unsceb.org/statistics/human-resources-statistics/",
    label: "CEB Human Resources Statistics",
  },
  ceb: {
    href: "https://unsceb.org/statistics/financial-statistics/",
    label: "CEB Financial Statistics",
  },
  cebAssessments: {
    href: CEB_ASSESSMENTS_SOURCE,
    label:
      "CEB Financial Statistics on assessments voted and assessments received",
  },
  uninfo: { href: "https://uninfo.org/", label: "UNINFO" },
  annualReport: {
    href: "https://www.un.org/en/annualreport",
    label: "UN Secretariat annual report",
  },
  programmeBudget: {
    href: "https://www.un.org/en/ga/fifth/81/ppb2027.shtml",
    label: "proposed programme budget documents",
  },
  peacekeepingDocuments: {
    href: "https://research.un.org/en/docs/peacekeeping",
    label: "peacekeeping budget and performance reports",
  },
  peacekeepingFunding: {
    href: "https://peacekeeping.un.org/en/how-we-are-funded",
    label: "how peacekeeping is funded",
  },
  trustFunds: {
    href: "https://digitallibrary.un.org/search?ln=en&p=schedule%20of%20individual%20trust%20funds",
    label: "audited Schedules of Individual Trust Funds",
  },
  regularAssessments: {
    href: "https://www.un.org/en/ga/contributions/budget.shtml",
    label: "UN regular-budget assessment circulars",
  },
  honourRoll: {
    href: "https://www.un.org/en/ga/contributions/honourroll.shtml",
    label: "regular-budget honour roll",
  },
  financialSituation: {
    href: "https://www.un.org/en/ga/contributions/financial.shtml",
    label: "UN financial situation presentations",
  },
  peacekeepingAssessments: {
    href: "https://www.un.org/en/ga/contributions/peacekeeping.shtml",
    label: "UN peacekeeping assessment circulars",
  },
} as const;

export type PageSourceKey = keyof typeof PAGE_SOURCES;

export function pageSourceHref(source: PageSourceKey): string {
  return PAGE_SOURCES[source].href;
}

export function PageSourceLink({
  source,
  label,
}: {
  source: keyof typeof PAGE_SOURCES;
  label?: string;
}) {
  const { href, label: defaultLabel } = PAGE_SOURCES[source];
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2"
      {...srcAttrs("repo", href, "Page-level source link (PageSources.tsx)")}
    >
      {label ?? defaultLabel}
    </a>
  );
}

export function SystemPageSources({
  personnel = false,
  uninfo = false,
}: {
  personnel?: boolean;
  uninfo?: boolean;
}) {
  return (
    <>
      Financial data comes from <PageSourceLink source="ceb" />
      {personnel && SHOW_STAFF && (
        <>
          , and staff data comes from <PageSourceLink source="personnel" />
        </>
      )}
      .
      {SHOW_UNINFO && uninfo && (
        <>
          {" "}
          Country programme details come from <PageSourceLink source="uninfo" />
          .
        </>
      )}
    </>
  );
}
