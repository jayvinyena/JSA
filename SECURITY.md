# Security and publishing policy

**This repository is public.** Never commit:
- Jira passwords, API tokens, account profiles, OAuth credentials, credential vaults or Windows DPAPI outputs.
- Slack webhook URLs, Slack messages or project communications.
- User-owned local SQLite databases, saved preferences, runtime logs, live CSV exports or personal/corporate project reference files.
- Private issue metadata, private run history or unredacted screenshots.

Use synthetic data for fixtures. Remove or anonymize corporate account emails, sites, project names and issue keys before publication. Scan existing sources and historical docs rather than relying solely on .gitignore.

JSA Local currently disables production Jira mutations by design. Do not weaken this guard without an explicit dedicated safety review and separate approval.
