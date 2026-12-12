## What changed

<!-- A few sentences. Link the issue if one exists. -->

## Verification

- [ ] `npm test` passes locally
- [ ] I checked that file paths and command execution work across supported platforms.

<!-- Name the OS, Node version and commands you actually ran. Note any checks skipped or blocked. Delete inapplicable lines below. -->

- [ ] For hooks, I ran `node hooks_src/smoke-test.js`, `node scripts/verify-hooks.js` and `node scripts/integration-test.js`. I updated hook registrations where needed.
- [ ] For skills, I ran `node scripts/skill-lint.js {name}` and validated any new scenarios with `node scripts/skill-bench.js --skill {name}`.
- [ ] For security changes, I covered the [security checklist](https://github.com/SethGammon/Citadel/blob/main/SECURITY.md#security-checklist-for-harness-changes) and updated `THREAT_MODEL.md` if the boundary changed.

## Notes for the reviewer

<!-- Tradeoffs, things you were unsure about, follow-ups deliberately left out. -->
