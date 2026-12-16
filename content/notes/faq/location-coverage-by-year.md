---
id: location-coverage-by-year
kind: faq
audience: public
group: which-number
rank: 8
question: "Why does peacekeeping appear differently on the Locations page in some years?"
datasets: [ceb-finance]
charts: [locations-map]
aliases: [peacekeeping, Peacekeeping Operations, UN-Habitat, UN Secretariat, "2010", "2011", "2018", "2019", coverage, time series]
short: "The location data reports peacekeeping by country from 2019, and under its own name from 2020; earlier years show one global amount or none."
see:
  - { label: "Peacekeeping Operations in the Organizations chart", href: "/system/organizations/#entity=Peacekeeping%20Operations" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [location-totals-not-allocated, un-dpo-definition]
owner: open-data
last_checked: 2026-12-16
status: current
---
The location data comes from a different CEB source file than the Organizations page. In some years, this file reports peacekeeping and UN-Habitat differently:

- **2020 onwards:** Peacekeeping Operations is reported by country.
- **2019:** peacekeeping expenditure is reported by country, but under UN Secretariat.
- **2018:** peacekeeping expenditure is one global amount under UN Secretariat.
- **2012–2017:** Peacekeeping Operations is one global amount and is not divided among countries. UN-Habitat is included in UN Secretariat.
- **2011:** the file has no peacekeeping expenditure and is $8.2bn below the organization totals. UN-Habitat is included in UN Secretariat.
- **2010:** the file covers 30 organizations, and no organization totals are available for comparison.

For countries with peacekeeping missions, country totals before 2019 therefore do not include peacekeeping expenditure.
