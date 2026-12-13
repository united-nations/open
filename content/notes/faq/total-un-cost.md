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
short: "For 2025, organizations reported {{ceb.2025.total}} in gross expenditure, which can count transfers between organizations twice."
see:
  - { label: "Organizations", href: "/system/organizations/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [ceb-gross-totals, ceb-coverage-by-year, world-bank-imf-excluded]
owner: open-data
last_checked: 2026-12-13
status: current
---
Organizations reported **{{ceb.2025.total}}** in expenditure to CEB for 2025. Not every organization reports every year, so totals for different years can include different organizations.

These totals are gross. Transfers between organizations can count twice. CEB does not publish a net total.
