---
id: country-total
kind: faq
audience: public
group: payments
rank: 5
question: "Where can I see how much one country gives to the UN System?"
datasets: [ceb-finance, rb-assessments, pk-assessments]
charts: [contributors-treemap, rb-contributors, peacekeeping-contributors]
aliases: [country total, my country, government contributions, Member State, total contributions, how much does a country pay]
short: "On the Contributors page, select the government to see what UN System organizations recorded from it in the year. The total already includes regular-budget and peacekeeping assessments."
see:
  - { label: "Contributors", href: "/system/contributors/" }
  - { label: "Assessed Contributions", href: "/system/contributors/assessments/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [ceb-revenue-not-cash, ceb-assessments-vs-revenue]
owner: open-data
last_checked: 2026-12-16
status: current
---
On the Contributors page, type the country’s name in the search field or select its tile. The panel shows what UN System organizations recorded from that government in the year, assessed and voluntary, for all reporting organizations together, with the amount for each organization.

Some points to keep in mind:

- **It is recorded revenue, not cash.** Organizations record a contribution when it is due or agreed, which can be in a different year from the payment. Payments of assessed contributions are on the Assessed Contributions page.
- **It already includes the assessments.** The regular-budget and peacekeeping assessments are inside this total, so the Secretariat contributor pages should not be added to it.
- **Totals can change a lot between years**, for example when a government signs a large multi-year agreement, which some organizations record in full in the year it is signed.
