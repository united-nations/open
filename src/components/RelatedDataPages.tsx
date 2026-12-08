import { GroupHeading, SectionHeading } from "@/components/ContentHeading";
import { HomeChartCards } from "@/components/HomeChartCards";
import { PageBody } from "@/components/PageBody";
import { relatedDataGroups } from "@/lib/relatedDataPages";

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
      <div className="mt-4 space-y-6">
        {groups.map((group) => (
          <div
            key={group.heading}
            className="space-y-2"
            data-related-data-group
          >
            <GroupHeading>{group.heading}</GroupHeading>
            <HomeChartCards links={group.links} layout="related" />
          </div>
        ))}
      </div>
    </PageBody>
  );
}
