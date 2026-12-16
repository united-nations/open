import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

const CEB_NOTES_SOURCE =
  "https://unsceb.org/statistics/financial-statistics/?tab=revenue";

const linkClass = "break-all underline underline-offset-2";

/** CEB's note on Kosovo, also shown in the Kosovo panel. */
export const KOSOVO_NOTE =
  "References to Kosovo shall be understood to be in the context of Security Council resolution 1244 (1999).";

/**
 * The notes that CEB publishes with its financial statistics, in CEB's own
 * words (see docs/methodology/ceb.md, "Notes published by CEB"). The
 * remark on the name this site uses follows the list, outside the quote.
 */
const CEB_NOTES: readonly ReactNode[] = [
  "The revenue and expenses amounts reflect data as reported by organizations in their respective financial statements, without adjustments for revenue and/or expenses associated with transfers of funding between UN organizations.",
  "Data and charts are updated annually, on conclusion of individual management survey reporting cycles, figures are quality assured and validated with the organizations’ audited financial statements wherever possible.",
  "The data presented include additional six entities (CTBTO, ICC, UNCDF, UNFCCC, UNRISD, UNSSC) from 2017, three more entities (OPCW, UNITAID, IARC) from 2018, from 2019, (ITLOS) and two more from 2021 (UNCCD, ISA).",
  "2023 revenue by contributor data does not include contributions to IRMCT.",
  "ITC did not submit data for 2025.",
  <>
    Chinese Taipei is WTO terminology for the territory referred to by the
    United Nations as Taiwan Province of China. Please also refer to the
    official announcement by WTO at{" "}
    <a
      className={linkClass}
      href="https://www.wto.org/english/news_e/pres01_e/pr253_e.htm"
      target="_blank"
      rel="noopener noreferrer"
    >
      https://www.wto.org/english/news_e/pres01_e/pr253_e.htm
    </a>
    .
  </>,
  KOSOVO_NOTE,
];

function CebNotesList() {
  return (
    <>
      <ol className="list-decimal space-y-1 pl-5">
        {CEB_NOTES.map((note, index) => (
          <li key={index}>{note}</li>
        ))}
      </ol>
      <p className="text-gray-500">
        This site uses the United Nations name, Taiwan Province of China.
      </p>
      <p>
        Source:{" "}
        <a
          className={linkClass}
          href={CEB_NOTES_SOURCE}
          target="_blank"
          rel="noopener noreferrer"
        >
          CEB Financial Statistics
        </a>
      </p>
    </>
  );
}

/**
 * The CEB notes. On data pages they sit in a section that opens; on the
 * methodology page (`open`) they are always visible.
 */
export function CebNotes({ open = false }: { open?: boolean }) {
  if (open)
    return (
      <div className="space-y-2">
        <p className="font-medium text-gray-700">Notes published by CEB</p>
        <CebNotesList />
      </div>
    );
  return (
    <details className="group/ceb-notes">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 font-medium text-gray-700 [&::-webkit-details-marker]:hidden">
        Notes published by CEB
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 transition-transform group-open/ceb-notes:rotate-90"
        />
      </summary>
      <div className="mt-2 space-y-2">
        <CebNotesList />
      </div>
    </details>
  );
}
