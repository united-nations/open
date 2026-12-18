import fs from "node:fs";
import path from "node:path";
import config from "../config/features.json" with { type: "json" };
import { moduleAt } from "../src/lib/tests/moduleAt.mjs";

const variant = process.env.SITE_VARIANT ?? "public";
if (!["landing", "public", "extended"].includes(variant)) {
  throw new Error(`Invalid SITE_VARIANT: ${variant}`);
}
// Use the profile embedded in the build, even if this script is called separately.
const builtVariant = JSON.parse(
  fs.readFileSync(".next/site-variant.json", "utf8"),
).siteVariant;
if (variant !== builtVariant)
  throw new Error(`Export was built as ${builtVariant}, not ${variant}`);
const out = path.resolve("out");

// The data downloads (scripts/build-downloads.mjs) must come from the same
// profile, or a file of a disabled page could be published.
const downloads = JSON.parse(
  fs.readFileSync(path.join(out, "downloads/data/index.json"), "utf8"),
);
if (downloads.siteVariant !== variant)
  throw new Error(
    `Downloads were made for ${downloads.siteVariant}, not ${variant}: run SITE_VARIANT=${variant} node scripts/build-downloads.mjs`,
  );
const removedData = new Set();
const feature = (name) => {
  if (typeof config[variant][name] !== "boolean")
    throw new Error(`Unknown feature: ${name}`);
  return config[variant][name];
};
for (const [route, name] of Object.entries(config.routes)) {
  const directory = path.resolve(out, "." + route);
  if (!route.startsWith("/") || !directory.startsWith(out + path.sep)) {
    throw new Error(`Invalid feature route: ${route}`);
  }
  if (!feature(name)) {
    fs.rmSync(directory, { recursive: true, force: true });
    console.log(`Excluded ${route} (${variant}).`);
  }
}

// Data files of disabled features (e.g. staff data on public). A pattern
// is a path under out/ whose file name may contain "*".
for (const [name, patterns] of Object.entries(config.dataFiles)) {
  if (feature(name)) continue;
  for (const pattern of patterns) {
    const directory = path.resolve(out, path.dirname(pattern));
    if (!directory.startsWith(out + path.sep))
      throw new Error(`Invalid data file pattern: ${pattern}`);
    const file = new RegExp(
      "^" +
        path
          .basename(pattern)
          .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
          .replace(/\*/g, ".*") +
        "$",
    );
    const matches = fs
      .readdirSync(directory)
      .filter((entry) => file.test(entry));
    if (!matches.length)
      throw new Error(`No file matches ${pattern} (${name})`);
    for (const entry of matches) {
      fs.rmSync(path.join(directory, entry));
      removedData.add(`public/${path.dirname(pattern)}/${entry}`);
    }
    console.log(`Excluded ${matches.length} × ${pattern} (${variant}).`);
  }
}

// The exported manifest lists no years of a disabled dataset (e.g. staff).
// The source manifest in public/data stays complete for the extended profile.
const manifestFile = path.join(out, "data/manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
let manifestChanged = false;
for (const [name, keys] of Object.entries(config.manifestKeys)) {
  if (feature(name)) continue;
  for (const key of keys) {
    if (!(key in manifest))
      throw new Error(`manifest.json has no key ${key} (${name})`);
    delete manifest[key];
    manifestChanged = true;
    console.log(`Excluded manifest key ${key} (${variant}).`);
  }
}
if (manifestChanged)
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");

// The search index has every target of the extended profile. Keep only the
// targets this profile shows, so a disabled drawer (staff) or FAQ item is
// not in the exported file at all.
process.env.NEXT_PUBLIC_SITE_VARIANT = variant;
const { isDrawerEnabled, isNoteEnabled } = await moduleAt(
  "src/lib/featureFlags.ts",
);
const { isRouteEnabled } = await moduleAt("src/lib/navigation.ts");
const { enabledRecords } = await moduleAt("src/lib/search/index.ts");
const indexFile = path.join(out, "data/search-index.json");
const index = JSON.parse(fs.readFileSync(indexFile, "utf8"));
const records = enabledRecords(index.records, {
  route: isRouteEnabled,
  drawer: isDrawerEnabled,
  note: isNoteEnabled,
});
// The build inputs list names the removed files too; drop them.
const inputs = Object.fromEntries(
  Object.entries(index.inputs).filter(([file]) => !removedData.has(file)),
);
fs.writeFileSync(
  indexFile,
  JSON.stringify({ ...index, inputs, records }) + "\n",
);
console.log(
  `Search index: ${records.length} of ${index.records.length} records (${variant}).`,
);
