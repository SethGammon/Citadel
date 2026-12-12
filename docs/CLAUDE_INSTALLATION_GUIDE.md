# Claude Code Installation Guide

## Install in one repository

Start in the repository where you want to use Citadel. Follow the
[pinned Claude Code marketplace commands](../INSTALL.md#claude-code).
If Claude Code is open, run `/reload-plugins`, then try `/do review README.md`.

**Project hooks require a separate step on a fresh marketplace install.**
Run `/do setup` to configure the project, then start a fresh Claude Code
session and check `/hooks`. A working skill proves Claude loaded the plugin.
It cannot tell you whether a hook ran.

The `--scope local` flag limits plugin registration to you in this repository.
Citadel's project hooks use absolute paths in `.claude/settings.json`.
Review changes if your project already tracks that file. Git excludes do
not hide edits to tracked files.

Sources: Claude Code's current plugin docs support marketplace discovery, local paths, GitHub sources, install scopes, and non-interactive `claude plugin marketplace` / `claude plugin install` commands. See [Discover and install plugins](https://code.claude.com/docs/en/discover-plugins), [Create and distribute marketplaces](https://code.claude.com/docs/en/plugin-marketplaces), and [Plugins reference](https://code.claude.com/docs/en/plugins-reference).

## Manual install from a verified release

For a manual installation, download all three assets from the same
[GitHub Release](https://github.com/SethGammon/Citadel/releases/latest).

- `citadel-vX.Y.Z.tar.gz`
- `citadel-vX.Y.Z.tar.gz.manifest.json`
- `citadel-vX.Y.Z.tar.gz.sha256`

Follow the [release verification instructions](../INSTALL.md#acquire-and-verify-a-stable-release)
through the structural verification step. Keep the extracted directory in
place so the hooks can find it. The shell examples below use `CITADEL_ROOT`
for its absolute path. For receipt-backed rollback and removal, complete
[governed adoption](../INSTALL.md#create-the-governed-project-adoption) with
`--project-runtime claude` before registration.

Do not substitute an npm package or `npx` command. This project publishes
stable builds only through GitHub Releases.

### Register the plugin and install hooks together

From your target project, preview the plan before applying it.

```bash
cd /path/to/your-project
node "$CITADEL_ROOT/scripts/claude-install.js" --install --scope local --dry-run --json
node "$CITADEL_ROOT/scripts/claude-install.js" --install --scope local
claude
```

In the new Claude Code session, check the hook list and try a real request.

```text
/hooks
/do --list
/do review path/to/file
```

This installer already includes hooks. Run `/do setup` if you also want to
configure a profile or change the selected bundles.

### What the installer does

`scripts/claude-install.js --install --scope local` wraps the manual Claude Code setup:

- validates `.claude-plugin/marketplace.json` and `.claude-plugin/plugin.json`
- runs `claude plugin marketplace add <Citadel> --scope local`
- runs `claude plugin install citadel@citadel-local --scope local`
- runs `scripts/install-hooks.js <project>` so `.claude/settings.json` gets resolved absolute hook paths
- prints the next Claude Code commands to run

Use `--install-hooks` alone to refresh project hooks for a plugin that is
already installed. Use `--add-marketplace` or `--install-plugin` for individual
registration steps.

```bash
node "$CITADEL_ROOT/scripts/claude-install.js" --install-hooks
```

### Register an extracted plugin manually

To register the extracted plugin without installing hooks, run these
commands inside Claude Code.

```text
/plugin marketplace add /path/to/Citadel
/plugin install citadel@citadel-local --scope local
```

Alternatively, from the shell in your target repository, run the following.

```bash
claude plugin marketplace add /path/to/Citadel --scope local
claude plugin install citadel@citadel-local --scope local
```

For a one-session trial without registering a marketplace, use `--plugin-dir`.

```bash
cd /path/to/your-project
claude --plugin-dir /path/to/Citadel
```

## Development-Only Source Install

Omitting the release tag follows the development branch. Use this only
when intentionally testing source changes.

```bash
claude plugin marketplace add SethGammon/Citadel --scope local
claude plugin install citadel@citadel-local --scope local
```

Likewise, a direct clone follows development source and is not the stable
installation path:

```bash
git clone https://github.com/SethGammon/Citadel.git ~/Citadel
```

Cloning alone leaves the plugin unregistered. Use the manual commands
above with your checkout path, then run `/do setup` in the target project
if you want project hooks.

## Verify

After project setup and a fresh session, inspect the hook list and look
for these project files. Depending on the project guidance configuration,
Claude Code may use `AGENTS.md` alone or also load `CLAUDE.md`.

```text
AGENTS.md
.claude/settings.json
.claude/harness.json
.planning/
.citadel/
```

To check the marketplace package from a local directory, run the validator.

```bash
claude plugin validate /path/to/Citadel
```

## Troubleshooting

### Hooks are not firing

Check `/hooks` in a fresh session. For a marketplace install, run `/do setup`
in the target project. For an extracted release, confirm the directory still
exists and refresh the hook paths from the target project.

```bash
node /path/to/Citadel/scripts/claude-install.js --install-hooks
```

### Claude says the plugin is not found

Refresh the marketplace and install again:

```bash
claude plugin marketplace update citadel-local
claude plugin install citadel@citadel-local --scope local
```

If the local clone moved, run:

```bash
claude plugin marketplace remove citadel-local
claude plugin marketplace add /new/path/to/Citadel --scope local
```

### Setup runs in the wrong project

Start Claude Code from the actual target project root. Setup detects stack files such as `package.json`, `tsconfig.json`, `Cargo.toml`, and similar project markers.

### You want a team-shared install

Use `--scope project` only if you intend to share registration with the team.
Each teammate needs to resolve hook paths in their own checkout. Prefer
`--scope local` if you want to keep registration private to your machine.

```bash
node /path/to/Citadel/scripts/claude-install.js --install --scope project
```

Review the settings diff before committing. Keep machine-specific paths local.

## Remove Citadel

Follow [Remove a marketplace plugin](../INSTALL.md#remove-a-marketplace-plugin)
to keep plugin data and check for remaining project hooks. Match the scope
you chose during installation.
