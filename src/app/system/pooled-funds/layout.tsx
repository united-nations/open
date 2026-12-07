import type { ReactNode } from "react";
import { SectionSubnav } from "@/components/SectionSubnav";
import { SYSTEM_POOLED_FUNDS_NAV } from "@/lib/navigation";

export default function PooledFundsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <SectionSubnav
        nested
        items={SYSTEM_POOLED_FUNDS_NAV}
        label="Pooled fund portfolios"
      />
      {children}
    </>
  );
}
