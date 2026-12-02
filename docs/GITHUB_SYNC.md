# GitHub sync — 2026-12-02

## Public repository state

- `main` TypeScript and its tests represent **v1.5.88** (UX-R5-C).
- [Release ZIP](../releases/JSA_LOCAL_DESKTOP_RC1_HF5_H7_BUILD_SYNC_V1_5_92_20261202.zip) contains the exact **v1.5.92 / RC1-HF5-H7** Windows executable distribution, including compiled runtime and installer.
- SHA-256 of the exact archived ZIP is `670d65e821f90ea3b2590b2b6dab0a050bf82264fddcbcc2e9c25341f530cd93`.
- **Source gap:** the installer ZIP does **not** contain the matching TypeScript source and full regression suite. Do **not** update the root `package.json` version or claim that the source is synchronized until that source is obtained, reviewed and tested.

## Data and safety exclusions

Never publish Jira/Slack secrets, company account profiles, user SQLite, DPAPI files, server-side live exports, backup archives or runtime logs. GitHub release ZIP is a sanitized distributable; user-specific data is stored outside the application directory.

Jira Production Write remains disabled. A GitHub source commit does not constitute approval for Jira writes, Windows production acceptance or operational data parity.
