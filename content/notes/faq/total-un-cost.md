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
short: "In 2024, the UN System organizations that report to the shared UN financial statistics had a total expenditure of {{ceb.2024.total}}, a gross figure that counts transfers between them twice."
see:
  - { label: "Organizations", href: "/system/organizations/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [ceb-gross-totals, ceb-coverage-by-year, world-bank-imf-excluded]
owner: open-data
last_checked: 2026-12-06
status: current
---
In 2024, the organizations that report to the UN System Chief Executives Board for Coordination (CEB) had a total expenditure of **{{ceb.2024.total}}**. For 2025 the total is {{ceb.2025.total}}, but the International Trade Centre did not report for 2025, so use 2024 for comparisons.

This total is gross. CEB uses each organization’s own financial statements and does not remove transfers between UN organizations, so money that one organization gives to another can count twice. CEB does not publish a net total.

<!-- more -->

The data has {{ceb.2024.lines}} lines: CEB reports the UN Secretariat in two parts (“UN Secretariat” and “Peacekeeping Operations”), and some Secretariat units with their own financial statements, such as UNEP and UNODC, as their own lines. The World Bank Group and the International Monetary Fund are not included. Examples of transfers: the Central Emergency Response Fund gives grants to WFP, UNICEF and other agencies; the regular budget gives grants to UNRWA, UNHCR and UN-Women.
