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
short: "Organizations report part of their expenditure for regions or for global work, and these amounts are not divided among countries."
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [location-totals-not-allocated]
owner: open-data
last_checked: 2026-12-16
status: current
---
Organizations report part of their expenditure for a region or for global work, for example the work of their headquarters or of a regional office. These amounts are not divided among countries, because the source does not say which countries they benefit.

For 2025, of the total, organizations reported {{locations.2025.countries}} for individual countries, {{locations.2025.regions}} for regions and subregions and {{locations.2025.global}} for global and interregional work.

So the country figures add up to less than the UN System total, and a country’s figure does not include its share of regional or global work.
