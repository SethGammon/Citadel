# Codex Installation Guide

## Install the pinned plugin

Start with a Git repository, Node.js 22 or newer and a configured Codex CLI.
Run the [pinned Codex marketplace commands](../INSTALL.md#openai-codex).
The first command adds the marketplace. The second installs Citadel from
that marketplace. Omitting the release tag follows development changes.

From a terminal, check the installed version and marketplace source.

```bash
codex plugin list --json
codex plugin marketplace list --json
```

Look for `citadel@citadel-local` in the installed list. If you already have a
marketplace of the same name, check its source and version before proceeding.
See the [Codex CLI reference](https://developers.openai.com/codex/cli/reference/)
for the distinction between plugins and marketplaces.

Start a **new Codex task** in your project. Review the Citadel commands in
`/hooks` and decide whether to trust them. Then try a small request in Codex.

```text
$citadel.do review README.md
```

Choose Citadel's `do` skill from the skill picker if your client presents
skills by name. Elsewhere in this guide and the README, `/do` refers to that
entry point. A successful review shows that the skill loaded. Check the
hook list separately.

Use `$citadel.do setup` when you want to configure the project profile or
choose bundles. Standard plugin installation uses bundled skills and hooks.
It does not require copies under `.agents/skills/` or `.codex/hooks.json`.

## Manual install from a verified release

For a smaller distribution with a project change record, follow the
[archive verification and project adoption steps](../INSTALL.md#manual-install).
Keep the extracted release outside your repository. The examples below use
a POSIX shell from your project with `CITADEL_ROOT` pointing to that directory.
The manual guide includes PowerShell commands.

If you already completed the registration step, skip to the checks above.
Otherwise preview the installer, review its planned steps, then run it.

```bash
node "$CITADEL_ROOT/scripts/install.js" --runtime codex --install --dry-run --json
node "$CITADEL_ROOT/scripts/install.js" --runtime codex --install
```

The installer refreshes plugin files in the extracted directory, validates
the local marketplace, registers it and installs the plugin. Keep the
original archive, manifest and checksum for later verification.
`--add-marketplace` alone stops before plugin installation. Running the
script without either flag only prepares the local package.

## Project artifact fallback

Use this path only if your project cannot use the plugin. For governed
adoption, choose `--project-runtime codex --codex-mode fallback` when
planning. For direct generation without an adoption receipt, preview it
with the following command and remove `--dry-run` to proceed.

```bash
node "$CITADEL_ROOT/scripts/install.js" --runtime codex --fallback --dry-run --json
```

Review the proposed changes to `AGENTS.md`, `.codex/config.toml`, agent
files under `.codex/agents/`, skills under `.agents/skills/` and plugin
metadata. Citadel records skill ownership in
`.citadel/codex-skill-ownership.json`. It preserves modified and unowned
skill trees for review.

The fallback installer runs structural checks and records them in
`.planning/verification/codex-readiness.json`. On Windows it also checks
the shell and sandbox configuration. Start a fresh task and select the
project's `do` skill to verify discovery. For optional agent model settings,
see [Agent model configuration](CLI.md#agent-model-configuration).

## Switching or removing installations

Keep project-local Citadel hooks separate from plugin-bundled hooks.
The compatibility installer checks for duplicate Citadel hooks and
same-named skills. When switching back to plugin mode, a governed update
can remove unchanged, receipt-owned copies. For direct fallback installs,
review the skill ownership record and project changes first. Preserve
unrelated hooks, other skills and local edits.

See [Removal and rollback](../INSTALL.md#update-rollback-restore-and-leave)
for native plugin removal and receipt-backed project changes. For contributor
checks, see [Codex native integrations](CODEX_NATIVE_INTEGRATIONS.md).
