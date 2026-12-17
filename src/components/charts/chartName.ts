import { useEffect, useState, type RefObject } from "react";

const HEADINGS = "h1, h2, h3, h4, h5, h6";
/** A heading in one of these belongs to that region; the search stops there. */
const REGIONS = "section, aside, article, main, dialog, [role='dialog']";

/**
 * The text of the last heading before `element` in its nearest region (a
 * chart's own title, or else the title of its section or panel). Null when
 * there is none.
 */
export function nearestHeadingText(element: Element): string | null {
  for (let scope = element.parentElement; scope; scope = scope.parentElement) {
    let found: Element | null = null;
    for (const heading of scope.querySelectorAll(HEADINGS)) {
      if (
        heading.compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
        found = heading;
      else break;
    }
    const text = found?.textContent?.replace(/\s+/g, " ").trim();
    if (text) return text;
    if (scope.matches(REGIONS)) return null;
  }
  return null;
}

/**
 * `nearestHeadingText` for the element in `ref`, read after each render
 * (null before the first one). The heading is outside React's view of the
 * component, so it is read from the page in the next frame.
 */
export function useNearestHeadingText(
  ref: RefObject<Element | null>,
): string | null {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      setText(ref.current ? nearestHeadingText(ref.current) : null),
    );
    return () => cancelAnimationFrame(frame);
  });
  return text;
}
