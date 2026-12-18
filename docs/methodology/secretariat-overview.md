# Secretariat overview

The Overview shows resources by department, office, mission and priority area. It uses the financial compilation prepared for the Secretary-General’s [UN Secretariat annual report](<https://www.un.org/en/annualreport>).

The compilation brings together the following sources:

- **Regular budget:** expenditure reported in the [proposed programme budget documents](<https://www.un.org/en/ga/fifth/81/ppb2027.shtml>), with detail by department and office.

- **Other assessed resources:** peacekeeping mission and support-account performance reports, and reports on the International Residual Mechanism for Criminal Tribunals. Support-account resources are assigned to the departments using them.

- **Extrabudgetary resources:** financial-statement data prepared by fund for the annual report. UNEP, UN-Habitat and UNODC publish separate financial statements; the compilation includes their non-regular-budget amounts alongside their programme-budget figures. The [audited Schedules of Individual Trust Funds](<https://digitallibrary.un.org/search?ln=en&p=schedule%20of%20individual%20trust%20funds>) provide related fund accounts; the Extrabudgetary page shows the schedule amounts.

The overview uses the compilation as compiled, with its own method. For 2019–2023 it is the same data that the earlier Open UN portal published. A value is changed only where the compilation clearly has an error:

- **UNEP 2025:** the compilation subtracted the 2025 regular budget from the 2024 total. The amount is the 2025 total less the 2025 regular budget ([A/81/5/Add.7, p. 82](<https://documents.un.org/api/symbol/access?s=A%2F81%2F5%2FAdd.7&l=en&t=pdf#page=82>)).
- **ITC:** the budget documents print ITC's extrabudgetary expenditure in Swiss francs. The amount is divided by the rate that the same document applies to that year's expenditure (reviewed in `data/itc-chf-expenditure-rates.json`), in every year, as on the programme budget pages. This also corrects the 2022 row (the compilation multiplied by its rate) and the 2025 row (the compilation repeated the 2024 amount).
- **OCHA 2022:** the compilation has a second row for the Trust Fund for the Strengthening of the Office of the Emergency Relief Coordinator. With it, the fund-year is $246.8 million above the printed schedule total, which the other row matches within $0.1 million. The second row is removed.
- **OHCHR 2020:** the regular-budget row includes UNCTAD's amount, which UNCTAD also has in its own row. That amount is removed from the OHCHR row.
- **Peacekeeping 2025:** for 2019–2024 the compilation has the printed expenditure of each mission and of the support account. For 2025 (July 2024 to June 2025) it has the apportionments. The portal uses the expenditure in the budget performance reports: [A/80/643, table 25](<https://documents.un.org/api/symbol/access?s=A%2F80%2F643&l=en&t=pdf#page=74>) and [A/80/631, table 2](<https://documents.un.org/doc/undoc/gen/n26/024/72/pdf/n2602472.pdf#page=12>).
- **Internal notes:** working notes of the compilation ("– Check", "Leftover (orig …)") are removed from the note column. One entity-code spelling (SASG-Cyp) and one section number (UNON 2022, 29G to 29D) are corrected.

The resulting total combines budget-basis expenditure and financial-statement figures. Regular-budget years are calendar years; peacekeeping periods run from July to June.

### Input corrections

The input files keep the compilation as compiled: `data/un-secretariat-expenses.csv` (2019–2023, equal to the earlier Open UN data and to the 2019–2025 compilation) and `data/un-secretariat-expenses-2024.csv` and `-2025.csv` (extracted by step 10 from the 2019–2025 compilation, unchanged). No value in these files is edited by hand. Each change is one record in `data/secretariat-expenses-reviewed-corrections.json`: the file, the key columns that find the row (`match`), the compiled values of all other columns (`expected`), the corrected columns (`set`), or the removal of the row; the citations (document and page); the reason; and a group. `python/secretariat_input_corrections.py` applies the records whenever the inputs are read. The build fails if a row is missing, if a match finds more than one row, if a compiled value differs from the expected value, if two records change one row, if a record has no citation or reason, or if a record is not used. The groups named in `disabledGroups` (`*-not-applied`) hold earlier review records that would change the compilation's method (for example trust-fund amounts set to schedule totals); they are checked but not applied, so the build fails if the compiled values change. `python/secretariat_controls.py` compares the rows with printed controls; `data/secretariat-overview-reviewed-differences.json` lists the differences that the overview keeps. `python/tests/test_secretariat_input_corrections.py` rebuilds the overview from the compiled inputs and the records and compares each `secretariat-overview-{year}.json` byte for byte with the published file.

We retain the compilation’s amounts and funding categories, with Voluntary labelled Extrabudgetary to reflect that wider scope. Entity tiles follow the compilation’s priority allocations, so an entity can appear under more than one priority. Sidebar breakdowns retain those allocations. Flow ribbons show positive amounts; totals retain signed adjustments. Unitemized amounts remain grouped by reporting entity.

## Peace operations

Peace operations combine peacekeeping operations (PKO), funded through the peacekeeping budget, and special political missions (SPM), funded through the programme budget (PPB). SPM expenditure is not part of the peacekeeping budget. The map uses the annual-report compilation described in the Overview, showing political and peacekeeping missions with approximate geographic positions. Mission grouping follows the portal’s field-placement convention, including residual expenditure for historical missions. Non-field sanctions panels and envoys are grouped with Secretariat entities.
