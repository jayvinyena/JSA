# JSA Local — UX-R5-C v1.5.88

Windows-first, local-first Jira rule workbench, with explicit read-only Dry Runs.

## Main features
- Built-in six rule catalog with per-project enabled/disabled state
- Separate saved user rule list and optional base-rule condition history
- Explicit rule activation save and guarded local draft editing
- Dry Run execution review, Run comparisons, CSV export, operations and Slack settings

**Jira Production Write is disabled.** Rule activation affects future local Dry Run evaluation, not Jira issues. User-defined rules are saved drafts and are not automatically executable.

Run `npm run build`, `npm test`, or use `START_HERE.cmd` on Windows. Node.js >=22.16.0 required. Windows-native acceptance remains pending.

Latest BUILD_MARKER: `JSA_LOCAL_UXR5C_V1_5_88_20261201`.

Historical release notes and current source status: [development history](docs/DEVELOPMENT_HISTORY.md) and [release status](docs/RELEASE_STATUS.md).

The public source intentionally excludes credentials, company profiles, local SQLite databases and private evidence.
