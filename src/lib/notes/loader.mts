/**
 * Notes registry loader. Build-time only: it reads `content/notes/**\/*.md`
 * with the file system. Pages never import it. `scripts/build-notes.mjs` runs
 * it and writes the public bundle in `src/lib/notes/generated/` and the id
 * types in `src/lib/noteIds.ts`; the app reads only those files.
 *
 * Node runs this file directly (type stripping), so it has no relative
 * imports and uses only erasable TypeScript.
 */
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { z } from "zod";

export const NOTE_KINDS = [
  "faq",
  "limitation",
  "definition",
  "method",
  "disclaimer",
] as const;

export const FAQ_GROUPS = [
  "which-number",
  "who-is-counted",
  "money-terms",
  "payments",
  "using-data",
] as const;

export const SHORT_MAX = 200;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MORE = /^<!--\s*more\s*-->$/m;

export interface RegistryLists {
  datasets: readonly string[];
  charts: readonly string[];
  embeds: readonly string[];
}

function frontMatterSchema(lists: RegistryLists) {
  const oneOf = (values: readonly string[], what: string) =>
    z.string().refine((value) => values.includes(value), {
      message: `unknown ${what}`,
    });
  const link = z.strictObject({
    label: z.string().min(1),
    url: z.string().min(1),
    page: z.number().int().positive().optional(),
  });
  return z
    .strictObject({
      id: z.string().regex(ID, "id must be kebab-case"),
      kind: z.enum(NOTE_KINDS),
      audience: z.enum(["public", "internal"]),
      datasets: z.array(oneOf(lists.datasets, "dataset")).min(1),
      charts: z.array(oneOf(lists.charts, "chart")).default([]),
      question: z.string().min(1).optional(),
      term: z.string().min(1).optional(),
      group: z.enum(FAQ_GROUPS).optional(),
      rank: z.number().int().positive().optional(),
      aliases: z.array(z.string().min(1)).default([]),
      short: z.string().min(1).max(SHORT_MAX),
      sources: z.array(link).default([]),
      see: z
        .array(
          z.strictObject({
            label: z.string().min(1),
            href: z.string().regex(/^\/[^\s]*$/, "see.href is a site path"),
          }),
        )
        .default([]),
      embed: oneOf(lists.embeds, "embed").optional(),
      uses: z.array(z.string().regex(ID)).default([]),
      owner: z.string().min(1),
      last_checked: z.iso.date(),
      status: z.enum(["current", "draft", "retired"]),
    })
    .superRefine((note, ctx) => {
      const issue = (message: string) =>
        ctx.addIssue({ code: "custom", message });
      if (note.kind === "faq" && !note.question) issue("faq needs a question");
      if (note.kind !== "faq" && note.question)
        issue("only faq has a question");
      if (note.kind === "definition" && !note.term)
        issue("definition needs a term");
      if (note.kind !== "faq" && (note.group || note.rank))
        issue("only faq has group and rank");
      if (note.group && !note.rank) issue("group needs a rank");
      if (note.uses.includes(note.id)) issue("a note cannot use itself");
    });
}

export type NoteFrontMatter = z.output<ReturnType<typeof frontMatterSchema>>;

export interface Note extends NoteFrontMatter {
  /** Repository-relative file path. */
  file: string;
  /** Markdown before `<!-- more -->` (the answer of a FAQ). */
  body: string;
  /** Markdown after `<!-- more -->` ("More detail"). */
  more: string;
}

/** Split `---\nyaml\n---\nmarkdown`. */
export function splitFrontMatter(text: string, file: string) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`${file}: missing YAML front matter`);
  return { yamlText: match[1], markdown: match[2].trim() };
}

export function parseNote(
  text: string,
  file: string,
  lists: RegistryLists,
): Note {
  const { yamlText, markdown } = splitFrontMatter(text, file);
  // JSON_SCHEMA keeps dates such as 2026-12-06 as strings.
  const data = yaml.load(yamlText, {
    schema: yaml.JSON_SCHEMA,
    filename: file,
  });
  const result = frontMatterSchema(lists).safeParse(data);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join(".") || "(note)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`${file}: ${problems}`);
  }
  const expected = path.basename(file, ".md");
  if (result.data.id !== expected)
    throw new Error(`${file}: id "${result.data.id}" must equal the file name`);
  const [body, more = ""] = markdown.split(MORE).map((part) => part.trim());
  if (markdown.split(MORE).length > 2)
    throw new Error(`${file}: more than one <!-- more --> marker`);
  return { ...result.data, file, body, more };
}

function markdownFiles(directory: string): string[] {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) return markdownFiles(full);
      return entry.name.endsWith(".md") ? [full] : [];
    })
    .sort();
}

/** Read and validate every note, then check the links between notes. */
export function loadNotes(
  root: string,
  lists: RegistryLists,
): Map<string, Note> {
  const directory = path.join(root, "content/notes");
  const notes = new Map<string, Note>();
  for (const full of markdownFiles(directory)) {
    const file = path.relative(root, full).split(path.sep).join("/");
    const note = parseNote(fs.readFileSync(full, "utf8"), file, lists);
    const previous = notes.get(note.id);
    if (previous)
      throw new Error(`${file}: id "${note.id}" also in ${previous.file}`);
    notes.set(note.id, note);
  }
  for (const note of notes.values()) {
    for (const used of note.uses) {
      const target = notes.get(used);
      if (!target) throw new Error(`${note.file}: uses unknown note "${used}"`);
      if (target.status !== "current")
        throw new Error(`${note.file}: uses ${target.status} note "${used}"`);
      if (note.audience === "public" && target.audience !== "public")
        throw new Error(
          `${note.file}: public note uses internal note "${used}"`,
        );
    }
  }
  return notes;
}
