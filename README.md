# JSA Local — public development source and desktop release

A Windows-first, local-first Jira rule workbench for project-specific rules and read-only Dry Runs.

## Current versions (2026-12-02)

- **Latest packaged desktop release:** RC1-HF5-H7 / app **v1.5.92** — [download the verified ZIP](releases/JSA_LOCAL_DESKTOP_RC1_HF5_H7_BUILD_SYNC_V1_5_92_20261202.zip).
- **Main-branch TypeScript source baseline:** UX-R5-C / **v1.5.88**. The packaged v1.5.92 compiled runtime and installation scripts are preserved inside the ZIP; the full corresponding TypeScript source was **not included** with that installation package. Do **not** treat `npm run build` from main as a reproducible v1.5.92 build.
- **Safety:** Jira Production Write remains disabled. Read-only Dry Run does not modify Jira issues.
- **Acceptance:** package integrity verified; native Windows installation, actual Jira credentials/project access, and operational Dry Run acceptance remain pending.

For installation, release changes, checksum, and upgrade safety, see [desktop release notes](releases/README_KO.md) and [release status](docs/RELEASE_STATUS.md).

The repository is public. Never commit real Jira account profiles, API tokens, Slack webhooks, local SQLite databases, private data exports, or operational logs.
