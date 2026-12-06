// Plain-text forms for leak checks: the full short text and every paragraph
// or list item of an internal note, compared with normalized output text.

/** Markdown paragraph or list item → plain text. */
function plain(markdown) {
  return markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/^\s*[-+] /gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** All full texts of a note that must never appear in public output. */
export function noteTexts(note) {
  const blocks = `${note.body}\n\n${note.more}`
    .split(/\n\s*\n|\n(?=\s*[-+] )/)
    .map(plain)
    .filter((text) => text.length >= 20);
  return [plain(note.short), ...blocks];
}

/** HTML, JSON or JavaScript output → comparable plain text. */
export function outputText(text) {
  return text
    .replace(/\\u0026/g, "&")
    .replace(/\\u003c/g, "<")
    .replace(/\\u003e/g, ">")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ");
}
