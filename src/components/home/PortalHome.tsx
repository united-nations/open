import type { CSSProperties } from "react";
import { HomeChartCards } from "@/components/HomeChartCards";
import { HomeSearchField } from "@/components/search/SearchTriggers";
import { visibleSecretariatNav, visibleSystemNav } from "@/lib/navigation";
import { HomeMoneyFigure, boxFacts } from "./HomeFigures";
import { HomeQuestions } from "./HomeQuestions";
import type { HomeData } from "./home-data";

/**
 * The home page of the portal profiles. Order of attention: title and
 * introduction, then search, then the two boxes (UN System, UN Secretariat),
 * then the quieter questions and further resources. Each box has its title
 * as a small label, its expenditure as the headline figure, its size and
 * what it covers in one line, and the cards of its pages. The two money
 * figures come from different sources and are never added.
 */
export function PortalHome({ data }: { data: HomeData }) {
  const facts = boxFacts(data);
  const sections = [
    {
      key: "system",
      title: "UN System",
      scope:
        "the UN Secretariat, funds and programmes, specialized agencies, related organizations, regional commissions, research and training institutes, and other entities.",
      facts: facts.system,
      links: visibleSystemNav(),
    },
    {
      key: "secretariat",
      title: "UN Secretariat",
      scope:
        "departments and offices, peacekeeping operations and special political missions. Part of the UN System.",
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
              <h2
                id={`column-${section.key}`}
                className="text-base font-normal text-gray-600"
              >
                {section.title}
              </h2>
              <div className="mt-1">
                <HomeMoneyFigure money={section.facts.money} />
              </div>
              <p className="mt-3 text-sm leading-6 text-gray-600">
                <span className="font-medium text-gray-900">
                  {section.facts.count}
                </span>
                : {section.scope}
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
