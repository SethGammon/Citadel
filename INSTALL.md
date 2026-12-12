# Install Citadel

The canonical stable installation guide. Citadel installs through the native
plugin marketplace in Claude Code or OpenAI Codex. GitHub Releases remain the
version and high-assurance artifact boundary; source `main` is development-only,
and the public npm package named `citadel` is unrelated to this project.

## Prerequisites

- **Claude Code** or **OpenAI Codex**: the runtime Citadel extends.
- **[Node.js 22+](https://nodejs.org/)**: a supported LTS release required for hooks and scripts.
- A git repository you want Citadel to manage.

Authentication depends on the runtime you use. Citadel layers on top of the runtime you already have configured. There is no build step and no `npm install`; Citadel runs directly on Node.js.

## Recommended: Native Plugin Marketplace

The commands below pin `v1.4.5`. If that tag is not present on
[GitHub Releases](https://github.com/SethGammon/Citadel/releases), stop rather
than substituting floating `main`.

### OpenAI Codex

```bash
codex plugin marketplace add SethGammon/Citadel --ref v1.4.5
codex plugin add citadel@citadel-local
```

Check `codex plugin list --json` for the installed version. Start a new
Codex task in your repository, review the installed commands through
`/hooks` and try `$citadel.do review README.md`. Where this guide uses
`/do`, select Citadel's `do` skill in Codex.

### Claude Code

```bash
claude plugin marketplace add SethGammon/Citadel@v1.4.5 --scope local
claude plugin install citadel@citadel-local --scope local
```

Use `/reload-plugins` if Claude Code is already open. Local scope makes the
plugin available only for you in this repository. Try `/do review README.md`
to check that the skill loads.

**For project hooks**, run `/do setup` from the target repository. The
marketplace commands above register the plugin but leave Citadel's project
hooks unconfigured on a fresh checkout. Setup writes resolved commands to
`.claude/settings.json`. Open a fresh Claude Code session and inspect
`/hooks` before relying on them. If that file is already tracked, review
the diff and keep machine-specific paths out of commits.

### Prefer to have your agent install it?

Open the target repository in Claude Code or Codex and paste this:

<!-- This prompt is copied verbatim from README.md. Keep the two copies identical. -->

```text
Citadel is an open-source operating layer for Claude Code and OpenAI Codex. It
adds one /do entry point, repository-local state that survives sessions,
guarded multi-step workflows, and reviewable evidence with explicit Needs You
and Resume boundaries.

Install Citadel v1.4.5 from https://github.com/SethGammon/Citadel using this
runtime's native plugin marketplace, then enable it for this repository. Use
project-local defaults and preserve removal evidence for every change. Do not clone main or change shared
configuration, sandbox settings, permissions, or user-wide settings without
asking me.

Only interrupt me for a platform-required trust or reload action, or for a real
configuration conflict. Verify the result, then tell me the single next action.
```

The prompt supplies the product definition, official source, exact version,
scope, safety boundary, and completion condition. The agent should use the
platform installer rather than recreate a package manager from prose.

## Manual Install

Use this route if you need to inspect the archive or keep a record of
project changes for rollback and removal. The archive contains a smaller
skill set than the tagged repository. Download and extract it in a new
directory **outside** the project, then switch to the project for adoption.
Replace `X.Y.Z` throughout with the chosen release number.

### Acquire and verify a stable release

From [GitHub Releases](https://github.com/SethGammon/Citadel/releases), choose
one explicit `vX.Y.Z` tag and download all three matching assets into the same
directory:

- `citadel-vX.Y.Z.tar.gz`
- `citadel-vX.Y.Z.tar.gz.manifest.json`
- `citadel-vX.Y.Z.tar.gz.sha256`

Before extraction, compute the archive SHA-256 and require it to match both the
sidecar and `artifact.sha256` in the external manifest. For example, on
PowerShell:

```powershell
$citadelArchive = (Resolve-Path '.\citadel-vX.Y.Z.tar.gz').Path
$citadelActual = (Get-FileHash $citadelArchive -Algorithm SHA256).Hash.ToLowerInvariant()
$citadelSidecar = ((Get-Content "${citadelArchive}.sha256").Trim() -split '\s+')[0].ToLowerInvariant()
$citadelManifest = (Get-Content "${citadelArchive}.manifest.json" -Raw | ConvertFrom-Json).artifact.sha256.ToLowerInvariant()
if ($citadelActual -ne $citadelSidecar -or $citadelActual -ne $citadelManifest) { throw 'Citadel release digest mismatch' }
```

After the digest check succeeds, extract and verify the archive in PowerShell.
Replace the target path with your repository's absolute path.

```powershell
tar -xzf "$citadelArchive"
if ($LASTEXITCODE -ne 0) { throw 'Citadel extraction failed' }
$env:CITADEL_ROOT = (Resolve-Path '.\citadel-X.Y.Z').Path
node "$env:CITADEL_ROOT\scripts\release-verify.js" "$citadelArchive" --ref vX.Y.Z --version X.Y.Z
if ($LASTEXITCODE -ne 0) { throw 'Citadel verification failed' }

Set-Location -LiteralPath 'C:\absolute\path\to\target-project' -ErrorAction Stop
node "$env:CITADEL_ROOT\scripts\adopt.js" plan "$env:CITADEL_ROOT" --target . --project-runtime codex --out ..\citadel-adoption.plan.json --json
if ($LASTEXITCODE -ne 0) { throw 'Citadel adoption plan failed' }
```

Review the proposed changes. To proceed, replace `TOKEN` with the value of
`confirmation.token` in the plan JSON. Keep the plan outside the target repository.

```powershell
node "$env:CITADEL_ROOT\scripts\adopt.js" apply ..\citadel-adoption.plan.json --confirm TOKEN --json
if ($LASTEXITCODE -ne 0) { throw 'Citadel adoption failed' }
node "$env:CITADEL_ROOT\scripts\adopt.js" doctor --target . --json
if ($LASTEXITCODE -ne 0) { throw 'Citadel adoption check failed' }
node "$env:CITADEL_ROOT\scripts\install.js" --runtime codex --install
```

Use `--project-runtime claude` plus the Claude installer flags shown below when
Claude Code is the intended runtime. After successful registration, skip to
[First Run](#first-run).

On Linux or macOS, verify the sidecar with `sha256sum -c` (or compare
`shasum -a 256` output on macOS), then independently compare the result with
the external manifest. A missing asset or mismatch is a blocked install.

Optionally verify GitHub's signed provenance before running release code:

```bash
gh attestation verify citadel-vX.Y.Z.tar.gz -R SethGammon/Citadel
gh attestation verify citadel-vX.Y.Z.tar.gz.manifest.json -R SethGammon/Citadel
gh attestation verify citadel-vX.Y.Z.tar.gz.sha256 -R SethGammon/Citadel
```

On Linux or macOS, extract the archive only after those checks. It contains one
`citadel-X.Y.Z/` root. Point `CITADEL_ROOT` at that directory, then run its
structural verifier:

```bash
tar -xzf citadel-vX.Y.Z.tar.gz
CITADEL_ROOT=/absolute/path/to/citadel-X.Y.Z
node "$CITADEL_ROOT/scripts/release-verify.js" citadel-vX.Y.Z.tar.gz \
  --ref vX.Y.Z --version X.Y.Z
```

The verifier requires the archive, external manifest, sidecar, embedded
manifest, file list, and hashes to agree.

### Development source (not a stable install)

Contributors may use
`git clone --branch main https://github.com/SethGammon/Citadel.git` for source
testing. Floating `main` has no immutable release boundary and must not be used
or described as a stable install. `npm install citadel`, `npx citadel`, and npm
registry tarballs are unsupported acquisition paths.

### Create the governed project adoption

From the target repository, create a saved no-write plan:

```bash
node "$CITADEL_ROOT/scripts/adopt.js" plan "$CITADEL_ROOT" \
  --target . \
  --project-runtime codex \
  --out ../citadel-adoption.plan.json \
  --json
```

Use a fresh filename outside the target repository. Existing plans are
never overwritten. Creating a plan inside the target
changes the target after its preflight snapshot and invalidates apply with
`TARGET_DRIFT`.

Use `--project-runtime claude` for Claude Code or
`--project-runtime both` when both projections are intentional. Review the
owned/shared footprint and every external registration whose removal evidence
is `unknown`. Replace `TOKEN` with the saved plan's `confirmation.token` before
applying it.

```bash
node "$CITADEL_ROOT/scripts/adopt.js" apply ../citadel-adoption.plan.json \
  --confirm TOKEN \
  --json

node "$CITADEL_ROOT/scripts/adopt.js" doctor --target . --json
```

Planning writes only when `--out` is explicitly requested. Apply rechecks the
target, source, pre-images, and plan digest; a changed input is rejected.

The runtime-specific scripts below are the one-major bootstrap compatibility
adapters for marketplace/plugin registration. They are still useful where the
runtime has no project-scoped registration API, but their external effects
remain `unknown` until observed. Receipt-owned project files, update, rollback,
restore, and leave use `scripts/adopt.js`.

`scripts/install.js` is a dispatcher: `--runtime claude` runs
`scripts/claude-install.js` and `--runtime codex` runs
`scripts/codex-install.js`; `--runtime opencode` runs
`scripts/opencode-install.js`. The commands below use the dispatcher; the
runtime-specific scripts accept the same flags if you prefer to call them
directly.

Installer output follows a shared versus machine-local contract. `AGENTS.md`,
`CLAUDE.md`, `.citadel/project.md`, `.mcp.json`, and project policy files are
shared and use relative paths. Runtime settings, delegates, projections, and
checkout pointers are machine-local and are protected in `.git/info/exclude`.
Use `--dry-run --json` to review `outputs`, `inventory`, `diagnostics`, and
`machineLocalExcludes`; a `DUPLICATE_CITADEL_REGISTRATION` diagnostic names the
roots that need reconciliation.

### Claude Code compatibility installer

From your target project root:

```bash
node "$CITADEL_ROOT/scripts/install.js" --runtime claude --install --scope local
claude
```

The compatibility installer's `--install` flag validates the marketplace,
registers the extracted release, installs the plugin **and runs the project
hook installer**. It writes resolved commands to `.claude/settings.json`.
Use `--install-hooks` alone to refresh just the hooks. The `--scope local`
flag controls registration. It does not prevent project settings changes.

For plugin registration alone, run these commands inside Claude Code.

```text
/plugin marketplace add /absolute/path/to/citadel-X.Y.Z
/plugin install citadel@citadel-local --scope local
```

For a one-session trial without registering the marketplace, use the same
verified directory.

```bash
claude --plugin-dir "$CITADEL_ROOT"
```

Neither of these alternatives runs the project hook installer. See the
[Claude Code setup steps](#claude-code) if you want hooks.

To preview what the installer would write without changing anything:

```bash
node "$CITADEL_ROOT/scripts/install.js" --runtime claude --install --scope local --dry-run --json
```

The installer output names every Claude-specific external enable step and its
observed or unknown status.

### OpenAI Codex compatibility installer

From your target project root:

```bash
node "$CITADEL_ROOT/scripts/install.js" --runtime codex --install
codex
```

This command validates the package, registers the extracted release as a local
marketplace, and runs `codex plugin add citadel@citadel-local`. It does not
generate fallback project files or change Codex sandbox settings. Start a new
task and review Citadel through `/hooks`.

To preview what the installer would write without changing anything:

```bash
node "$CITADEL_ROOT/scripts/install.js" --runtime codex --install --dry-run --json
```

For a project where plugin installation is unavailable, use `--fallback` explicitly; it cannot be combined with plugin installation. `scripts/install-hooks-codex.js` is a legacy fallback-only hook path and must not be run alongside plugin-bundled hooks. Migration preserves unowned or modified project files for review.

The installer output names every Codex-specific external enable step and its
observed or unknown status.

## First Run

Start a fresh task in your project. Replace `README.md` with a file that
exists in the project if needed.

| Runtime | Request |
|---|---|
| Codex | `$citadel.do review README.md` |
| Claude Code | `/do review README.md` |

The review checks skill availability. The `init-project` hook initializes
session state when it runs. Check `/hooks` for the expected Citadel commands
and resolve any trust prompts first. Use `/do setup` to configure a profile,
choose bundles or install Claude project hooks.

### Setup modes

`/do setup` (without flags) opens with a mode selection:

- **Recommended**: detects the stack, previews Standard with Core +
  Persistence, applies only after the setup approval, reconciles the effective
  receipt, installs only bundle-owned hooks, and runs a bounded live demo.
- **Full Tour**: everything in Recommended, then offers separate plan/apply
  decisions for Parallel and Operations. Delivery remains off unless explicitly
  selected and supported.
- **Express**: skips mode selection and the demo. It applies the Standard
  Core + Persistence baseline, reconciles the effective receipt and installs
  the corresponding hooks. An existing archive can still trigger a restore
  question.

Run `/do setup --express` to skip mode selection entirely.

### What setup does

In all modes, setup:

1. **Detects your stack and runtime capabilities** without writing project
   state.
2. **Builds the exact schema-v2 config plan** for Standard plus Core and
   Persistence. Recommended shows the plan; Express treats its explicit mode
   selection as approval of that bounded baseline.
3. **Applies and reconciles authority** into `.claude/harness.json` and
   `.citadel/effective-config/<runtime-id>.json`. Stale, malformed, or future receipts block
   non-Core execution.
4. **Installs only hooks owned by effective bundles**. A disabled skill or
   direct route is blocked with its activation plan instead of executing.
5. **Scaffolds project guidance without overwriting user content**.
6. **Runs a bounded live demo** in Recommended and Full Tour modes.

> **Why does the runtime-specific install still matter?**
> Claude Code and Codex use different native marketplace, activation, reload,
> and hook-trust flows. The native plugin remains the authority. Compatibility
> project projections are advanced migration tools, not the default install.

### Route your first task

Pick one request and replace sample paths with files in your repository.

```text
/do review src/main.ts
/do generate tests for utils
/do preview build a caching layer
```

Tier 0 is intentionally exact: `/do status` is deterministic only when the
whole request matches. `/do build`, `/do test`, and `/do typecheck` additionally
require the matching non-empty target `package.json` script. Larger requests
use generated built-in candidates as evidence for runtime semantic
classification. Preview does not inspect active state, discover custom project
skills, or run that classifier, so every natural-language preview is
non-executable. If you already know the route, override selection explicitly
without bypassing its activation or safety boundaries:

```text
/do --route /test-gen -- generate tests for utils
```

### Scale up when ready

```text
/marshal audit the codebase         # Multi-step, single session
/archon build the payment system    # Multi-session campaign
/fleet --quick overhaul all three services  # Parallel agents, shared discovery
/improve citadel --n=5              # Autonomous quality loops
```

Or let `/do` escalate automatically; it routes to orchestrators when the task requires it. Capture patterns you keep repeating with `/create-skill`.

## Verify

Check the plugin list in your runtime, review `/hooks` and try the request
in [First Run](#first-run). If you used governed adoption, run
`node "$CITADEL_ROOT/scripts/adopt.js" doctor --target . --json` from the
target project to check the adoption record.

### Contributor checks

Run these only from a full Citadel source checkout.

```bash
npm test
```

Success is a zero exit code; the suite covers hooks, skill structure, and installer checks.

To exercise the governed lifecycle exactly as a local user or adapter developer
would, including real scratch Git repositories, plan/apply/leave/restore, an
installed contracts tarball, NDJSON restart/replay, and proof suppression, run:

```bash
npm run test:governed-lifecycle
```

The resulting local proof is
`.planning/verification/governed-lifecycle.json`. It deliberately does not
stand in for an independently owned integration or a human cohort.

To verify the complete deterministic first-use seam for both runtime preparations:

```bash
node scripts/golden-path.js --runtime claude --fixture scripts/fixtures/golden-path/minimal-node.json
node scripts/golden-path.js --runtime codex --fixture scripts/fixtures/golden-path/minimal-node.json
```

These are isolated fixture runs, not proof of plugin registration or real-user
timing.

After setup and a successful session start, look for these files in the target
project. The directories alone cannot prove a hook ran in this session.

```
your-project/
  .planning/              # Campaign state, fleet sessions, intake, telemetry
    _templates/           # Campaign and fleet templates (copied from plugin)
    campaigns/            # Active + completed campaigns
    fleet/                # Fleet session state + discovery briefs
    coordination/         # Multi-instance scope claims
    intake/               # Work items pending processing
    telemetry/            # Agent run + hook timing logs (JSONL, stays local)
  .citadel/
    scripts/              # Utility scripts synced from plugin each session
    plugin-root.txt       # Pointer to plugin install location
  .claude/
    harness.json          # Project config (generated by /do setup)
    agent-context/        # Rules injected into sub-agents
```

Citadel writes telemetry to `.planning/telemetry/` locally. Review
[Privacy](PRIVACY.md) before sharing logs or committing project state.

## Update, rollback, restore, and leave

### Remove a marketplace plugin

If you also ran setup, review project changes **before** uninstalling.
Preview `/unharness` while the skill is still available. For a governed
adoption, use the leave plan below. Preserve work you want to keep and
check for remaining Citadel hook commands in `.claude/settings.json`.
Removing a plugin does not reverse separate project changes.

Use the command for the runtime you installed.

- [Codex](https://developers.openai.com/codex/cli/reference/) removes the
  plugin from local configuration and cache. Check whether other projects
  rely on it first.
- [Claude Code](https://code.claude.com/docs/en/plugins-reference) uses the
  original installation scope. Run the local command from the same repository.
  The `--keep-data` flag preserves the plugin's data directory.

```bash
# Codex
codex plugin remove citadel@citadel-local
codex plugin list
```

```bash
# Claude Code
claude plugin uninstall citadel@citadel-local --scope local --keep-data
claude plugin list
```

Open a fresh session and inspect `/hooks`. If Citadel still appears, check
for a second installation or project-local hooks before editing shared
settings. These commands leave marketplace registrations in place.

### Manage a governed adoption

Choose one operation below. Run its `plan` command first, review the changes,
then substitute that plan's confirmation token for `TOKEN` in its `apply`
command. For an update, set `CITADEL_NEXT_ROOT` to the verified next release
directory and supply the matching migration file.

```bash
node "$CITADEL_ROOT/scripts/adopt.js" update plan "$CITADEL_NEXT_ROOT" \
  --migration migration.json --target . --out ../citadel-update.plan.json --json
node "$CITADEL_ROOT/scripts/adopt.js" update apply ../citadel-update.plan.json \
  --confirm TOKEN --json
```

```bash
node "$CITADEL_ROOT/scripts/adopt.js" rollback plan \
  --target . --out ../citadel-rollback.plan.json --json
node "$CITADEL_ROOT/scripts/adopt.js" rollback apply ../citadel-rollback.plan.json \
  --confirm TOKEN --json
```

```bash
node "$CITADEL_ROOT/scripts/adopt.js" leave plan \
  --target . --out ../citadel-leave.plan.json --json
node "$CITADEL_ROOT/scripts/adopt.js" leave apply ../citadel-leave.plan.json \
  --confirm TOKEN --json
```

To restore, replace `../archive.json` with the archive path reported by leave.

```bash
node "$CITADEL_ROOT/scripts/adopt.js" restore plan ../archive.json \
  --target . --out ../citadel-restore.plan.json --json
node "$CITADEL_ROOT/scripts/adopt.js" restore apply ../citadel-restore.plan.json \
  --confirm TOKEN --json
```

Every saved lifecycle plan stays outside the target repository. This prevents
the plan file itself from changing the target after preflight and causing
`TARGET_DRIFT` during apply.

Update switches immutable generations only after verification. Rollback uses
the retained predecessor receipt and declared state migration compatibility.
Leave creates a versioned portable archive, restores exact shared-file
pre-images, deletes only unchanged owned material, and retains modified or
ambiguous entries. `citadel uninstall` is a compatibility alias for the same
leave plan/apply path. A legacy install without a receipt must first use
`adopt import plan`; the emergency `unharness --legacy-apply` path is explicitly
inexact and cannot support an exact-removal claim.

## Troubleshooting

**Hook not firing / "command not found" errors**

- In **Codex**, start a new task and check plugin trust in `/hooks`. Keep
  legacy fallback hooks separate from plugin-bundled hooks.
- In **Claude Code**, run `/do setup` in the target repository after a native
  marketplace install. If you use the verified extracted release, refresh
  only its project hooks from the target repository with the command below.
  Then start a fresh session and check `/hooks`.

```bash
node "$CITADEL_ROOT/scripts/install.js" --runtime claude --install-hooks
```

**Moved the extracted Citadel directory:**
Resolved hook paths point at the old location. Refresh the runtime-specific
install step, then re-run `/do setup`.

**"[protect-files] Blocked" message:**
Check the reported file and pattern against your project's policy. For
Citadel settings, use the [configuration commands](docs/CLI.md#agent-model-configuration)
when available. Keep protections in place while you investigate.

**"[Circuit Breaker] tool has failed N times" message:**
A tool failed repeatedly. This is Citadel suggesting you try a different approach, not an error in Citadel itself. The message names the specific tool and shows the last error. Read the suggestions and switch strategy.

**Campaign file in broken state:**
Preserve the file in `.planning/campaigns/` before attempting a repair.
Compare its YAML frontmatter and status with the last known good copy.
Recover any uncommitted work before resuming.

**"/do setup" fails or produces empty harness.json:**
Ensure you are running from your project root (not the Citadel plugin directory). Setup needs to detect your project's language and framework from files like `package.json`, `tsconfig.json`, or `Cargo.toml`.

**Daemon won't start / "No active campaign" error:**
The daemon attaches to an active campaign. Check `.planning/campaigns/` for a file with `Status: active`. If none exists, start work first with `/improve`, `/archon`, or `/fleet --quick`, then attach the daemon.

**Daemon is paused (level-up-pending):**
An improve loop hit distribution saturation and needs human approval for the next quality level. Review the proposals at `.planning/rubrics/{target}-proposals.md`, edit the rubric with approved changes, and set the campaign status back to `active`. The daemon's watchdog will detect the change and resume automatically.

## Next Steps

- Add your project's conventions to `CLAUDE.md`; the more specific, the better.
- Add your project's conventions to `AGENTS.md` if you use Codex.
- Run `/do --list` to check available skills. This distribution includes <!-- GENERATED: skill-count -->48<!-- /GENERATED --> skills. Activation depends on your configuration.
- Drop a task in `.planning/intake/` and run `/autopilot` for hands-off execution.
- Read [Routing Preview](docs/ROUTING_PREVIEW.md) before treating static candidate evidence as a selected route.
- Read [Architecture](docs/ARCHITECTURE.md) for the Request → Run → Evidence → Needs You / Resume boundary.
- Use the [CLI reference](docs/CLI.md) and [Releases](docs/RELEASES.md) for supported commands and artifact verification.

Citadel pairs well with [Superpowers](https://github.com/obra/superpowers), which teaches methodology: brainstorm before coding, write tests first, review before shipping. Citadel supplies the infrastructure to execute that methodology at scale with campaign persistence, fleet coordination, lifecycle hooks, and telemetry. They are complementary.
