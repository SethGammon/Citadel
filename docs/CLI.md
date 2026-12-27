# Citadel release CLI

For normal Claude Code or Codex installation, use the native marketplace pinned
to an explicit released version, as shown in the [README](../README.md#install).
This guide covers the smaller package CLI in the verified archive attached to a
[GitHub Release](https://github.com/SethGammon/Citadel/releases), an alternative
for manual or offline installation.

The root npm package is private because the unscoped `citadel` namespace is not
owned by this project. Do not use `npm install citadel`, `npx citadel`, or a
registry tarball as a Citadel installation source.

The stable archive includes five lifecycle commands and three project commands.

```text
install
doctor
update
rollback
uninstall
accounts
work
progress
```

Set `CITADEL_ROOT` to the absolute path of the verified, extracted release.
Run `node "$CITADEL_ROOT/bin/citadel.js" --help` to see the commands for
that archive. Running the same command from a full source checkout lists
additional developer commands.

Use [project accounts](ACCOUNTS.md) to choose the identity for a checkout
and review a handoff. Use [development review](PROGRESS.md) to compare
verified outcomes. Both demos run offline without starting a coding agent.

```sh
node "$CITADEL_ROOT/bin/citadel.js" work demo
node "$CITADEL_ROOT/bin/citadel.js" progress demo
```

The examples below use a POSIX shell from the target project. Run each
`plan` command separately. Review the changes, then replace `TOKEN` in the
corresponding apply command with the value of `confirmation.token` from the
saved JSON plan. Use a new filename for each plan.

## Governed adoption

Initial adoption uses the release's plan-first lifecycle script. Run it from
the target project and save the plan outside that target so creating the plan
cannot invalidate its own preflight and trigger `TARGET_DRIFT`:

```sh
node "$CITADEL_ROOT/scripts/adopt.js" plan "$CITADEL_ROOT" --target . \
  --project-runtime codex --out ../citadel-adoption.plan.json --json
node "$CITADEL_ROOT/scripts/adopt.js" apply ../citadel-adoption.plan.json \
  --confirm TOKEN --json
node "$CITADEL_ROOT/scripts/adopt.js" doctor --target . --json
```

Use `--project-runtime claude` for Claude Code or `both` only when both
projections are intentional. The extracted source, target, plan digest, and
confirmation token are rechecked at apply.

## Install and doctor

Use `install` to register an extracted release with your runtime. Choose the
matching preview and remove `--dry-run` only when you want to install.
The Claude Code example also installs project hooks in `.claude/settings.json`.

```sh
node "$CITADEL_ROOT/bin/citadel.js" install --runtime codex --dry-run --json
node "$CITADEL_ROOT/bin/citadel.js" install --runtime claude --dry-run --json
```

Both `install` and `doctor` check `--runtime`, then `CITADEL_RUNTIME`, then
project directories, then available commands. An ambiguous result at either
detection step requires an explicit choice. For opencode, use the dedicated
`node "$CITADEL_ROOT/scripts/opencode-install.js" --dry-run` preview.

```sh
node "$CITADEL_ROOT/bin/citadel.js" doctor --runtime codex --json
```

Use `--runtime claude` for Claude Code. This checks Node.js, required package
files and the selected runtime command. Use `scripts/adopt.js doctor` for
project ownership checks and [First Run](../INSTALL.md#first-run) for
plugin and hook checks.

## Agent model configuration

This optional step writes project-local Codex agent files. Skip it for a
standard marketplace install. If you already manage projected agents,
replace `MODEL_ID` with a model your account can use. Preview the config
change first.

```sh
node "$CITADEL_ROOT/scripts/citadel-config.js" configure-codex-agents \
  --agent-model arbiter=MODEL_ID \
  --agent-effort arbiter=high
```

After review, apply the change and regenerate the affected file.
Preserve any manual edits in `.codex/agents/arbiter.toml` beforehand.

```sh
node "$CITADEL_ROOT/scripts/citadel-config.js" configure-codex-agents \
  --agent-model arbiter=MODEL_ID \
  --agent-effort arbiter=high --apply
node "$CITADEL_ROOT/scripts/generate-agent-projections.js" --project-root . --agent arbiter
```

Use `--model-alias FAMILY=MODEL` for a model family, `--default-model MODEL`
for roles without a family, and `--default-effort LEVEL` for the project
default. Citadel accepts `low`, `medium`, `high`, `xhigh`, `max` and
`ultra` in its Codex configuration. Check that your selected model supports
the level you choose.

## Update and rollback

Download and verify the next release trio before using its extracted directory
as `CITADEL_NEXT_ROOT`. Plans remain outside the target repository.

```sh
node "$CITADEL_ROOT/bin/citadel.js" update plan "$CITADEL_NEXT_ROOT" \
  --migration migration.json --target . \
  --out ../citadel-update.plan.json --json
node "$CITADEL_ROOT/bin/citadel.js" update apply ../citadel-update.plan.json \
  --confirm TOKEN --json

node "$CITADEL_ROOT/bin/citadel.js" rollback plan --target . \
  --out ../citadel-rollback.plan.json --json
node "$CITADEL_ROOT/bin/citadel.js" rollback apply ../citadel-rollback.plan.json \
  --confirm TOKEN --json
```

`update` and `rollback` accept only `plan|apply`. They recheck receipt ownership,
source and target identity, pre-images, migration compatibility, and the plan
digest before mutation.

## Uninstall

For a marketplace installation, first see
[Remove a marketplace plugin](../INSTALL.md#remove-a-marketplace-plugin).
The commands below manage project files covered by an adoption receipt.

The no-write package command inventories the current removal boundary:

```sh
node "$CITADEL_ROOT/bin/citadel.js" uninstall /path/to/project --dry-run --json
```

Create the saved receipt-owned leave plan outside the target, then apply it
through the supported package command:

```sh
node "$CITADEL_ROOT/scripts/adopt.js" leave plan --target . \
  --out ../citadel-leave.plan.json --json
node "$CITADEL_ROOT/bin/citadel.js" uninstall --apply \
  --plan ../citadel-leave.plan.json --confirm TOKEN --json
```

Unknown ownership never becomes successful removal. Modified or ambiguous
entries remain visible conflicts. Legacy installs must first use the lifecycle
script's `import plan` path and cannot claim exact removal until a receipt-owned
inventory exists.

For Windows quoting, release verification, and runtime enable steps, use
[Installation](../INSTALL.md). For archive and provenance rules, use
[Releases](RELEASES.md).
