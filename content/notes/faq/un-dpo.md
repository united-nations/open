---
id: un-dpo
kind: faq
audience: public
group: who-is-counted
rank: 4
question: "Why do the peacekeeping totals differ between the UN System and Peacekeeping budget pages?"
datasets: [ceb-finance, pk-budget]
charts: [entities-treemap, peacekeeping-budget]
aliases: [UN-DPO, peacekeeping, DPO, 2024/25, Peacekeeping Operations, July to June]
short: "For the same July–June year, the UN System pages show audited accounts and the Peacekeeping budget page shows budget expenditure, which leaves out some accounting items."
see:
  - { label: "Peacekeeping Operations in the Organizations chart", href: "/system/organizations/#entity=Peacekeeping%20Operations" }
  - { label: "Peacekeeping budget", href: "/secretariat/peacekeeping-budget/" }
sources:
  - { label: "A/79/5 (Vol. II), peacekeeping financial statements 2023/24, statements II and V", url: "https://documents.un.org/api/symbol/access?s=A/79/5(Vol.II)&l=en&t=pdf" }
  - { label: "A/79/5 (Vol. I), chapter IV, paragraph 3", url: "https://documents.un.org/api/symbol/access?s=A/79/5(Vol.I)&l=en&t=pdf" }
  - { label: "CEB Data Standards, Standard I, Appendix 1", url: "https://unsceb.org/assets/media/pages/UN-Data-Standards-for-system-wide-reporting-of-financial-data.pdf" }
uses: [un-dpo-definition, fiscal-year-july-june, untso-unmogip, hr-dpo-not-un-dpo]
owner: open-data
last_checked: 2026-12-06
status: current
---
For the same July–June year, the UN System pages show audited accounts and the Peacekeeping budget page shows budget expenditure. For 1 July 2024 to 30 June 2025 (shown as “2025” on the UN System pages, and as 2024/25 on the Peacekeeping budget page), the accounts show {{ceb.2025.peacekeeping}} and the budget expenditure is {{pko.2024-25.expenditure}}.

The accounts include items that the budget does not count, such as credits returned to Member States, donated premises and the write-off of assets.

<!-- more -->

CEB names this line after the Department of Peace Operations (“UN-DPO”), but its figures are the accounts of all peacekeeping operations and their shared support, not only of the department. Two older peacekeeping operations are paid from the regular budget, so they are in the “UN Secretariat” line, not in the peacekeeping figures. Special political missions are also paid mainly from the regular budget.
