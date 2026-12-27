# Privacy

Citadel stores project state and telemetry locally by default. It does not
require a Citadel account or send usage reports to the maintainer.

## What stays on disk

- Source checkout tools keep optional profile bindings and isolated provider
  directories under `~/.citadel-accounts/`. Native provider files can contain
  credentials. Keep this directory private. Local work checkpoints, aliases by
  reference, sampled public metadata, artifact digests and experiment outcomes
  live under `~/.citadel-progress/`. They outlive a deleted checkout.
- The local dashboard can show project aliases, checkpoint labels and cached
  status. Asking to check every profile also makes the other aliases visible
  in this checkout for 15 minutes. Use neutral names and avoid sharing screenshots.

- Check `.planning/`, `.citadel/`, `.claude/` and `.codex/` before sharing a
  checkout. Plans, handoffs and diagnostics can contain private project details.
- Cost, hook timing and audit records live under `.planning/telemetry/`.
- If you enable cross-clone memory, Citadel also copies eligible project
  documents to a local SQLite database outside the checkout. Removing the
  checkout leaves that database in place.

## When data can leave your machine

- The optional source development scan requests fixed public GitHub metadata
  without credentials. GitHub receives the normal network request and IP address.
  Profile checks use the native provider clients. They may contact their services.
  A launched session can read the selected checkout under the provider's policies.

- Your coding agent handles model requests under your account and the
  provider's policies. Project files and tool results can enter its context.
- GitHub workflows use your GitHub credentials. For example, a configured
  issue monitor can fetch open issues at session start. The source checkout's
  PR inspector queries GitHub for the repository and PR number you supply.
  Its offline demo uses synthetic data.
- The optional OTLP exporter sends telemetry to the endpoint you configure.
  Review its destination and payload before enabling it.
- The interactive demo is a static website. Visiting it contacts the site host.

## Real User Proof v2

The v2 trial store is local under `.planning/product-proof/v2/` and is ignored
by Git by default. Exact schemas reject prompts, paths, repository names,
commands/output, source, diffs, usernames, email, credentials, tokens, and
secrets. Detailed signed receipts remain local.

`share-preview` creates an aggregate-only file, suppresses cells smaller than
five, and makes no network request. Sharing remains a separate manual choice.
`purge` removes only the v2 trial store inside the selected project; it does not
remove application files or other `.planning` state.

For general questions, use [GitHub Discussions](https://github.com/SethGammon/Citadel/discussions).
Keep private logs out of public posts. Follow the [security reporting instructions](SECURITY.md#reporting-a-vulnerability)
if you suspect a vulnerability.
