// Build-time checks of the CEB assessments of the Member States (ported from
// origin/redesign/versions 5ed4f3f).
//
//   node scripts/ceb-assessment-checks.mjs   check the latest year; exit 1 on failure
//
// Two rules: (1) received for the year <= 1.5 x assessed; (2) the assessment
// of one organization <= the State's total "Assessed" revenue that CEB
// reports in donors-<year>.json. A failing row stops the build, unless the
// reviewed list data/ceb-assessments-source-errors.json names it (a known
// error of the source workbook). A listed row that no longer fails also stops
// the build, so the list cannot go stale. Nothing is clamped or dropped.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));

/** Returns "name|code" -> the listed row, for the rows that fail as listed. */
export function checkCebAssessments(
  ceb,
  year,
  donors,
  memberNames,
  list = readJson("data/ceb-assessments-source-errors.json"),
) {
  const known = list.rows.filter((row) => row.year === year);
  if (known.length && list.workbookSha256 !== ceb.sha256)
    throw new Error(
      `CEB assessments ${year}: the workbook changed (sha256 ${ceb.sha256}); review data/ceb-assessments-source-errors.json again`,
    );
  const members = new Set(memberNames);
  const failures = [];
  const found = new Map();
  for (const contributor of ceb.contributors) {
    if (!members.has(contributor.name)) continue;
    const donor = donors[contributor.name];
    const assessedRevenue =
      donor?.record_kind === "reported_named"
        ? Object.values(donor.contributions).reduce(
            (sum, types) => sum + (types.Assessed ?? 0),
            0,
          )
        : null;
    for (const [code, assessed, received] of contributor.rows) {
      const failed = [];
      if (received !== null && assessed !== null && received > 1.5 * assessed)
        failed.push("received");
      if (
        assessedRevenue !== null &&
        assessed !== null &&
        assessed > assessedRevenue
      )
        failed.push("assessed");
      for (const check of failed) {
        const entry = known.find(
          (row) =>
            row.contributor === contributor.name &&
            row.code === code &&
            row.check === check,
        );
        if (!entry) {
          failures.push(
            check === "received"
              ? `${contributor.name} / ${code}: received ${received} > 1.5 x assessed ${assessed}`
              : `${contributor.name} / ${code}: assessed ${assessed} > all assessed revenue ${assessedRevenue} in donors-${year}.json`,
          );
          continue;
        }
        found.set(`${contributor.name}|${code}`, entry);
      }
    }
  }
  for (const row of known)
    if (!found.has(`${row.contributor}|${row.code}`))
      failures.push(
        `${row.contributor} / ${row.code}: listed as a source error but passes the checks now; remove it from data/ceb-assessments-source-errors.json`,
      );
  if (failures.length)
    throw new Error(
      `CEB assessments ${year} fail the build checks:\n${failures.join("\n")}`,
    );
  return found;
}

/** The latest CEB assessments year, checked against its donors file. */
export function checkLatestCebAssessments() {
  const manifest = readJson("public/data/manifest.json");
  const year = Math.max(...manifest.cebAssessments.years);
  const memberNames = readJson(
    "src/lib/search/member-states.json",
  ).memberStates.map((state) => state.name);
  const found = checkCebAssessments(
    readJson(`public/data/ceb-assessments-${year}.json`),
    year,
    readJson(`public/data/donors-${year}.json`),
    memberNames,
  );
  return { year, found };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { year, found } = checkLatestCebAssessments();
  console.log(
    `CEB assessments ${year}: checks passed (${found.size} listed source errors: ${[...found.keys()].join(", ") || "none"}).`,
  );
}
