---
id: unhcr-unrwa-unwomen
kind: faq
audience: public
group: who-is-counted
rank: 2
question: "Why do UNHCR, UNRWA and UN-Women appear in the Secretariat’s budget?"
datasets: [ceb-finance, ppb, arwo]
charts: [entities-treemap, programme-budget, secretariat-overview]
aliases: [UNHCR, UNRWA, UN-Women, UN Women, double counting, sections 17 25 26, grants]
short: "Each receives a grant from the UN regular budget, so the budget shows the grant, while the UN System pages show each entity as a whole."
see:
  - { label: "UNHCR in the Organizations chart", href: "/system/organizations/#entity=UNHCR" }
  - { label: "Programme budget", href: "/secretariat/programme-budget/" }
sources:
  - { label: "Statute of UNHCR, paragraph 20 (General Assembly resolution 428 (V))", url: "https://documents.un.org/api/symbol/access?s=A/RES/428(V)&l=en&t=pdf" }
  - { label: "General Assembly resolution 3331 B (XXIX), on UNRWA", url: "https://digitallibrary.un.org/record/640884" }
  - { label: "General Assembly resolution 64/289, paragraph 75, on UN-Women", url: "https://documents.un.org/api/symbol/access?s=A/RES/64/289&l=en&t=pdf" }
uses: [rb-grants-to-entities]
owner: open-data
last_checked: 2026-12-06
status: current
---
Each receives a grant from the UN regular budget, so the budget shows the grant, while the UN System pages show each entity as a whole. They are UN entities with their own governing bodies and financial statements. No page adds the two views.

- **UN System pages:** the whole entity. 2025 expenditure: UNHCR {{ceb.2025.unhcr}}, UNRWA {{ceb.2025.unrwa}}, UN-Women {{ceb.2025.unwomen}}.
- **Programme budget page:** budget sections 25 (UNHCR), 26 (UNRWA) and 17 (UN-Women): the grant and, for information, the voluntary resources in the budget document. This can be less than the entity’s total in its accounts (UNRWA, 2025: {{ppb.2025.unrwa}} against {{ceb.2025.unrwa}}).
- **Secretariat overview:** only the grants. 2025: UNRWA {{overview.2025.unrwa}}, UNHCR {{overview.2025.unhcr}}, UN-Women {{overview.2025.unwomen}}.
