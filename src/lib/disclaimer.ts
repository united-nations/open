/**
 * The site disclaimer. Shown on About and copied into every data download,
 * so that both use one text.
 */
export const DISCLAIMER_PARAGRAPHS = [
  "This website compiles existing datasets and extracts some figures from source documents automatically. The original datasets and documents are the authoritative source for figures, definitions, methodology and limitations.",
  "The website, its visualizations and its downloads are provided “as is” and “as available”, without warranties of any kind, express or implied, including as to accuracy, completeness or currency. Source data may be revised, and coverage and methods vary by source and year.",
  "Cite the original source and add ‘via Open UN’ with the date you accessed it. Follow the source’s terms of use.",
] as const;

export const UN_TERMS_OF_USE = {
  href: "https://www.un.org/en/about-us/terms-of-use",
  label: "United Nations Terms of Use",
} as const;
