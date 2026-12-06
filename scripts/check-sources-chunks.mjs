#!/usr/bin/env node
// Build check for the Sources overlay (run after `next build`):
// 1. The overlay code is in its own chunk that no page loads on start; only
//    the loader references it (dynamic import with ?sources=1).
// 2. No chunk that every page loads (layout) contains the overlay or
//    public/data/ceb-source.json.
// 3. Page chunks that contain ceb-source.json do so through app code that
//    imported it before the overlay (EntitiesTreemap, EntitySidebar, …): they
//    are listed, and must not contain the overlay.
import fs from "node:fs";
import path from "node:path";

const out = process.argv[2] ?? "out";
const chunkDir = path.join(out, "_next/static/chunks");
if (!fs.existsSync(chunkDir)) {
  throw new Error(`${chunkDir} not found: run the build first`);
}
const OVERLAY = "Sources overlay legend";
const cebSource = JSON.parse(
  fs.readFileSync("public/data/ceb-source.json", "utf8"),
);
const CEB = cebSource.files[0].sha256;

const chunks = [];
const walkChunks = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkChunks(full);
    else if (entry.name.endsWith(".js"))
      chunks.push({
        name: path.relative(chunkDir, full),
        text: fs.readFileSync(full, "utf8"),
      });
  }
};
walkChunks(chunkDir);

const pages = [];
const walkPages = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== "_next") walkPages(full);
    else if (entry.name.endsWith(".html")) {
      const html = fs.readFileSync(full, "utf8");
      pages.push({
        name: path.relative(out, full),
        chunks: new Set(
          [...html.matchAll(/static\/chunks\/([\w./-]+?\.js)/g)].map(
            (match) => match[1],
          ),
        ),
      });
    }
  }
};
walkPages(out);
if (!pages.length) throw new Error(`No HTML pages in ${out}`);

const overlay = chunks.filter((chunk) => chunk.text.includes(OVERLAY));
const ceb = chunks.filter((chunk) => chunk.text.includes(CEB));
const errors = [];

if (overlay.length === 0) errors.push("No overlay chunk found in the build");
for (const chunk of overlay) {
  const loadedBy = pages.filter((page) => page.chunks.has(chunk.name));
  if (loadedBy.length)
    errors.push(
      `Overlay chunk ${chunk.name} is loaded on start by ${loadedBy.map((page) => page.name).join(", ")}`,
    );
  const base = path.basename(chunk.name);
  if (!chunks.some((other) => other !== chunk && other.text.includes(base)))
    errors.push(`Overlay chunk ${chunk.name} is not referenced by a loader`);
}

const layoutChunks = [...pages[0].chunks].filter((name) =>
  pages.every((page) => page.chunks.has(name)),
);
for (const name of layoutChunks) {
  const chunk = chunks.find((item) => item.name === name);
  if (!chunk) continue;
  if (chunk.text.includes(OVERLAY))
    errors.push(`Layout chunk ${name} contains the overlay`);
  if (chunk.text.includes(CEB))
    errors.push(`Layout chunk ${name} contains ceb-source.json`);
}

const cebPages = [];
for (const page of pages) {
  const hits = ceb.filter((chunk) => page.chunks.has(chunk.name));
  for (const chunk of hits)
    if (chunk.text.includes(OVERLAY))
      errors.push(`${page.name}: chunk ${chunk.name} has the overlay`);
  if (hits.length) cebPages.push(page.name);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(
  `Sources overlay chunks ok: ${overlay.map((chunk) => chunk.name).join(", ")} (lazy); ${layoutChunks.length} layout chunks clean.`,
);
if (cebPages.length)
  console.log(
    `ceb-source.json is in page chunks through app code (not the overlay): ${cebPages.join(", ")}`,
  );
