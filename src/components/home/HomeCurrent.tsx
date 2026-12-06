import Link from "next/link";
import type { CSSProperties } from "react";
import { HomeChartCards } from "@/components/HomeChartCards";
import { CebMethodologyLink } from "@/components/Methodology";
import { HomeSearchField } from "@/components/search/SearchTriggers";
import { VersionLinks } from "@/components/versions/VersionSwitch";
import { visibleSecretariatNav, visibleSystemNav } from "@/lib/navigation";
import { HeadlineStrip } from "./HomeFigures";
import type { HomeData } from "./home-data";

export function homeSections() {
  return [
    {
      href: "/system",
      title: "UN System",
      description:
        "The UN System comprises the UN Secretariat, funds and programmes, specialized agencies, related organizations, research and training institutes, and other entities.",
      links: visibleSystemNav(),
    },
    {
      href: "/secretariat",
      title: "UN Secretariat",
      description:
        "The UN Secretariat is part of the UN System. Next to its departments and offices it comprises peacekeeping operations and special political missions.",
      links: visibleSecretariatNav(),
    },
  ];
}

/** Option A (default): the current home with search and three headline figures. */
export function HomeCurrent({ data }: { data: HomeData }) {
  const sections = homeSections();
  const columnStyle = {
    "--card-rows": Math.max(...sections.map((section) => section.links.length)),
  } as CSSProperties;
  return (
    <>
      <section className="mx-auto max-w-6xl px-6 pt-8 pb-6 md:px-12 lg:px-16">
        <VersionLinks className="mb-6" />
        <h1 className="mb-2 text-4xl font-bold tracking-tight text-gray-900">
          Understand the financing of the UN.
        </h1>
        <p className="text-base leading-7 text-gray-700 md:text-lg">
          Explore revenue and expenditure across the UN System, and drill down
          into the budget of the UN Secretariat.
        </p>
        <HomeSearchField className="mt-6" />
        <HeadlineStrip data={data} />
        <div
          className="mt-8 grid grid-cols-1 gap-y-8 md:grid-cols-2 md:gap-y-3"
          style={columnStyle}
        >
          {sections.map((section) => (
            <section
              key={section.href}
              aria-labelledby={`column-${section.href.slice(1)}`}
              className="grid min-w-0 grid-cols-1 gap-y-3 md:row-span-[calc(var(--card-rows)+1)] md:grid-rows-subgrid md:first:pr-8 md:last:border-l md:last:border-gray-200 md:last:pl-8 lg:first:pr-12 lg:last:pl-12"
            >
              <div className="pb-5">
                <h2
                  id={`column-${section.href.slice(1)}`}
                  className="text-2xl font-bold text-gray-900"
                >
                  <Link href={section.href} className="hover:underline">
                    {section.title}
                  </Link>
                </h2>
                <p className="mt-3 text-sm leading-6 text-gray-700">
                  {section.description}
                </p>
              </div>
              <HomeChartCards links={section.links} />
            </section>
          ))}
        </div>
      </section>

      <CebMethodologyLink showDisclaimer={false} />
    </>
  );
}
