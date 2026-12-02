# JSA Local release status — 2026-12-02

| Area | Latest | Verification / limitation |
|---|---|---|
| Windows packaged release | **RC1-HF5-H7 / v1.5.92** | Exact ZIP: [desktop release](../releases/README_KO.md), SHA256 `670d65e821f90ea3b2590b2b6dab0a050bf82264fddcbcc2e9c25341f530cd93` |
| Application build marker | `JSA_LOCAL_UXR5D_HF5H6_SETTINGS_V1_5_92_20261202` | Matches the packaged HTML, domain, server and background launcher expectations |
| Archive integrity | 71/71 CRC, 44/44 manifest entries | PASS on the uploaded ZIP; does not imply native Windows acceptance |
| Main TypeScript source | **UX-R5-C / v1.5.88** | Not synchronized to v1.5.92; newer ZIP is compiled-runtime deployment, **not a reproducible source build** |
| Desktop installation | Korean menus, stable icon, graceful shutdown, version checks | Windows real-install acceptance **PENDING** |
| First use | Clean onboarding and project-name/key search | Live Jira account/project acceptance **PENDING** |
| Rule engine | RULE-001..006, per-project Dry Run evaluation | Existing behavior preserved; live parity acceptance **PENDING** |
| Jira Production Write | **DISABLED** | Read-only safety contract preserved; do not enable during installation |

The public release artifact contains no user SQLite DB, personal credentials, tokens or operational export files. The application contains generic project-key examples in UI help text, not a preconfigured account or connection.
