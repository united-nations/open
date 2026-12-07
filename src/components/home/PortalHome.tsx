import type { CSSProperties } from "react";
import { HomeChartCards } from "@/components/HomeChartCards";
import { HomeSearchField } from "@/components/search/SearchTriggers";
import { visibleSecretariatNav, visibleSystemNav } from "@/lib/navigation";
import { HomeFacts, boxFacts } from "./HomeFigures";
import { HomeQuestions } from "./HomeQuestions";
import type { HomeData } from "./home-data";

/**
 * The home page of the portal profiles. Order of attention: title and
 * introduction, then search, then the two boxes (UN System, UN Secretariat),
 * then the quieter questions and further resources. Each box has its title
 * with a row of equal facts (money and size) to its right, one muted line on
 * what it covers, and the cards of its pages. The two money figures come from
 * different sources and are never added.
 */
export function PortalHome({ data }: { data: HomeData }) {
  const facts = boxFacts(data);
  const sections = [
    {
      key: "system",
      title: "UN System",
      scope:
        "The UN Secretariat, funds and programmes, specialized agencies, related organizations, regional commissions, research and training institutes, and other entities.",
      facts: facts.system,
      links: visibleSystemNav(),
    },
    {
      key: "secretariat",
      title: "UN Secretariat",
      scope:
        "Part of the UN System. Departments and offices, peacekeeping operations and special political missions.",
      facts: facts.secretariat,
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
        Explore revenue and expenditure across the UN System, and drill down
        into the budget of the UN Secretariat.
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
            className="grid min-w-0 grid-cols-1 gap-y-3 rounded-2xl bg-gray-50 p-5 ring-1 ring-gray-200/70 md:row-span-[calc(var(--card-rows)+1)] md:grid-rows-subgrid lg:p-6"
          >
            <div className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <h2
                  id={`column-${section.key}`}
                  className="text-xl font-normal text-gray-900"
                >
                  {section.title}
                </h2>
                <HomeFacts facts={section.facts} />
              </div>
              <p className="mt-3 text-sm leading-6 text-gray-600">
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
