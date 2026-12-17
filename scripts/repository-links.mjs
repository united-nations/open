// The site is self-contained: nothing it serves (pages, scripts, public/data,
// downloads) may link to or cite a GitHub repository. The legacy-website link
// (united-nations.github.io) is a website, not a repository, and is allowed.
import fs from "node:fs";
import path from "node:path";

export const REPOSITORY_LINK = /github\.com|githubusercontent/i;

/** Throws when `text` contains a repository link; `where` names the file. */
export function assertNoRepositoryLink(text, where) {
  const match = REPOSITORY_LINK.exec(text);
  if (match) {
    const start = Math.max(0, match.index - 80);
    throw new Error(
      `${where}: served content links to a repository (“${match[0]}”): …${text.slice(start, match.index + 80)}…`,
    );
  }
}

// Binary formats whose text is checked where it is produced
// (scripts/build-downloads.mjs checks the README and CSV text of each ZIP
// and Excel file before it writes them).
const BINARY = new Set([
  ".zip", ".xlsx", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico",
  ".woff", ".woff2", ".ttf", ".otf", ".eot", ".pdf", ".gz", ".br",
]);

// Compiled script bundles hold third-party library strings that readers do
// not see (core-js licence metadata, date-fns error messages link to their
// repositories). The pages, their RSC payloads, data and downloads are checked.
const isBundle = (file) =>
  file.split(path.sep).includes("_next") && /\.(js|map)$/.test(file);

/** Checks every text file under each directory; returns the number checked. */
export function checkDirectories(directories) {
  const failures = [];
  let checked = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (
        !BINARY.has(path.extname(entry.name).toLowerCase()) &&
        !isBundle(full)
      ) {
        checked += 1;
        try {
          assertNoRepositoryLink(fs.readFileSync(full, "utf8"), full);
        } catch (error) {
          failures.push(error.message);
        }
      }
    }
  };
  for (const dir of directories) {
    if (!fs.existsSync(dir)) throw new Error(`${dir} not found`);
    walk(dir);
  }
  if (failures.length) throw new Error(failures.join("\n"));
  return checked;
}
