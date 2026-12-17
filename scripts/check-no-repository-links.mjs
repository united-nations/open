#!/usr/bin/env node
// Build check: no served file links to a GitHub repository.
//   node scripts/check-no-repository-links.mjs [dir …]   (default: out)
import { checkDirectories } from "./repository-links.mjs";

const directories = process.argv.slice(2);
const checked = checkDirectories(directories.length ? directories : ["out"]);
console.log(`Repository links: none in ${checked} served text files.`);
