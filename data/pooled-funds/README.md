# Pooled funds overview

`python/34-export_pooled_funds_overview.py` writes
`public/data/pooled-funds-overview.json` for the Pooled Funds landing page.
Run it after `28-export_mptf.py`, `33-export_ocha.py` and the CEB revenue
pipeline. It does not add totals across sources.

- `portfolio-overlap.json` is the reviewed list of MPTF Office funds that are
  OCHA country-based pooled funds. The script stops when an MPTF fund with
  typology "UN Secretariat Fund" and category "Humanitarian" is not on the
  list, or when shared MPTF deposits exceed OCHA paid contributions by more
  than US$500 in a fund-year.
- CEB revenue sub-types R03A (UN inter-agency pooled funds), R03B
  (single-agency thematic funds) and R03C (global vertical funds) are recipient
  revenue, not contributions. CEB splits earmarked revenue by sub-type only
  from 2018.
- The system-wide UN Pooled Funds Database, which the MPTF Office compiles for
  the Fiduciary Management Oversight Group, is not public. Funds administered
  by UNICEF, UNFPA, UN Women, WFP, FAO, ILO, IOM or UNOPS therefore have no
  fund-level source here.
