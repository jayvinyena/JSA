# JSA Local

JSA Local is a **local-first Windows Jira automation workbench** for rule drafting, read-only Dry Runs, execution history, comparisons, operational reviews and CSV exports.

## Latest source baseline

- **Version:** v1.5.87 — UX-R5-B (2026-12-01)
- **BUILD_MARKER:** `JSA_LOCAL_UXR5B_V1_5_87_20261201`
- **Source:** Published on this branch. Includes TypeScript modules, compiled JavaScript, web UI, tests, Windows launch and acceptance scripts.
- **Validation:** TypeScript build PASS; public sanitized snapshot **513/513 automated tests PASS**.
- **Windows native acceptance:** Still pending.
- **Next step:** UX-R5-C rule listing/condition history integration (not implemented in this snapshot).

## Main workflows

| Menu | Workflow |
|---|---|
| Rules | Built-in RULE-001–006, project enablement, condition drafts, custom rules and templates |
| Dry Run | Read-only evaluation, result inspection, Run history, comparisons, CSV |
| Operations | Scheduled Dry Run status, Slack notification settings and diagnostics |
| Settings | Local project profiles, Jira accounts and read-only query history |

### Run locally

Requires Windows for Windows-specific credential storage; Node.js >=22.16.0.

```powershell
npm install
npm run build
npm test
```

To start from an extracted Windows source directory, run `START_HERE.cmd`. For the latest offline precheck use `WINDOWS_ACCEPT_UXR5B.cmd`. A green automated test result is **not** Windows native acceptance.

**Jira production writes remain disabled**, including after changing local rule settings. No operation here authorizes Jira modifications.

## Public-source safety

The repository contains a *sanitized source snapshot*. Corporate account examples, project keys and related test identifiers were replaced with synthetic values; private user profiles, live Jira exports, local databases, secrets, and unredacted evidence images are intentionally excluded. Historical ZIP releases are **not** reconstructed as Git commits; their milestone summaries are in [Development history](docs/DEVELOPMENT_HISTORY.md).

See [release status](docs/RELEASE_STATUS.md), [sync notes](docs/GITHUB_SYNC.md) and [security policy](SECURITY.md).
