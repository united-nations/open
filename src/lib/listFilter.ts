import {
  foldForFilter,
  type RankedDetailItem,
} from "@un-eosg/ui/components/ranked-detail-list";
import memberStates from "@/lib/search/member-states.json";

/**
 * The "Filter this list" field of every chart list. It matches the same
 * names as the header search: the row's label, description, full name, and
 * for Member States their ISO3 code and the aliases in
 * `src/lib/search/member-states.json` ("Czech Republic", "Cote d'Ivoire").
 * Matching is exact on folded text (case and diacritics ignored); nothing is
 * matched by a guess.
 */
const MEMBER_STATE_TERMS = new Map<string, string[]>();
for (const state of memberStates.memberStates) {
  const terms = [state.name, state.iso3, ...state.aliases];
  for (const name of [state.name, ...state.aliases])
    MEMBER_STATE_TERMS.set(foldForFilter(name), terms);
}

export function listItemMatches(
  item: RankedDetailItem,
  query: string,
): boolean {
  const texts = [
    item.label,
    item.description ?? "",
    ...(item.keywords ?? []),
    ...(MEMBER_STATE_TERMS.get(foldForFilter(item.label)) ?? []),
  ];
  return texts.some((text) => foldForFilter(text).includes(query));
}

/** Lists shorter than this have no filter field. */
export const LIST_FILTER_MIN_ITEMS = 50;

/** The URL key of the filter text. */
export const LIST_FILTER_PARAM = "filter";
