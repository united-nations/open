import { Download } from "lucide-react";
import { SectionHeading } from "@/components/ContentHeading";

// Datasets of the previous open.un.org portal. All profiles link them until
// Open UN launches; remove this component, its uses and
// public/downloads/legacy after the launch.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const datasets = [
  {
    file: "un-system-revenues.zip",
    title: "UN System revenue",
    years: "2013–2022",
  },
  {
    file: "un-system-expenses.zip",
    title: "UN System expenses",
    years: "2013–2022",
  },
  {
    file: "un-secretariat-expenses.zip",
    title: "UN Secretariat expenses",
    years: "2019–2023",
  },
];

export function LegacyDownloads({
  title,
  className,
  sectionHeading = false,
}: {
  title: string;
  className?: string;
  /** Use the site's section heading (portal pages), not the teaser's. */
  sectionHeading?: boolean;
}) {
  return (
    <section aria-labelledby="legacy-downloads-heading" className={className}>
      {sectionHeading ? (
        <SectionHeading id="legacy-downloads-heading">{title}</SectionHeading>
      ) : (
        <h2
          id="legacy-downloads-heading"
          className="text-2xl font-bold text-gray-900"
        >
          {title}
        </h2>
      )}
      <p className="mt-3 max-w-3xl text-sm leading-6 text-gray-600">
        Data from the previous open.un.org dashboards, preserved on 18 November
        2026. Each ZIP includes CSV files and the original dashboard data in
        JSON format, with source notes and reference tables.
      </p>
      <p className="mt-3 text-sm leading-6 text-gray-600">
        You can also explore the{" "}
        <a
          href="https://united-nations.github.io/open-legacy-website/"
          className="text-un-blue underline underline-offset-4 hover:no-underline"
        >
          archived portal
        </a>
        , including its interactive dashboards.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {datasets.map((dataset) => (
          <a
            key={dataset.file}
            href={`${basePath}/downloads/legacy/${dataset.file}`}
            download
            className="group flex items-start justify-between gap-4 rounded-lg border border-gray-200 bg-white p-6 hover:border-un-blue hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-un-blue"
          >
            <div>
              <h3 className="font-medium text-gray-900 group-hover:text-un-blue">
                {dataset.title}
              </h3>
              <p className="mt-2 text-sm text-gray-600">
                {dataset.years} · ZIP (CSV and JSON)
              </p>
            </div>
            <Download
              aria-hidden="true"
              className="h-5 w-5 shrink-0 text-un-blue"
            />
          </a>
        ))}
      </div>
    </section>
  );
}
