import profiles from "../config/features.json" with { type: "json" };
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { moduleAt } from "../src/lib/tests/moduleAt.mjs";

const variant = process.env.SITE_VARIANT ?? "public";
assert.ok(
  ["public", "preview", "full"].includes(variant),
  "Invalid SITE_VARIANT",
);
process.env.NEXT_PUBLIC_SITE_VARIANT = variant;
const { SECRETARIAT_NAV, isRouteEnabled, visibleSecretariatNav } =
  await moduleAt("src/lib/navigation.ts");
const { FEATURES } = await moduleAt("src/lib/featureFlags.ts");
const home = fs.readFileSync("out/index.html", "utf8");
// Every profile links the datasets of the previous portal until the launch.
const legacy = JSON.parse(
  fs.readFileSync("public/downloads/legacy/manifest.json", "utf8"),
);
for (const dataset of legacy.datasets) {
  assert.ok(
    home.includes(
      `${process.env.BASE_PATH ?? ""}/downloads/legacy/${dataset.file}`,
    ),
    `${variant}: home links ${dataset.file}`,
  );
  assert.ok(fs.existsSync(`out/downloads/legacy/${dataset.file}`));
}
if (variant === "public") {
  assert.match(home, /Launching December 2026/);
  assert.match(home, /More UN resources/);
  for (const route of ["system", "secretariat", "about"]) {
    assert.ok(!fs.existsSync(`out/${route}`), `Public excludes ${route}`);
    assert.ok(
      !home.includes(`href="${process.env.BASE_PATH ?? ""}/${route}/"`),
    );
  }
  console.log("Feature export checks passed (public teaser).");
  process.exit(0);
}
const secretariat = fs.readFileSync("out/secretariat/index.html", "utf8");
const organizations = fs.readFileSync(
  "out/system/organizations/index.html",
  "utf8",
);
for (const html of [home, organizations]) {
  assert.ok(
    !html.includes(`href="${process.env.BASE_PATH ?? ""}/system/personnel/"`),
  );
}
assert.ok(
  !fs.existsSync("out/system/personnel/index.html"),
  "Personnel route removed",
);
// Staff data (CEB Human Resources Statistics) is full-variant only.
const about = fs.readFileSync("out/about/index.html", "utf8");
const locations = fs.readFileSync("out/system/locations/index.html", "utf8");
const staff = FEATURES.staff;
assert.equal(/Workforce trends/.test(organizations), staff, "Workforce chart");
assert.equal(/id="personnel-methodology"/.test(about), staff, "HR method");
for (const [name, html] of [
  ["organizations", organizations],
  ["locations", locations],
  ["about", about],
]) {
  assert.equal(
    /Human Resources Statistics/.test(html),
    staff,
    `${variant}: staff source named on ${name}`,
  );
}
assert.equal(
  /data-organization-measure|data-location-measure/.test(
    organizations + locations,
  ),
  staff,
  `${variant}: Financing/Staff and Expenditure/Staff switches`,
);
const dataFiles = fs.readdirSync("out/data");
assert.equal(
  dataFiles.some((file) => file.startsWith("personnel-")),
  staff,
  `${variant}: personnel data files`,
);
assert.equal(
  dataFiles.includes("regular-budget-vintage-estimate.json"),
  FEATURES.regularBudgetOutstandingEstimate,
  `${variant}: outstanding-by-assessment-year estimate file`,
);
const exportedManifest = JSON.parse(
  fs.readFileSync("out/data/manifest.json", "utf8"),
);
for (const [name, keys] of Object.entries(profiles.manifestKeys))
  for (const key of keys)
    assert.equal(
      key in exportedManifest,
      FEATURES[name],
      `${variant}: manifest key ${key}`,
    );
// No browser chunk carries the dropped manifest entries (next.config.ts).
const chunkDir = "out/_next/static/chunks";
const chunks = fs
  .readdirSync(chunkDir, { recursive: true })
  .filter((file) => String(file).endsWith(".js"))
  .map((file) => fs.readFileSync(path.join(chunkDir, String(file)), "utf8"));
