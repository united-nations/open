---
id: reconciliation-2024-ceb-overview
kind: method
audience: internal
datasets: [ceb-finance, arwo]
short: "Bridge from CEB UN + UN-DPO ($14,942m) to the Secretariat overview ($14,528m), 2024. Amounts from the UN accounts, not from repo data."
uses: [secretariat-three-totals]
owner: open-data
last_checked: 2026-12-06
status: current
---
Source: team reconciliation (round 2, `ceb-reconciliation.md` §5), from A/79/5 Vol. I and Vol. II. None of these steps can be checked against a data file in the repo, so the public FAQ shows no amounts. The S4 bridge (`data/secretariat-ceb-bridge-2024.json`, embed `secretariat-bridge`) will carry them with citations.

- + $208m multi-partner trust funds that CEB leaves out
- − $874m insurance claims, shared services, staff benefit accruals and capital items
- − $169m accounting basis to budget basis (regular budget)
- + $1,619m UNEP, UNODC, UN-Habitat, ITC and IRMCT. Repo check: the overview extrabudgetary cells of the four entities sum to $1,553.6m; the IRMCT part ($65.5m) is not in the repo (overview MICT row: $66.8m).
- − $1,199m peacekeeping: credits returned ($399m), in-kind ($322m = donated rent $307.8m + airport fees $13.4m), write-offs ($158m), other accounting items
- Unexplained: about $89m (0.6%) = CEB gross-up $44.1m + peacekeeping accrual residual $45.3m.
