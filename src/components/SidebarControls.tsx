"use client";

import { ArrowLeft, Check, Share2, X } from "lucide-react";
import { useState } from "react";
import {
  DetailPanelControls,
  type DetailPanelAction,
} from "@un-eosg/ui/components/detail-panel-controls";
import { backToPreviousPanel, usePanelTrailBack } from "@/hooks/useDeepLink";
import {
  STAGE_PARAM,
  effectiveStage,
  stageInSearch,
  yearInSearch,
} from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";
import { YEAR_PARAM } from "@/lib/yearParam";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface SidebarControlsProps {
  onClose: () => void;
  closeLabel: string;
  shareHash?: string;
}

export function SidebarControls({
  onClose,
  closeLabel,
  shareHash,
}: SidebarControlsProps) {
  const [copied, setCopied] = useState(false);
  const share = useShareAction(shareHash, copied, setCopied);
  const close = action(closeLabel, onClose, <X className="size-4" />);
  const back = usePanelTrailBack();

  return (
    <div className="relative flex items-center gap-2">
      {back && (
        // Same look as the controls of @un-eosg/ui, which has no slot for it.
        <button
          type="button"
          onClick={backToPreviousPanel}
          aria-label={back.title ? `Back to ${back.title}` : "Back"}
          title={back.title ? `Back to ${back.title}` : "Back"}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-un-blue/50 focus-visible:outline-none sm:size-8"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </button>
      )}
      <DetailPanelControls
        share={share}
        resize={{
          expandLabel: "Expand to full width",
          collapseLabel: "Restore sidebar width",
        }}
        close={close}
      />
      {copied && (
        <span
          role="status"
          className="absolute end-0 top-full mt-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm whitespace-nowrap text-slate-800 shadow-lg"
        >
          Link copied!
        </span>
      )}
    </div>
  );
}

function action(label: string, onClick: () => void, icon: React.ReactNode) {
  return { label, title: label, onClick, icon } satisfies DetailPanelAction;
}

function useShareAction(
  hash: string | undefined,
  copied: boolean,
  setCopied: (copied: boolean) => void,
) {
  if (!hash) return undefined;
  const label = copied ? "Link copied!" : "Copy link to clipboard";
  const icon = copied ? (
    <Check className="size-4" />
  ) : (
    <Share2 className="size-4" />
  );
  return action(label, () => copySidebarLink(hash, setCopied), icon);
}

async function copySidebarLink(
  hash: string,
  setCopied: (copied: boolean) => void,
) {
  // A shared link always names the year (and the budget stage), so that it
  // shows the same data after the default year changes.
  const { pathname, search } = window.location;
  const route = pathname.slice(basePath.length) || "/";
  const year = yearInSearch(search, route);
  const query = new URLSearchParams({ [YEAR_PARAM]: String(year) });
  if (pageYears(route)?.stages)
    query.set(STAGE_PARAM, effectiveStage(route, year, stageInSearch(search)));
  const url = `${window.location.origin}${pathname}?${query}#${hash}`;
  try {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  } catch (error) {
    console.error("Failed to copy URL:", error);
  }
}
