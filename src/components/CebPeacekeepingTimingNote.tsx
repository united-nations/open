import { cn } from "@/lib/utils";

/** CEB's organization label for UN peacekeeping (source code UN-DPO). */
export const CEB_PEACEKEEPING = "Peacekeeping Operations";

const SOURCE_URL =
  "https://documents.un.org/api/symbol/access?s=A/80/440&l=en&t=pdf#page=5";

/**
 * Why Member States that paid peacekeeping in full can show a share other
 * than 100%. The first sentence follows A/80/440, para. 10.
 */
export function CebPeacekeepingTimingNote({
  className,
}: {
  className?: string;
}) {
  return (
    <p className={cn("text-gray-600", className)}>
      Peacekeeping budgets run from 1 July to 30 June, and assessments are
      issued separately for each operation, at different times in the year (
      <a
        href={SOURCE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2"
      >
        A/80/440
      </a>
      ). Figures here are by calendar year, so the share paid towards
      peacekeeping can differ from 100% also for Member States that paid in
      full.
    </p>
  );
}
