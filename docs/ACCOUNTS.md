# Project accounts

Keep work and personal accounts separate on the same computer. Citadel
remembers a choice per project directory and provider. A login does not
select anything. Switching projects never changes the global login.

## Start a session

From the verified archive or a tagged checkout, substitute
`node bin/citadel.js` for `citadel`.
Use the absolute script path and `--project-root PATH` for another checkout.
Run these in your own terminal. Use short public-safe aliases
such as `work` or `personal`. Choose a lowercase letter first, followed by
up to 31 lowercase letters, digits or hyphens.

```sh
citadel accounts add codex work
citadel accounts login codex work
citadel accounts select codex work
citadel accounts launch codex
```

Repeat with `claude` or a second alias. Sign-in happens in the native CLI,
which may show a browser link or one-time code. Keep that terminal private.
Each Codex or Claude profile starts with a fresh configuration directory.
Use `bind` to associate an existing native sign-in in that directory.

```sh
citadel accounts list
citadel accounts status codex work
citadel accounts status --json
citadel accounts select codex personal --project-root ../other-project
```

`list` is offline. An asterisk marks the current project choice. `status`
checks one alias, one provider, or every alias. It can contact the provider
through its installed CLI. A successful status command means the inspection
ran. Check each row for `ready` before relying on it. No command rotates
accounts on error, cost or usage limits.

## GitHub

GitHub profiles pin the user active in the standard GitHub CLI for github.com.
Check the active login with `gh auth status` in a private terminal first.

```sh
citadel accounts add github work
citadel accounts bind github work
citadel accounts select github work
citadel accounts status github
```

