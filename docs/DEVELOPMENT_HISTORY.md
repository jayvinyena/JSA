# Development history

This log summarizes completed JSA Local milestones from the available local release archives. Individual historical ZIPs are not Git commits.

| Stage | Version | Key outcome |
|---|---|---|
| G3-C18-F through G3-C18-K | 1.5.63–1.5.68 | Operational overview, alerts, navigation and empty-state guidance |
| G3-C19-A through G3-C19-H | 1.5.69–1.5.76 | Diagnostics, corrective guidance, operations UI hierarchy and Windows acceptance runner |
| G3-C20-A | 1.5.77 | Read-only Dry Run aggregate comparison |
| G3-C20-B | 1.5.78 | Per-work-item candidate difference |
| G3-C20-C | 1.5.79 | Server-side comparison search/filter/paging |
| G3-C20-D | 1.5.80 | Read-only filtered CSV export |
| G3-C20-E | 1.5.81 | Export-scope preview and count consistency checks |
| UX-R1 | 1.5.82 | Four task-oriented primary menus and navigation continuity |
| UX-R2 | 1.5.83 | Rule-save-to-Dry-Run handoff and result shortcuts |
| UX-R3 | 1.5.84 | Operational run-to-comparison navigation |
| UX-R4 | 1.5.85 | Shared type scale, button hierarchy and density |
| UX-R5-A | 1.5.86 | Built-in rules visible on primary Rules page |
| UX-R5-B | 1.5.87 | Guarded rule enablement, condition editing and Dry Run preparation |
| UX-R5-C | unreleased | Rule library/condition-history information architecture under review |

## Engineering guardrails

- Local-first, Windows-first, SQLite-based data persistence.
- No Jira production writes; expected forbidden responses are HTTP 403.
- Read-only preview/comparison is distinct from execution authorization.
- Avoid additional database schema or background services where unnecessary.
- Preserve user-owned profiles, credentials, rule drafts, and historical Run data.
- Build/automated test results do not equal Windows-native acceptance.

## Source completeness

This GitHub repository currently contains release documentation. The local source snapshot has not been transferred into the repository yet, and this documentation is not evidence of source publication or a successful Windows installer.
