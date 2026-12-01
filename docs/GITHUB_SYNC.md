# GitHub source synchronization

## Source of truth

Release source snapshot: **JSA Local v1.5.87 / UX-R5-B**, marker `JSA_LOCAL_UXR5B_V1_5_87_20261201`.

The original development artifact was a versioned full Windows source ZIP. GitHub now contains a **public-safe, anonymized source snapshot** based on it. This is not an import of historical Git commit metadata.

## Included

- `src/` TypeScript application source
- `dist/` compiled JavaScript runtime
- `public/` browser UI
- `tests/` automated tests and synthetic fixtures
- `windows/` Windows scripts and launch/check helpers
- `types/`, `fixtures/`, top-level CMD and build configuration
- `SHA256_MANIFEST.txt` of the published source snapshot
- Development history, release state and security policy

## Explicitly excluded

- Real Jira account profiles and personal e-mail identifiers
- DPAPI material, credentials, Slack webhook secrets
- Local SQLite databases, user settings and real Run history
- Corporate Jira issue evidence, real project data and unredacted screenshots
- Historical ZIP files and verbose evidence logs

Corporate/test references were replaced with synthetic placeholders. One regression test fixture was replaced with fully synthetic metadata. The sanitized snapshot was validated with a TypeScript build and 513/513 automated tests. Native Windows operation still requires manual verification.

## Latest status

- UX-R5-A (v1.5.86): built-in rules visible on the Rules main page
- UX-R5-B (v1.5.87): guarded local enablement, condition editing, Dry Run handoff
- UX-R5-C: design/review in progress, NOT part of this committed baseline

No Jira production write function has been enabled.
