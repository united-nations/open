import { GroupHeading, SectionHeading } from "@/components/ContentHeading";
import { HomeChartCards } from "@/components/HomeChartCards";
import { PageBody } from "@/components/PageBody";
import { relatedDataGroups } from "@/lib/relatedDataPages";
import { cn } from "@/lib/utils";

const SPAN_CLASSES: Record<number, string> = {
  1: "lg:col-span-1",
  2: "lg:col-span-2 lg:grid-cols-subgrid",
  3: "lg:col-span-3 lg:grid-cols-subgrid",
};

export function RelatedDataPages({ page }: { page: string }) {
  const groups = relatedDataGroups(page);
  if (!groups.length) return null;
  return (
    <PageBody
      className="pt-0"
      aria-labelledby="related-data-pages-heading"
      data-related-data-pages
    >
      <SectionHeading id="related-data-pages-heading">
        Related pages
      </SectionHeading>
      {/* One three-column grid for all groups, so that groups of one card
          sit side by side. A group spans as many columns as it has cards
          (up to three); its cards then share the outer columns. Cards in
          one row stretch to the same height. */}
      <div className="mt-4 grid grid-cols-1 gap-x-3 gap-y-6 lg:grid-cols-3">
        {groups.map((group) => {
          const span = Math.min(group.links.length, 3);
          return (
            <div
              key={group.heading}
              className={cn(
                "grid min-w-0 grid-cols-1 grid-rows-[auto_1fr] gap-y-2",
                SPAN_CLASSES[span],
              )}
              data-related-data-group
            >
              <GroupHeading className="lg:col-span-full">
                {group.heading}
              </GroupHeading>
              <HomeChartCards
                links={group.links}
                layout="related"
                listClassName={cn(
                  "grid grid-cols-1 gap-3 md:grid-cols-2 lg:col-span-full lg:grid-cols-subgrid",
                  span === 1 && "md:grid-cols-1",
                )}
              />
            </div>
          );
        })}
      </div>
    </PageBody>
  );
}
