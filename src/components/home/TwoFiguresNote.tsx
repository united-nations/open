import Link from "next/link";
import { formatBudget } from "@/lib/entities";
import type { HomeData } from "./home-data";

/** The one place that explains why the UN System and the UN Secretariat
 * figures differ and must not be added together. */
export function TwoFiguresNote({
  data,
  className,
}: {
  data: HomeData;
  className?: string;
}) {
  const [secretariat, peacekeeping] = data.system.secretariatLines;
  return (
    <details
      className={`group text-sm leading-relaxed text-muted-foreground ${className ?? ""}`}
    >
      <summary className="cursor-pointer font-medium text-foreground underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground">
        Why two expenditure figures? Do not add them together.
      </summary>
      <div className="mt-2 space-y-2">
        <p>
          The UN System figure comes from the UN System Chief Executives Board
          for Coordination (CEB). It includes the UN Secretariat in two lines:{" "}
          {formatBudget(secretariat.amount)} for the Secretariat and political
          missions, and {formatBudget(peacekeeping.amount)} for peacekeeping
          operations. CEB does not remove money that one organization passes to
          another, so some money is counted twice.
        </p>
        <p>
          The UN Secretariat figure comes from the Secretariat’s own reports and
          shows {data.secretariat.entities} departments, offices and missions.
          Its scope is different: for example, it includes UNEP, UN-Habitat and
          UNODC, which CEB shows as separate organizations. The two figures
          overlap, so they are never added.{" "}
          <Link
            href="/about/"
            className="font-medium text-foreground underline underline-offset-4"
          >
            About the data
          </Link>
        </p>
      </div>
    </details>
  );
}
