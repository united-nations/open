"use client";

import type { ReactNode } from "react";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { InfoHint } from "@/components/InfoHint";
import { UN_FUNCTIONS } from "@/lib/functions";

const CURRENT = UN_FUNCTIONS.filter((item) => item.key !== "legacy-other");

/** The four CEB functions with their Standard II definitions. */
export function FunctionDefinitions() {
  return (
    <div className="space-y-2">
      <dl className="space-y-2">
        {CURRENT.map((item) => (
          <div key={item.key}>
            <dt className="font-medium">{item.label}</dt>
            <dd>{item.description}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs opacity-80">
        Definitions: CEB Data Standards, Standard II.
      </p>
    </div>
  );
}

/** A label with an info icon that explains the four functions. */
export function FunctionDefinitionsHint({ children }: { children: ReactNode }) {
  return (
    <Tooltip interactive width={360} content={<FunctionDefinitions />}>
      <InfoHint>{children}</InfoHint>
    </Tooltip>
  );
}
