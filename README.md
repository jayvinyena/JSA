# JSA Local

JSA Local is a Windows-first local automation workbench for reviewing Jira rule behavior using read-only Dry Runs, inspecting execution history, comparing results, and managing local rule drafts.

> **Safety:** Jira production writes are disabled by design in the current baseline. Editing a rule or changing a Dry Run setting does not authorize production changes.

## Latest verified release

- **Version:** v1.5.87 (UX-R5-B, 2026-12-01)
- **BUILD_MARKER:** `JSA_LOCAL_UXR5B_V1_5_87_20261201`
- **Build:** TypeScript Production Build PASS
- **Tests:** 513/513 PASS on the release baseline
- **Windows native acceptance:** Pending
- **Work in progress:** UX-R5-C (rule library information architecture), not yet released

The source snapshot and Windows launch files are being organized for a secure repository sync. This repository was initialized with documentation first; **the complete application source has not yet been pushed**. Do not treat this repository alone as a runnable release until the source sync has been completed.

## Application areas

- **Rules:** built-in RULE-001~006, project-specific enablement, conditions, custom drafts, templates
- **Dry Run:** prepare and evaluate without Jira writes; inspect candidates, execution history, compare runs, export results
- **Operations:** read-only operational health, scheduled Dry Run status, Slack notification settings
- **Settings:** profiles, Jira accounts, diagnostics and read-only lookup history

## Local usage (once source sync is complete)

Requires Node.js >= 22.16.0 and Windows for Windows-specific credential/storage integration.

```powershell
npm run build
npm test
```

For packaged Windows builds, use `START_HERE.cmd`. The version-specific `WINDOWS_ACCEPT_*.cmd` validates local release assets, but does not substitute for Windows manual acceptance.

## Project history

See [development history](docs/DEVELOPMENT_HISTORY.md), [current release status](docs/RELEASE_STATUS.md), and [security policy](SECURITY.md).

## Publishing safety

The repository is **public**. Do not commit Jira credentials, API tokens, Slack webhooks, personal accounts, corporate project snapshots, real work-item exports, local SQLite databases, or secrets. See `.gitignore`.
