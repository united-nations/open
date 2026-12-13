/**
 * Table builders for the system pages. One file for each page:
 * system<Page>.ts. (Not a system/ folder: the build step's module loader
 * resolves "@/lib/downloads/system" to a folder before system.ts.)
 */
import assessments from "@/lib/downloads/systemAssessments";
import contributors from "@/lib/downloads/systemContributors";
import functions from "@/lib/downloads/systemFunctions";
import goals from "@/lib/downloads/systemGoals";
import locations from "@/lib/downloads/systemLocations";
import organizations from "@/lib/downloads/systemOrganizations";
import type { DownloadBuilder } from "@/lib/downloads/types";

export const SYSTEM_BUILDERS: readonly DownloadBuilder[] = [
  organizations,
  contributors,
  assessments,
  locations,
  functions,
  goals,
];
