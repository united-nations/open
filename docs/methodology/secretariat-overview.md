# Secretariat overview

The Overview shows resources by department, office, mission and General Assembly priority. It uses the financial compilation prepared for the Secretary-General’s [UN Secretariat annual report](<https://www.un.org/en/annualreport>).

The compilation brings together the following sources:

- **Regular budget:** expenditure reported in the [proposed programme budget documents](<https://www.un.org/en/ga/fifth/81/ppb2027.shtml>), with detail by department and office.

- **Other assessed resources:** peacekeeping mission and support-account budget and performance reports, and reports on the International Residual Mechanism for Criminal Tribunals. Support-account resources are assigned to the departments using them.

- **Extrabudgetary resources:** financial-statement data prepared by fund for the annual report. The [audited Schedules of Individual Trust Funds](<https://digitallibrary.un.org/search?ln=en&p=schedule%20of%20individual%20trust%20funds>) provide related fund accounts; the annual-report compilation has its own presentation, whose fund amounts can differ from the schedules’ expense column.

UNEP, UN-Habitat and UNODC publish separate financial statements. The compilation includes their separately reported non-regular-budget amounts alongside their programme-budget figures. ITC’s extrabudgetary amount instead comes from programme-budget tables. From 2022 the amount is the Swiss-franc expenditure divided by the UN budget rate of the year after the expenditure year (the rate in the row note); the build fails when a row does not reproduce its note. These amounts cover resources outside the regular budget, including some assessed financing.

The resulting total combines budget-basis expenditure and financial-statement figures. Regular-budget years are calendar years; peacekeeping periods run from July to June. The 2025 compilation printed budget allocations (apportionments) for peacekeeping missions and the support account. For 2025 (July 2024 to June 2025), the portal replaces them with the expenditure column of the budget performance reports: [A/80/643, table 25](<https://documents.un.org/api/symbol/access?s=A%2F80%2F643&l=en&t=pdf#page=74>), [A/80/631, table 2](<https://documents.un.org/doc/undoc/gen/n26/024/72/pdf/n2602472.pdf#page=12>) and, for MINUSMA, also [A/80/590](<https://documents.un.org/api/symbol/access?s=A%2F80%2F590&l=en&t=pdf>). Residual Mechanism rows for 2019–2024 use the expenditure printed in its budget reports (A/75/383, A/76/411, A/77/528, A/78/534, A/79/555, A/80/505); the 2025 row is the approved budget in [A/80/505, table 10](<https://documents.un.org/api/symbol/access?s=A%2F80%2F505&l=en&t=pdf#page=19>), because 2025 expenditure is not yet published. Every overview record carries `amountBasis`, which states what its amount measures. Reviewed input corrections are listed in `data/secretariat-expenses-reviewed-corrections.csv`; the build compares the rows with printed controls (`python/secretariat_controls.py`) and lists accepted differences in `data/secretariat-overview-reviewed-differences.json`.

We retain the compilation’s amounts and funding categories, with Voluntary labelled Extrabudgetary to reflect that wider scope. Entity tiles follow the compilation’s priority allocations, so an entity can appear under more than one priority. Sidebar breakdowns retain those allocations. Flow ribbons show positive amounts; totals retain signed adjustments. Unitemized amounts remain grouped by reporting entity.

## Peace operations

Peace operations combine peacekeeping operations (PKO), funded through the peacekeeping budget, and special political missions (SPM), funded through the programme budget (PPB). SPM expenditure is not part of the peacekeeping budget. The map uses the annual-report compilation described in the Overview, showing political and peacekeeping missions with approximate geographic positions. Mission grouping follows the portal’s field-placement convention, including residual expenditure for historical missions. Non-field sanctions panels and envoys are grouped with Secretariat entities.
