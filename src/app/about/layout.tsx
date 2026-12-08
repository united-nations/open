import { notFound } from "next/navigation";
import { SectionChrome } from "@/components/SectionChrome";
import { isRouteEnabled, visibleAboutNav } from "@/lib/navigation";

/** About has two tabs: Methodology (`/about`) and Questions and answers
 * (`/about/faq`). Each tab sets its own title, as on System and Secretariat. */
export default function AboutLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  if (!isRouteEnabled("/about")) notFound();
  return (
    <SectionChrome
      navLabel="About Open UN"
      items={visibleAboutNav()}
      showDisclaimer={false}
    >
      {children}
    </SectionChrome>
  );
}
