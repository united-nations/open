"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, ExternalLink } from "lucide-react";
import { Modal } from "@un-eosg/ui/components/modal";
import {
  downloadFiles,
  downloadPage,
  DOWNLOADS_PATH,
  type DownloadIndex,
} from "@/lib/downloads/pages";
import { ARROW_CLASS, CTA_CLASS } from "@/components/notes/MoreAboutLinks";
import type { DataOwnerLink } from "@/components/notes/PageFaq";
import { DISCLAIMER_PARAGRAPHS } from "@/lib/disclaimer";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const FORMATS = [
  {
    key: "xlsx",
    label: "Excel",
    detail:
      "Opens in Excel. One sheet for each table. The About sheet explains the columns.",
  },
  {
    key: "csv",
    label: "CSV",
    detail:
      "For any spreadsheet or statistics program. One file for each table, with a README, in a ZIP file.",
  },
  {
    key: "json",
    label: "JSON",
    detail: "For developers. All tables and their descriptions in one file.",
  },
] as const;

function fileSize(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

const FILE_CLASS =
  "flex h-full flex-col gap-1 rounded-md border border-gray-200 p-3 hover:border-un-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue";

function FileCard({
  label,
  detail,
  size,
}: {
  label: string;
  detail: string;
  size: string;
}) {
  return (
    <>
      <span className="flex items-center justify-between gap-2 font-medium text-un-blue-dark">
        {label}
        <Download className="size-4 shrink-0" aria-hidden />
      </span>
      <span className="text-xs text-gray-600">{detail}</span>
      <span className="text-xs text-gray-500">{size}</span>
    </>
  );
}

let indexRequest: Promise<DownloadIndex> | null = null;
function loadIndex(): Promise<DownloadIndex> {
  indexRequest ??= fetch(`${basePath}${DOWNLOADS_PATH}/index.json`).then(
    (response) => {
      if (!response.ok)
        throw new Error(`Download list: HTTP ${response.status}`);
      return response.json() as Promise<DownloadIndex>;
    },
  );
  return indexRequest;
}

/**
 * "Download data" in About the data: the data owners' sites (authoritative)
 * and the Open UN files of the page (Excel, CSV, JSON).
 */
export function DataDownloads({
  route,
  sources,
}: {
  route: string;
  sources: readonly DataOwnerLink[];
}) {
  const page = downloadPage(route);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState<DownloadIndex | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || index || error) return;
    loadIndex().then(setIndex, (reason: Error) => {
      indexRequest = null;
      setError(reason.message);
    });
  }, [open, index, error]);

  if (!page) return null;
  const files = downloadFiles(page);
  const entry = index?.pages[page.route];
  const years = entry?.coverage ?? null;

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      size="lg"
      // The panel scrolls on small screens: it is fixed and can be taller
      // than the viewport.
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      title="Download data"
      description={page.title}
      trigger={
        <button type="button" className={CTA_CLASS} data-download-cta>
          Download data
          <Download className={ARROW_CLASS} aria-hidden />
        </button>
      }
    >
      <div className="space-y-6 text-sm leading-relaxed text-gray-700">
        <p>
          Use the source for official figures and for citations. Use the Open UN
          files to work with the figures of this page in a spreadsheet or a
          program.
        </p>
        <section aria-labelledby="download-source-heading">
          <h3
            id="download-source-heading"
            className="font-medium text-gray-900"
          >
            From the source
          </h3>
          <p className="mt-1 text-gray-600">
            Authoritative figures, in the source’s own format and with its
            definitions.
          </p>
          <ul className="mt-2 space-y-1">
            {sources.map((source) => (
              <li key={source.href}>
                <a
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-un-blue-dark underline underline-offset-2 hover:no-underline"
                  data-download-source
                >
                  {source.label}
                  <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="download-files-heading">
          <h3 id="download-files-heading" className="font-medium text-gray-900">
            Open UN files
          </h3>
          <p className="mt-1 text-gray-600">
            The figures that this page shows
            {years ? `, for ${years}` : ", for all its years"}. The files use
            Open UN names and mark the figures that Open UN calculates. Each
            file includes the sources, the reading notes and the disclaimer. The
            figures are not authoritative.
          </p>
          {page.note && <p className="mt-2 text-gray-600">{page.note}</p>}
          {error ? (
            <p role="alert" className="mt-3 text-red-700">
              The download files are not available. ({error})
            </p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-3">
              {FORMATS.map((format) => (
                <li key={format.key}>
                  {entry ? (
                    <a
                      href={`${basePath}${files[format.key]}`}
                      download
                      aria-label={`Download ${format.label} file, ${fileSize(entry[format.key])}`}
                      className={FILE_CLASS}
                      data-download-file={format.key}
                    >
                      <FileCard
                        label={format.label}
                        detail={format.detail}
                        size={fileSize(entry[format.key])}
                      />
                    </a>
                  ) : (
                    <span
                      className={`${FILE_CLASS} opacity-60`}
                      data-download-file={format.key}
                    >
                      <FileCard
                        label={format.label}
                        detail={format.detail}
                        size="…"
                      />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {index && !entry && (
            <p role="alert" className="mt-3 text-red-700">
              The download files of this page are not available.
            </p>
          )}
        </section>

        <p className="text-gray-600">
          {DISCLAIMER_PARAGRAPHS[2]}{" "}
          <Link
            href="/about/#disclaimer"
            className="underline underline-offset-2 hover:text-gray-900"
            onClick={() => setOpen(false)}
          >
            Read the full disclaimer
          </Link>
        </p>
      </div>
    </Modal>
  );
}
