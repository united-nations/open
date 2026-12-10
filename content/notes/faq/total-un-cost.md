---
id: total-un-cost
kind: faq
audience: public
group: which-number
rank: 2
question: "What is the total expenditure of the UN System?"
datasets: [ceb-finance]
charts: [entities-treemap, functions-chart]
aliases: [total, whole UN, system total, double counting, 66 billion, gross, expenses]
short: "For 2024, organizations reported {{ceb.2024.total}} in gross expenditure, which can count transfers between organizations twice."
see:
  - { label: "Organizations", href: "/system/organizations/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [ceb-gross-totals, ceb-coverage-by-year, world-bank-imf-excluded]
owner: open-data
last_checked: 2026-12-10
status: current
---
Organizations reported **{{ceb.2024.total}}** in expenditure to CEB for 2024. The 2025 total of {{ceb.2025.total}} excludes the International Trade Centre, which did not report that year.

These totals are gross. Transfers between organizations can count twice. CEB does not publish a net total.
