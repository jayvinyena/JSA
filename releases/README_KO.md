# JSA Local — Windows Desktop RC1-HF5-H7 (2026-12-02)

## Verified archive

- File: [JSA_LOCAL_DESKTOP_RC1_HF5_H7_BUILD_SYNC_V1_5_92_20261202.zip](JSA_LOCAL_DESKTOP_RC1_HF5_H7_BUILD_SYNC_V1_5_92_20261202.zip)
- Application version: `1.5.92`
- Build marker: `JSA_LOCAL_UXR5D_HF5H6_SETTINGS_V1_5_92_20261202`
- Package SHA-256: `670d65e821f90ea3b2590b2b6dab0a050bf82264fddcbcc2e9c25341f530cd93`
- Git blob SHA-1: `99c3256e41c478f7f483c4c9579965f5e7523fc0`
- Contents: 71 ZIP entries, 44 application-manifest entries, desktop installation scripts and the user guide
- Local ZIP CRC and file checksums: PASS (71/71 entries, 44/44 application files)
- Live Windows installation / real Jira integration: **PENDING**

## What is included

1. **Windows setup:** localized, readable six-step install; per-user paths, desktop icon, silent background Node.js startup, configurable `18765`–`18774` localhost port, safe running-instance handling, and build-identifier consistency checks.
2. **First use:** Jira account authentication, searchable Jira project list (project name or key, including remote search beyond the initial 100), Jira field and workflow-status selection, scope validation, optional sample DEMO, and explicit read-only onboarding.
3. **Project settings:** reuse onboarding metadata selectors for start date, due date, milestone/fixVersions, done/in-progress/excluded status groups, and rule enablement; show review before save. To Do is not considered in progress.
4. **Data safety:** retain existing profiles and SQLite on upgrade; explicit local backup and confirmation to initialize a new profile; no automatic deletion of backup snapshots.
5. **Application lifecycle:** application-level graceful shutdown with in-flight-work protections, emergency stop scripts for recovery; Jira Production Write **remains blocked**.

## Installation / upgrade

1. Download the ZIP and verify its SHA-256 against [checksum](JSA_LOCAL_DESKTOP_RC1_HF5_H7_BUILD_SYNC_V1_5_92_20261202.zip.sha256).
2. Extract the ZIP **in full to a new folder**.
3. Close any running JSA through the application **종료** button. Run `INSTALL_JSA.cmd`.
4. Select **기존 설정 유지** when upgrading. Only use reset after reviewing the backup and explicitly confirming data removal.
5. Start JSA from the desktop shortcut. On first use, follow the account → project → field/status → read-only verification workflow.

Never publish `%LOCALAPPDATA%\TinyDec\JiraSequentialAutomation` contents, credential stores, SQLite or backup ZIPs.

## Important repository/source distinction

The ZIP is the **exact release artifact**, including compiled `dist/*.mjs`, `public/*`, and installer scripts. The package does **not** provide the corresponding **TypeScript `src/*.mts` files or full test suite**. The root of this Git repository is still the public-safe v1.5.88 source snapshot. To continue normal development, reconcile the missing TypeScript changes separately rather than rebuilding v1.5.92 from that older source.

## Acceptance and restrictions

- ZIP integrity verification is not proof of native Windows execution or the live Jira API.
- Jira actual modifications are not enabled; local rule activation only affects future read-only candidate generation.
- First-run/demo behavior and state mapping must be verified for the intended Jira project.
