import {
  backboneLinks,
  type ProgrammeBackbone,
} from "@/components/look/programme-backbone";
import { withBasePath } from "@/components/look/format";
import { SISTER_SITES } from "@/lib/sister-sites";
import backboneJson from "../../data/programme-backbone.json";

/* The shared programme page on Open UN (host "open"). The snapshot
 * data/programme-backbone.json is a copy from UN Results
 * (results-across-sites 5375f77, sha256 in the .sha256 file); do not
 * rebuild it here. */

export const backbone = backboneJson as unknown as ProgrammeBackbone;

const defaults = backboneLinks({
  mandates: SISTER_SITES.mandates,
  open: "",
  results: SISTER_SITES.results,
  local: withBasePath,
});

/** Link builders of the programme page on this site. Resource lines open
 * the "Current" programme budget page, which reads #regular-budget=<node
 * id>. */
export const openProgrammeLinks = {
  ...defaults,
  resources: (line: { nodeId: string }) =>
    withBasePath(
      `/secretariat/programme-budget/?view=current#regular-budget=${encodeURIComponent(line.nodeId)}`,
    ),
};

/** Open budget node id → programme page query, from the snapshot's
 * resource lines (exact ids, no guessing). */
export function programmeByNodeId() {
  const map = new Map<string, { entity: string; sp: string }>();
  for (const record of Object.values(backbone.subprogrammes))
    for (const line of record.facets.resources?.lines ?? [])
      for (const id of line.nodeIds)
        map.set(id, { entity: record.entity, sp: record.sp });
  return map;
}

/** Entity keys of the snapshot (upper-case codes). */
export const programmeEntityKeys = () => new Set(Object.keys(backbone.entities));
