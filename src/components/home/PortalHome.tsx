import type { CSSProperties } from "react";
import { HomeChartCards } from "@/components/HomeChartCards";
import { HomeSearchField } from "@/components/search/SearchTriggers";
import { visibleSecretariatNav, visibleSystemNav } from "@/lib/navigation";
import { HomeQuestions } from "./HomeQuestions";

/**
 * The home page of the portal profiles. Order of attention: title and
 * introduction, then search, then the two boxes (UN System, UN Secretariat),
 * then the quieter questions and further resources. Each box has its title,
 * one muted line on what it covers, and the cards of its pages.
 */
export function PortalHome() {
  const sections = [
    {
      key: "system",
      title: "UN System",
      scope:
        "The whole UN System: all UN organizations that report their finances to the UN System Chief Executives Board, including UN Secretariat, funds and programmes, and specialized agencies.",
      links: visibleSystemNav(),
    },
    {
      key: "secretariat",
      title: "UN Secretariat",
      scope:
        "A closer look at the UN Secretariat, one organization within the UN System: its departments and offices, peacekeeping operations and special political missions.",
      links: visibleSecretariatNav(),
    },
  ];
  const columnStyle = {
    "--card-rows": Math.max(...sections.map((section) => section.links.length)),
  } as CSSProperties;
  return (
    <section className="mx-auto max-w-6xl px-6 pt-8 pb-12 md:px-12 lg:px-16">
      <h1 className="mb-2 text-4xl font-bold tracking-tight text-gray-900">
        Understand the financing of the UN.
      </h1>
      <p className="text-base leading-7 text-gray-700 md:text-lg">
        See where the money comes from and where it goes, for the UN System and
        for the budgets of the UN Secretariat.
      </p>
      <HomeSearchField className="mt-6" />

      <div
        className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-y-0"
        style={columnStyle}
      >
        {sections.map((section) => (
          <section
            key={section.key}
            aria-labelledby={`column-${section.key}`}
            className="grid min-w-0 grid-cols-1 gap-y-3 rounded-2xl bg-gray-50 p-5 ring-1 ring-gray-200/70 max-[359px]:p-3 md:row-span-[calc(var(--card-rows)+1)] md:grid-rows-subgrid lg:p-6"
          >
            <div className="pb-3">
              <h2
                id={`column-${section.key}`}
                className="text-2xl font-normal text-gray-900"
              >
                {section.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-gray-600">
                {section.scope}
              </p>
            </div>
            <HomeChartCards links={section.links} />
          </section>
        ))}
      </div>

      <HomeQuestions />
    </section>
  );
}