Use [GitHub's account switcher](https://cli.github.com/manual/gh_auth_switch)
yourself if you need a different login. That can affect other projects.
Citadel never runs a GitHub login, switch, logout or write. Binding another
alias while a different user is active lets a project detect a later
mismatch. There are no parallel isolated GitHub sessions. The CLI's
[credential store](https://github.com/cli/cli/blob/trunk/internal/config/config.go)
can be shared across configuration directories. Presence of a GitHub token,
host or configuration directory override makes verification unknown.

## What a check proves

| Status | Meaning |
| --- | --- |
| `unbound` | No identity has been pinned yet. Sign in or bind. |
| `unchecked` | An offline listing found a binding. |
| `ready` | The native CLI reported the same identity at check time. |
| `changed` | The native user differs. Restore the original login or create another alias. |
| `signed-out` | The CLI explicitly reported no sign-in. |
| `unavailable` | The executable or profile directory is missing. |
| `unknown` | The CLI timed out or could not attest the expected sign-in. |

- Codex uses `CODEX_HOME` and the [local app server](https://learn.chatgpt.com/docs/app-server)
  to read ChatGPT identity without requesting token refresh or starting a
  thread. The comparison uses the reported email plus account and workspace
  IDs if available. An email alone cannot distinguish two workspaces sharing
  that email. Status can show primary Codex window use and reset time.
- Claude uses a separate [configuration directory](https://code.claude.com/docs/en/authentication)
  through `CLAUDE_CONFIG_DIR`. [Claude Code auth status](https://code.claude.com/docs/en/cli-reference)
  must report the chosen directory, a Claude.ai sign-in and an email. The
  organization ID is compared when reported. Directory reporting requires
  Claude Code 2.1.268 or later.
- GitHub uses `gh api --hostname github.com user --jq .id` to check the
  numeric user ID. This needs network access. Repository permissions,
  validity of future requests, and billing eligibility remain unverified.
- API-key-only and ambiguous identities cannot be selected. Missing quota
  data stays unknown. Quota never authorizes spending.

Launching requires a terminal and a fresh matching identity. Only Codex or
Claude can launch. No custom command, prompt, approval setting or sandbox flag
is accepted. The provider runs in the selected project with its native
policies. Review the project's trust prompts and provider settings, especially
for fresh profiles. Profiles do not isolate files or OS processes. Other
shells, Git and already running sessions retain their own environment.

## Select a profile and pin work

Use `citadel accounts pick codex` or `citadel accounts pick claude`
in a terminal. Pick checks the listed profiles, accepts a number, then
checks the chosen reference again. Press Enter to cancel. Existing
checkpoints keep their original binding when the project selection changes.

```sh
citadel work check
citadel work start docs-pass --provider codex --github --next implement
citadel work save docs-pass --next verify
citadel work list
citadel work resume docs-pass
citadel work resume docs-pass --launch
```

Use a trusted Git checkout root with an initial commit. `--github` requires
a separately verified project selection. Omit it for work with no pinned
GitHub actor. Neither choice permits a write or certifies repository
permissions. Recheck the actual actor and scope at the destination before
any approved external action. Provider sessions are interactive and enforce
their own access controls. This tool does not intercept the actions of
a running process.

`work check` collects selected aliases and available health. Use
`work check --all` only if you want other local aliases to appear in
this checkout's dashboard for 15 minutes. Run the narrower check to
replace that cache sooner. The cache never authorizes a launch. The
dashboard is a snapshot. Refresh it after a change or an expired login.

A checkpoint pins a branch, commit, index and fingerprint of Git-visible
changes, including untracked files. Ignored files are outside this check.
Review any changes, then explicitly save again under the original verified
profile. A save preserves the current files in place and records digests.
It does not back up their contents. Commit or back up valuable work
separately. Very large changes, unsafe links and changed submodules can
require a clean checkpoint. Never trust Git filters from an unknown project.

### Resolve a lost response

Before a separately authorized action with a possible external effect, use
`citadel work save docs-pass --next review --pending`. If the response
is lost, inspect the destination and acting account through a read-only
path. Leave the job pending if the outcome is uncertain. Do not retry.

```sh
citadel work reconcile docs-pass --resolution applied --evidence local-readback.json
```

Use `absent` only for a confirmed absence. The journal keeps the
operator's conclusion and a digest of the supplied file. It cannot
independently validate a remote service from that file. Review is the
next step. Reconciliation never issues a request, supplies an approval
or changes the selected identities. An unrecorded effect cannot be detected.

### Move between isolated profiles

Select the destination first. Preview the target and files in the trusted
checkout, confirm the exact preview, then ask for a **fresh** session.

```sh
citadel accounts pick claude
citadel work handoff docs-pass --to claude
citadel work handoff docs-pass --to claude --confirm TOKEN
citadel work brief docs-pass
citadel work resume docs-pass --launch
citadel work finish docs-pass
```

Replace `TOKEN` with the value from the current preview. A changed
workspace, selection or journal invalidates a stale preview. Use
`--github` on both handoff calls to add or explicitly change a pinned
GitHub actor. Otherwise that actor must match. The destination must be
verifiable. An expired source login may be replaced through this manual
review without reopening that profile. A pending action blocks transfer.

If work changed after the last checkpoint and the original session expired,
review the diff and untracked files, then use `--review-changes` on both
handoff calls. Confirmation covers the current file fingerprints. Another
edit invalidates the preview. `work brief` prints a small note to review
before sharing. It omits profile aliases, paths and raw provider output.

The new session can read the checkout. It does not receive conversation
history, provider data, previous grants or an automatic prompt. The
checkpoint is a local summary of the job id, owner, revision, changed-file
count, effect and next step. Starting a provider does not mean the work
passed. Verify outputs and save any new changes before finishing.

These commands and [development review](PROGRESS.md) ship with the
release CLI. The web dashboard requires the full tagged checkout.

## Manage local state

```sh
citadel accounts logout codex work
citadel accounts clear codex
citadel accounts remove codex work
```

Logout uses the native CLI and affects every project using that profile.
Clear only removes this project's selection. Clear all references before
removing a profile. Removal forgets the alias and retains native files.
Sign out before removing if you want to revoke access. A recreated alias
gets a new reference. Project paths are resolved to real directories, so
separate worktrees have independent selections. Clear before moving a project.

The OS user's `~/.citadel-accounts/profiles.json` holds aliases, random
references, identity digests and project path digests. These digests are
local comparisons, not encryption. Keep the file private. Native tools manage
their own configuration, credentials and history under
`~/.citadel-accounts/instances/<ref>` or their own OS credential store.
Citadel does not open those files, copy tokens or persist native status output.
The local registry uses private POSIX permissions or inherited Windows home
permissions. Keep the home directory private and outside any shared repository.
Corrupt, linked or unsafe settings block use. If a process crashed while
updating, verify no account command is active before removing the empty
`~/.citadel-accounts/.updating` lock directory.

## Local integration

Import `core/accounts` from trusted local code. No call accepts an executable
or configuration path from project files.

- `listAccounts(projectRoot)` returns sanitized rows synchronously.
- `await inspectAccounts(projectRoot, { provider, alias })` checks matching
  rows. Filters are optional. Supply a provider when filtering by alias.
- `await selectedAccount(projectRoot, provider)` checks one project binding
  without a quota query. It returns a row or `null` if no selection exists.
- `await launchAccount(projectRoot, provider, { expectedRef })` rechecks the
  selected reference and identity. Only an explicit interactive handoff
  should call this. Success returns `{ provider, alias, completed: true }`.
  Treat errors, missing selections and any status other than `ready` as a stop.

Rows contain `provider`, `alias`, `ref`, `selected`, `status` and `limits`.
Only the opaque `acct_` reference is needed in a checkpoint. Never place
native status output, identities or configuration paths there. Limits are
`null` or an object with `used_percent`, `window_minutes` and `resets_at`
(UTC ISO timestamp). Unavailable fields are null.

The separate profile design draws on [T3 Code's Codex provider instances](https://t3.codes/docs/providers-codex).
Citadel adds an explicit project selection and compares the pinned identity
again before opening a terminal.
