---
id: unhcr-unrwa-unwomen
kind: faq
audience: public
group: who-is-counted
rank: 2
question: "Why do UNHCR, UNRWA and UN Women appear in the Secretariat’s budget?"
datasets: [ceb-finance, ppb, arwo]
charts: [entities-treemap, programme-budget, secretariat-overview]
aliases: [UNHCR, UNRWA, UN-Women, UN Women, double counting, sections 17 25 26, grants]
short: "The regular budget gives each of them a grant, so the programme budget has a section for each, while the UN System pages show each organization as a whole."
see:
  - { label: "UNHCR in the Organizations chart", href: "/system/organizations/#entity=UNHCR" }
  - { label: "Programme budget", href: "/secretariat/programme-budget/" }
sources:
  - { label: "Fifth Committee, proposed programme budget documents", url: "https://www.un.org/en/ga/fifth/81/ppb2027.shtml" }
uses: [rb-grants-to-entities]
owner: open-data
last_checked: 2026-12-16
status: current
---
The UN regular budget gives each of these three organizations a grant, so the programme budget has a section for each: section 17 (UN-Women), section 25 (UNHCR) and section 26 (UNRWA). Most of their money is voluntary and comes from outside the regular budget.

- **UN System pages:** each organization as a whole, from its own accounts. 2025 expenditure: UNHCR {{ceb.2025.unhcr}}, UNRWA {{ceb.2025.unrwa}}, UN-Women {{ceb.2025.unwomen}}.
- **Secretariat overview:** only the regular-budget grant.
- **Programme budget page:** the grant in all views. The expenditure view also shows the extrabudgetary expenditure that the budget documents report for these organizations: {{ppb.2025.extrabudgetary-unhcr-unrwa-unwomen}} for the three together in 2025.

The views show some of the same money, so they should not be added together.
