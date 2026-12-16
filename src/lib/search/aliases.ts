/**
 * Search aliases that the index build derives from names and descriptions:
 * acronyms given in parentheses ("Complex Risk Analytics Fund (CRAF’d)")
 * and the initials of a name. Build time only (scripts/build-search-index).
 */
import { fold } from "./index";

/** Words that an acronym or initials skip. */
const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "at",
  "by",
  "de",
  "des",
  "du",
  "et",
  "for",
  "in",
  "la",
  "le",
  "les",
  "of",
  "on",
  "the",
  "to",
  "with",
]);

/** Generic acronyms that name a topic or a place, not the item. */
const GENERIC_ACRONYMS = new Set([
  "CAR",
  "CBPF",
  "CBPFS",
  "DRC",
  "HC",
  "IDP",
  "IDPS",
  "LDC",
  "LDCS",
  "LLDC",
  "LLDCS",
  "MDG",
  "MDGS",
  "MPTF",
  "NGO",
  "NGOS",
  "SDG",
  "SDGS",
  "SIDS",
  "UN",
  "UNCT",
  "UNDG",
  "UNDS",
]);

/** Initials longer than this are not typed. */
const INITIALS_MAX = 7;
const ACRONYM_MIN = 3;

function letters(acronym: string): string {
  return acronym.replace(/[^\p{L}\p{N}]+/gu, "").toUpperCase();
}

/**
 * True if the acronym's letters fit the name: each letter starts a later
 * word of the name or continues the current word ("LoGIC": Local
 * Government Initiative on Climate Change). Words may be skipped. At least
 * two letters and half the letters must start a word.
 */
export function fitsName(acronym: string, name: string): boolean {
  const chars = letters(acronym).toLowerCase();
  const words = fold(name).split(" ").filter(Boolean);
  if (!chars || !words.length) return false;
  const minStarts = Math.max(2, Math.ceil(chars.length / 2));
  const match = (
    index: number,
    word: number,
    offset: number,
    starts: number,
  ): boolean => {
    if (index === chars.length) return starts >= minStarts;
    const char = chars[index];
    if (word >= 0 && offset > 0 && words[word][offset] === char)
      if (match(index + 1, word, offset + 1, starts)) return true;
    for (let next = word + 1; next < words.length; next += 1)
      if (words[next][0] === char && match(index + 1, next, 1, starts + 1))
        return true;
    return false;
  };
  return match(0, -1, 0, 0);
}

/** Words before an acronym that it stands for: the shortest fitting tail. */
function expansion(before: string, acronym: string): string | undefined {
  const words = fold(before).split(" ").filter(Boolean);
  for (let count = 1; count <= Math.min(words.length, 16); count += 1) {
    const phrase = words.slice(-count).join(" ");
    if (fitsName(acronym, phrase)) return phrase;
  }
  return undefined;
}

/**
 * Acronyms in parentheses in a text that stand for the name, e.g. "CRAF"
 * in "the Complex Risk Analytics Fund (CRAF’d)": the words before the
 * parenthesis that the acronym fits must be part of the name, so that
 * "(UNSOM)" after the name of a predecessor mission does not count.
 * Trailing ’d and ’s go (a ’d spelling is kept as well); generic acronyms
 * are left out.
 */
export function describedAcronyms(text: string, name: string): string[] {
  const out: string[] = [];
  const folded = ` ${fold(name)} `;
  for (const match of text.matchAll(/\(([^()]{2,20})\)/g)) {
    const raw = match[1].trim();
    const acronym = raw.replace(/['’][ds]$/, "");
    if (!/^[A-Z][\p{L}\p{N}&+.-]*$/u.test(acronym)) continue;
    if ((acronym.match(/\p{Lu}/gu) ?? []).length < 2) continue;
    const key = letters(acronym);
    if (key.length < ACRONYM_MIN || GENERIC_ACRONYMS.has(key)) continue;
    const phrase = expansion(text.slice(0, match.index), acronym);
    if (!phrase || !folded.includes(` ${phrase} `)) continue;
    if (!out.some((known) => letters(known) === key)) out.push(acronym);
    // A trailing ’d is part of a brand name ("CRAF’d"): keep that spelling
    // too, so that "CRAFD" and "CRAF’d" also find the item.
    if (/['’]d$/.test(raw) && !out.includes(raw)) out.push(raw);
  }
  return out;
}

/** True if the name has an upper-case word of 3+ letters, e.g. "UN REDD". */
export function hasAcronymWord(name: string): boolean {
  return /(^|[^\p{L}])\p{Lu}{3,}([^\p{L}]|$)/u.test(name);
}

/**
 * The initials of a name without stop words ("CRAF" for "Complex Risk
 * Analytics Fund"); undefined unless 3 to INITIALS_MAX letters.
 */
export function nameInitials(name: string): string | undefined {
  const words = fold(name)
    .split(" ")
    .filter((word) => word && !STOP_WORDS.has(word));
  const initials = words.map((word) => word[0]).join("");
  return initials.length >= ACRONYM_MIN && initials.length <= INITIALS_MAX
    ? initials.toUpperCase()
    : undefined;
}
