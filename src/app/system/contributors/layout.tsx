import type { ReactNode } from "react";
import { SectionSubnav } from "@/components/SectionSubnav";
import { SYSTEM_CONTRIBUTORS_PATH, subpages } from "@/lib/navigation";

export default function SystemContributorsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <SectionSubnav
        nested
        items={subpages(SYSTEM_CONTRIBUTORS_PATH)}
        label="UN System contributor views"
      />
      {children}
    </>
  );
}
