import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

/* Copy rule: "expenditure", never "spend", "spent" or "spending" in text
 * that users read. Checked: JSX text, and string or template literals that
 * hold prose (a space). Code identifiers, comments and file names
 * ("entity-spending-2025.json", "spending_gap") are allowed: a match must
 * be a whole word, not part of a token with - _ / or . around it. */
const WORD = /(?<![\w\-/.])spen[dt]\w*(?![\w\-/.])/i;

/* Shared programme page: main changes these files centrally (round 8, #9);
 * "what was spent in" there is reported to main, not changed here. */
const SHARED = new Set(["src/components/look/ProgrammePage.tsx"]);

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "tests" ? [] : files(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function userText(file) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const hits = [];
  const visit = (node) => {
    let text = null;
    if (ts.isJsxText(node)) text = node.text;
    else if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    )
      text = /\s/.test(node.text) || ts.isJsxAttribute(node.parent) ? node.text : null;
    if (text && WORD.test(text)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      hits.push(`${file}:${line + 1}: ${text.trim().slice(0, 100)}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return hits;
}

test('copy: no "spend/spent/spending" in text shown to users', () => {
  const hits = files("src")
    .filter((file) => !SHARED.has(file.split(path.sep).join("/")))
    .flatMap(userText);
  assert.deepEqual(hits, [], `Use "expenditure" wording:\n${hits.join("\n")}`);
});
