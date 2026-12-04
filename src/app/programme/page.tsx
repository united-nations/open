import type { Metadata } from "next";
import { Suspense } from "react";
import { LookScope } from "@/components/look";
import { ProgrammeRoute } from "@/components/programme/ProgrammeRoute";
import { backbone } from "@/lib/programme-backbone";

export const metadata: Metadata = { title: "Programme" };

/** The shared programme page (`/programme/?entity=DESA&sp=9-1`), the same
 * component as on UN Results and the Mandate Registry, with the Resources
 * facet first. The record is chosen in the browser (static export). */
export default function ProgrammePageRoute() {
  return (
    <LookScope className="mx-auto max-w-6xl px-6 pt-10 pb-16 md:px-12 md:pt-14 lg:px-16">
      <Suspense
        fallback={
          <p role="status" className="py-12 text-sm text-muted-foreground">
            Loading the programme…
          </p>
        }
      >
        <ProgrammeRoute backbone={backbone} />
      </Suspense>
    </LookScope>
  );
}
