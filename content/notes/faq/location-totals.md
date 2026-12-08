---
id: location-totals
kind: faq
audience: public
group: which-number
rank: 6
question: "Why do the country figures on the Locations page not add up to the UN System total?"
datasets: [ceb-finance]
charts: [locations-map]
aliases: [regional, global, headquarters, not allocated, country sum]
short: "Organizations report part of their expenditure for regions or for global work, and this site does not divide those amounts among countries."
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [location-totals-not-allocated]
owner: open-data
last_checked: 2026-12-06
status: current
---
Organizations report part of their expenditure for regions or for global work, and this site does not divide those amounts among countries. In 2024, of {{ceb.2024.total}} in total, {{locations.2024.countries}} was reported for countries, {{locations.2024.regions}} for regions and subregions, and {{locations.2024.global}} for global work.
