---
id: location-coverage-by-year-sources
kind: method
audience: internal
datasets: [ceb-finance]
short: "Review sources for the question location-coverage-by-year. Internal; never shown."
owner: open-data
last_checked: 2026-12-16
status: current
---
Sources and checks behind the public answer `location-coverage-by-year` (16 December 2026, review items D-11, C-09, FE1, G4):

- public/data/geographic-expenses-{year}.json summed by entity and level, compared with entity-spending-{year}.json.
- 2010: 30 organizations, no entity-spending-2010.json. 2011: 33.35bn against 41.54bn (8.19bn less); no Peacekeeping Operations; UN Secretariat 4.58bn against 4.36bn (UN-Habitat 226M in entity-spending, absent from the location file).
- 2012–2017: Peacekeeping Operations only at level global (7.27–8.88bn); UN Secretariat exceeds entity-spending by the UN-Habitat amount (167–197M); UN-Habitat absent.
- 2018: Peacekeeping Operations absent; UN Secretariat 14.23bn (global 8.71bn) against 6.24bn. 2019: Peacekeeping Operations 0.01bn; UN Secretariat 14.37bn (country 9.69bn) against 6.62bn; for example South Sudan 824.8M under UN Secretariat (verify3 G4).
- 2020 onwards: Peacekeeping Operations by country (2020 country 6.83bn).
- The text does not name the export labels, so it stays true when C-09 adds year-scoped labels. If DECISION C4 drops 2010 from Locations, delete the 2010 bullet.
