import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { assertNoRepositoryLink, checkDirectories } from "../repository-links.mjs";

test("repository links fail; the legacy website does not", () => {
  assert.throws(() => assertNoRepositoryLink("see https://github.com/x/y", "a"), /a: served content/);
  assert.throws(() => assertNoRepositoryLink("raw.githubusercontent.com/x", "b"), /githubusercontent/);
  assertNoRepositoryLink("https://united-nations.github.io/open-legacy-website/", "c");
});

test("served directories are checked recursively, binary files skipped", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "repo-links-"));
  fs.mkdirSync(path.join(dir, "data"));
  fs.writeFileSync(path.join(dir, "data", "ok.json"), '{"release":"v1"}');
  fs.writeFileSync(path.join(dir, "data", "x.zip"), "github.com");
  fs.mkdirSync(path.join(dir, "_next", "static"), { recursive: true });
  fs.writeFileSync(path.join(dir, "_next", "static", "lib.js"), "https://github.com/lib");
  assert.equal(checkDirectories([dir]), 1);
  fs.writeFileSync(path.join(dir, "data", "bad.json"), '{"url":"https://github.com/a/b"}');
  assert.throws(() => checkDirectories([dir]), /bad\.json/);
  fs.rmSync(dir, { recursive: true });
});