assert.ok(
  chunks.some((chunk) => /budgetPpb\\?"?:\{\\?"?years/.test(chunk)),
  "Chunks carry the manifest (pattern check)",
);
for (const [name, keys] of Object.entries(profiles.manifestKeys))
  for (const key of keys)
    assert.equal(
      chunks.some((chunk) =>
        new RegExp(`${key}\\\\?"?:\\{\\\\?"?years`).test(chunk),
      ),
      FEATURES[name],
      `${variant}: manifest ${key} years in browser chunks`,
    );
const searchIndex = JSON.parse(
  fs.readFileSync("out/data/search-index.json", "utf8"),
);
const targets = searchIndex.records.flatMap((record) => record.targets);
assert.ok(targets.length > 0, "Search index has targets");
assert.equal(
  /personnel/i.test(JSON.stringify(searchIndex)),
  staff,
  `${variant}: "personnel" anywhere in the search index`,
);
assert.equal(
  targets.some((target) => target[0] === "personnel"),
  staff,
  `${variant}: personnel search targets`,
);
const noteBundle = JSON.parse(
  fs.readFileSync("src/lib/notes/generated/notes.json", "utf8"),
);
for (const [note, feature] of Object.entries(profiles.notes)) {
  if (noteBundle[note]?.kind !== "faq") continue;
  assert.equal(
    searchIndex.records.some((record) => record.id === `faq:${note}`),
    FEATURES[feature],
    `${variant}: FAQ ${note} in search`,
  );
  const faq = fs.readFileSync("out/about/faq/index.html", "utf8");
  if (!FEATURES[feature])
    assert.ok(!faq.includes(`id="faq-${note}"`), `${variant}: FAQ ${note}`);
}
const pages = [];
function collect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) collect(filename);
    else if (entry.name === "page.tsx") {
      pages.push(
        "/" + path.relative("src/app", directory).split(path.sep).join("/"),
      );
    }
  }
}
collect("src/app");
for (const item of SECRETARIAT_NAV) {
  const enabled = isRouteEnabled(item.href);
  assert.equal(
    visibleSecretariatNav().some((nav) => nav.href === item.href),
    enabled,
  );
  // An enabled parent must not expose an explicitly disabled descendant.
  assert.equal(isRouteEnabled(item.href + "/future-subpage/"), enabled);
  for (const html of [home, secretariat]) {
    assert.equal(
      html.includes(`href="${process.env.BASE_PATH ?? ""}${item.href}/"`),
      enabled,
      `${variant}: navigation for ${item.href}`,
    );
  }
  for (const route of pages.filter(
    (route) => route === item.href || route.startsWith(item.href + "/"),
  )) {
    assert.equal(
      fs.existsSync(path.join("out", route, "index.html")),
      isRouteEnabled(route),
      `${variant}: exported route ${route}`,
    );
  }
}
for (const prefix of Object.keys(profiles.routes)) {
  for (const route of pages.filter(
    (route) => route === prefix || route.startsWith(prefix + "/"),
  )) {
    assert.equal(
      fs.existsSync(path.join("out", route, "index.html")),
      isRouteEnabled(route),
      `${variant}: exported route ${route}`,
    );
  }
}
assert.equal(
  fs.existsSync("out/secretariat/field-missions/index.html"),
  false,
  "Former Field Missions route is removed",
);
for (const route of ["locations", "goals"]) {
  const html = fs.readFileSync(`out/system/${route}/index.html`, "utf8");
  assert.equal(
    html.includes('href="https://uninfo.org/"'),
    FEATURES.uninfo,
    `${variant}: ${route} source disclosure`,
  );
}
assert.equal(
  locations.includes('id="function-geography"'),
  true,
  `${variant}: function/geography plot`,
);
assert.equal(
  secretariat.includes('id="secretariat-flows"'),
  true,
  "One configurable Secretariat Sankey is present",
);
assert.equal(
  secretariat.includes('id="secretariat-funding-flows"'),
  false,
  "The duplicate funding Sankey is removed",
);
console.log(`Feature export checks passed (${variant}).`);
