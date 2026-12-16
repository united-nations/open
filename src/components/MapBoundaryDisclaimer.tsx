"use client";

import type { ReactNode } from "react";
import { Info } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/**
 * Info icon in the top-right corner of a map. It opens the UN map boundary
 * disclaimer. The parent must be `relative`.
 */
export function MapBoundaryDisclaimer({ children }: { children?: ReactNode }) {
  return (
    <div className="absolute top-2 right-2 z-10" data-map-boundary-disclaimer>
      <Popover>
        <PopoverTrigger className="flex size-8 items-center justify-center rounded-sm border border-gray-300 bg-white text-gray-500 shadow-xs hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue pointer-coarse:size-11">
          <Info className="size-4" aria-hidden="true" />
          <span className="sr-only">Map boundary disclaimer</span>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-80 max-w-[calc(100vw-2rem)] space-y-2 p-3 text-xs leading-relaxed text-gray-600"
        >
          <p>
            The boundaries and names shown and the designations used on this map
            do not imply official endorsement or acceptance by the United
            Nations. Dotted line represents approximately the Line of Control in
            Jammu and Kashmir agreed upon by India and Pakistan. The final
            status of Jammu and Kashmir has not yet been agreed upon by the
            parties. Final boundary between the Republic of Sudan and the
            Republic of South Sudan has not yet been determined. A dispute
            exists between the Governments of Argentina and the United Kingdom
            of Great Britain and Northern Ireland concerning sovereignty over
            the Falkland Islands (Malvinas).
          </p>
          {children}
        </PopoverContent>
      </Popover>
    </div>
  );
}
