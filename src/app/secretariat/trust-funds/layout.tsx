import { notFound } from "next/navigation";
import { isRouteEnabled } from "@/lib/navigation";
import { BudgetSubviewNavigation } from "@/components/BudgetSubviewNavigation";

export default function BudgetLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isRouteEnabled("/secretariat/trust-funds")) notFound();

  return (
    <>
      <BudgetSubviewNavigation
        basePath="/secretariat/trust-funds"
        label="Extrabudgetary views"
        contributorHash="trust-fund-contributor"
      />
      {children}
    </>
  );
}
