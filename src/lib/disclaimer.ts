/**
 * The site disclaimer. Shown on About and copied into every data download,
 * so that both use one text.
 */
export const DISCLAIMER_PARAGRAPHS = [
  "Data on this website and in its downloads is not authoritative. The portal compiles existing datasets and automatically extracts figures from source documents. Consult the original datasets and documents for authoritative figures, definitions, methodology and limitations.",
  "The portal provides data and visualizations as is, without guarantees of accuracy, completeness or timeliness. Source data may be revised, and reporting coverage and methods may vary by source and year.",
  "Cite the original source and add ‘via Open UN’ with the date you accessed it. Follow the source’s terms of use.",
] as const;

export const UN_TERMS_OF_USE = {
  href: "https://www.un.org/en/about-us/terms-of-use",
  label: "United Nations Terms of Use",
} as const;
