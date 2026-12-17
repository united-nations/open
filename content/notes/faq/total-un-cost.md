---
id: total-un-cost
kind: faq
audience: public
group: which-number
rank: 2
question: "What is the total expenditure of the UN System?"
datasets: [ceb-finance]
charts: [entities-treemap, functions-chart]
aliases: [total, whole UN, system total, double counting, 64 billion, gross, expenses]
short: "For 2025, UN System organizations reported {{ceb.2025.total}} in expenditure, a gross total in which money that one organization passes to another can count twice."
see:
  - { label: "Organizations", href: "/system/organizations/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [ceb-gross-totals, ceb-coverage-by-year, world-bank-imf-excluded]
owner: open-data
last_checked: 2026-12-16
status: current
---
For 2025, the organizations that report to the UN System Chief Executives Board for Coordination (CEB) recorded **{{ceb.2025.total}}** in expenditure. This is the closest available figure for the cost of the whole UN System.

When you quote it, keep three limits in mind:

- **It is gross.** CEB adds up each organization’s own accounts and does not remove transfers between UN organizations. For example, the Central Emergency Response Fund, which is part of the UN Secretariat line, reports its grants to WFP or UNICEF as expenses, and the agency reports the money again when it uses it. CEB does not publish a total without these transfers.
- **The set of organizations changes between years.** Not every organization reports every year. Before you compare years, check which organizations reported in each year: see “Which years and reporting dates do the figures cover?”.
- **Some bodies are outside it.** The World Bank Group and the International Monetary Fund are not in the CEB data.
