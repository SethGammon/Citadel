<div align="center">

# <img src="assets/citadel-banner.svg" width="100%" alt="Citadel" />

**Hand work to Claude Code or OpenAI Codex and pick it up again with the evidence intact.**

[![Tests](https://github.com/SethGammon/Citadel/actions/workflows/tests.yml/badge.svg)](https://github.com/SethGammon/Citadel/actions/workflows/tests.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-green.svg)

[Install](#install) · [First request](#start-using-it) · [Demo](https://sethgammon.github.io/Citadel/) · [Evidence](#what-citadel-can-prove) · [Docs](#documentation)

</div>

Citadel started with a long refactor. New sessions kept retracing old steps,
and agents working in parallel got in each other's way. Citadel keeps the plan
and progress of longer jobs in your repository. You can pick up an active
campaign in another session or split independent tasks across Git worktrees.

**Give it one job.** After [installation](#install), try this in a project
with a failing test. Use `/do` in Claude Code or `$citadel.do` in Codex.

```text
/do Fix one failing test.
Reproduce it first or stop.
Keep all existing assertions.
Run the related tests.
Show the before and after.
Leave changes local for review.
```

For a longer job, inspect the next step with `/do operator` and resume an
active campaign with `/do continue`. For one-off work, `/session-handoff`
gives you a short summary to paste into the next session.

<details>
<summary><strong>See an example of a fix and handoff</strong></summary>

<img src="assets/terminal-demo.svg" width="100%" alt="Illustrative session. An empty cart fails one test. After a local fix all eight cart tests pass. A text handoff leaves the browser checkout for the next session." />

</details>

<!-- BEGIN SOURCE-ONLY: inspect-pr -->

## Try it without installing the plugin

**A PR merged. Did the checkout flow pass on the code that landed?**
The [PR inspector](docs/INSPECT_PR.md) is a separate tool in the development
source checkout. From this repository's root, run the offline example with
Node.js 22 or newer. It uses synthetic data and needs no API key or model.

```bash
node scripts/inspect-pr.js --demo
```

| Revision | Check results |
|---|---|
| PR head `a1b2c3d4a1b2` | Two checks passed. |
| Merge commit `f3e2d1c0f3e2` | One check passed. **Checkout journey** was skipped. |

The two passing checks belong to an earlier revision. Run **Checkout journey**
on the merge commit before signing off on that flow. Review approval and
deployment are outside this inspection.

For a real example, use an authenticated [GitHub CLI](https://cli.github.com/)
to inspect [Citadel's own release PR](https://github.com/SethGammon/Citadel/pull/373).
The command reads GitHub without changing the PR.

```bash
node scripts/inspect-pr.js --pr https://github.com/SethGammon/Citadel/pull/373
```

Run the inspector from the full Git checkout. The slim release archive omits it.

<!-- END SOURCE-ONLY: inspect-pr -->

## Install

Use Node.js 22+ and run the commands for your agent from your Git repository.
Both paths pin [v1.5.0](https://github.com/SethGammon/Citadel/releases/tag/v1.5.0).
Reserve floating `main` for development.

**Native plugin marketplaces · No npm package · [Removal instructions](INSTALL.md#update-rollback-restore-and-leave)**

### OpenAI Codex

```bash
codex plugin marketplace add SethGammon/Citadel --ref v1.5.0
codex plugin add citadel@citadel-local
```

Start a new Codex task and review Citadel's hooks through `/hooks`.

### Claude Code

```bash
claude plugin marketplace add SethGammon/Citadel@v1.5.0 --scope local
claude plugin install citadel@citadel-local --scope local
```

Run `/reload-plugins` if Claude Code is already open. Local scope applies to
plugin registration. To configure project hooks, run `/do setup` in the
target repository, start a fresh Claude Code session and check `/hooks`
before relying on them.

<details>
<summary><strong>Prefer to have your agent install it?</strong></summary>

Paste this into Claude Code or Codex.

```text
Citadel is an open-source operating layer for Claude Code and OpenAI Codex. It
adds one /do entry point, repository-local state that survives sessions,
guarded multi-step workflows, and reviewable evidence with explicit Needs You
and Resume boundaries.

Install Citadel v1.5.0 from https://github.com/SethGammon/Citadel using this
runtime's native plugin marketplace, then enable it for this repository. Use
project-local defaults and preserve removal evidence for every change. Do not clone main or change shared
configuration, sandbox settings, permissions, or user-wide settings without
asking me.

Only interrupt me for a platform-required trust or reload action, or for a real
configuration conflict. Verify the result, then tell me the single next action.
```

</details>

<details>
<summary><strong>Manual, offline, and high-assurance installation</strong></summary>

<br>

1. Open the [GitHub Releases](https://github.com/SethGammon/Citadel/releases)
   page and choose an explicit `vX.Y.Z` release.
2. Download `citadel-vX.Y.Z.tar.gz`, its `.manifest.json`, and its `.sha256`
   sidecar into one directory.
3. Compare the archive's SHA-256 with both published values before extraction.
   A missing asset or mismatch is a blocked install.
4. Extract the archive, then use its single `citadel-X.Y.Z/` directory as the
   immutable source for the governed adoption plan.

From the target repository, with `CITADEL_ROOT` pointing at that extracted
directory, the compact Linux/macOS form is below. Windows users should use the
quoted `$env:CITADEL_ROOT` PowerShell path in [Installation](INSTALL.md).

```bash
node "$CITADEL_ROOT/scripts/adopt.js" plan "$CITADEL_ROOT" \
  --target . --project-runtime codex \
  --out ../citadel-adoption.plan.json --json
```

Review the saved plan. Replace `TOKEN` with the confirmation token from
that plan only when you are ready to apply it.

```bash
node "$CITADEL_ROOT/scripts/adopt.js" apply ../citadel-adoption.plan.json \
  --confirm TOKEN --json

node "$CITADEL_ROOT/scripts/adopt.js" doctor --target . --json
```

Use `--project-runtime claude` for Claude Code or `both` only when both runtime
projections are intentional. Runtime-specific enable steps are in
[Installation](INSTALL.md).

Keep every saved plan outside the target repository. Writing the plan inside
the target changes the preflight snapshot and causes apply to reject
`TARGET_DRIFT`.

See [Installation](INSTALL.md) for checksum verification, updates and rollback.

</details>

## Start using it

Start with a read-only request in a repository you know. Choose the line
for your installed plugin.

**Codex**

```text
$citadel.do review README.md for setup steps a first-time contributor might miss
```

**Claude Code**

```text
/do review README.md for setup steps a first-time contributor might miss
```

The examples below use Claude Code syntax. In Codex use `$citadel.do`
for `/do` and `$citadel.session-handoff` for `/session-handoff`.

| When | Request |
|---|---|
| Before a larger change | `/do preview build a caching layer` to inspect possible routes without running them |
| While reviewing a change | `/do generate tests for the changed files` |
| Before leaving | `/session-handoff` to summarize decisions, checks and remaining work. Copy the response into your next session. |
| Returning to an active campaign or fleet | `/do operator` to inspect the next action, then `/do continue` when ready to proceed |

<details>
<summary><strong>How routing works</strong></summary>

The runtime chooses a workflow for a request in plain language. A preview
shows built-in candidates. It skips active work, local skills and the model's
final choice. See [Routing Preview](docs/ROUTING_PREVIEW.md) for exact commands
and preview limits.

To choose a skill explicitly, use `/do --route /test-gen -- generate tests for the changed files`.
Activation and repository safeguards still apply.

</details>

## What Citadel can prove

**Coordination.** In three matched trials on disposable GitHub repositories,
independent workers and a single Citadel steward each merged 45 of 45 pull
requests. The workers had 106 failed merge attempts and 315 stale branch
updates. The steward merged one PR at a time and avoided both problems.
The trials used GitHub deployment records. Production rollout and speed
remain untested.

**Recovery.** In a local interruption test, restarting blindly repeated three
actions. Citadel's journal repeated none and paused four times when it could
not tell whether the action had taken effect.

**Cost.** The v1 experiment does not support a savings claim. Removing one
timeout pair reversed the result. The [research notes](https://sethgammon.github.io/Citadel/research.html)
include both successful and failed experiments.

### Project accounts and development review

**Improve Citadel on real work.** [Development review](docs/PROGRESS.md)
separates first-attempt CI results from recoveries, tracks a small set of
upstream references and measures active human time per verified result.
[Project profiles](docs/ACCOUNTS.md) keep coding logins separate and let you
review a checkpoint before changing its owner.

Try both offline from the verified archive or the tagged checkout. The
samples use fictional profiles and results. Use `progress review` to
read your local results and `progress scan` to refresh public GitHub data.

```sh
node bin/citadel.js progress demo
node bin/citadel.js work demo
```

### Source-only proof program

The full checkout includes the web dashboard. After starting the server,
open Mission Control at `http://127.0.0.1:4180/#/progress/demo`.

```sh
node scripts/dashboard-server.js
```

<details>
<summary><strong>Inspect the trials and reproduce the evidence</strong></summary>

Run two offline tests from this checkout to see how Citadel handles
interrupted work and competing merges. Both use local fixtures.

```bash
node scripts/test-experiment-operation-recovery.js
node scripts/test-experiment-deploy-steward.js
```

To verify the historical research, extract the [study source at `9bebf1a`](https://github.com/SethGammon/Citadel/archive/9bebf1a0bb3ae4136a6f502dc8169c3ae28561e5.zip)
and run `npm run grant:verify` in that directory. Three of the 17 checks
reject newer source files, including those in v1.4.5. The signed records
cover the study revision.

- [Deploy steward case study](docs/CASE_STUDY_DEPLOY_STEWARD.md), including the interrupted trial excluded from the totals
- [Experiment results and reproduction commands](docs/EXPERIMENTS.md)
- [Public holdout](benchmarks/public-holdout-pilot/REPORT.md) and [bounded hybrid pilot](benchmarks/hybrid-economic-pilot-v2/published-run/REPORT.md)
- [Evaluator start here](docs/grants/EVALUATOR_START_HERE.md) · [Evidence manifest](docs/EVIDENCE_MANIFEST.md)

</details>

## Trust boundary

Citadel runs with your agent's permissions. Keep branch protection, sandbox
settings and human review in place. Checks can report `passed`, `failed`,
`blocked` or `unknown`. A passing check only covers what it tested.

Project state and telemetry stay local by default. Review [Security](SECURITY.md)
and [Privacy](PRIVACY.md) before enabling Citadel in a sensitive repository.

<details>
<summary><strong>What gets installed, and how do I remove it?</strong></summary>

This distribution includes <!-- GENERATED: skill-count -->48<!-- /GENERATED --> skills and <!-- GENERATED: hook-script-count -->36<!-- /GENERATED --> hook scripts across <!-- GENERATED: hook-event-count -->29<!-- /GENERATED --> lifecycle events. The downloadable archive contains a smaller selection of skills than the full source checkout. The active set depends on your runtime and project configuration.

| Location | Contents |
|---|---|
| `.planning/` | Campaigns, runs, evidence, handoffs and telemetry |
| `.citadel/scripts/` | Project-local coordination and reporting utilities |
| `.claude/agent-context/` | Rules for delegated agents |
| `.claude/harness.json` | Project configuration generated by setup |

Use `/unharness` to preview the files Citadel can identify from its installation
records. Review the plan before applying it. Older installs may need manual
cleanup. Remove the marketplace plugin separately using the
[uninstall instructions](INSTALL.md#update-rollback-restore-and-leave).

</details>

## Documentation

[Installation](INSTALL.md) · [CLI reference](docs/CLI.md) · [Agent models](docs/CLI.md#agent-model-configuration) · [Architecture](docs/ARCHITECTURE.md) · [Releases](docs/RELEASES.md) · [Changelog](CHANGELOG.md)

[Ask a question](https://github.com/SethGammon/Citadel/discussions) · [Report a bug](https://github.com/SethGammon/Citadel/issues) · [MIT License](LICENSE)
