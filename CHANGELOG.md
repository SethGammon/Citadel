# Changelog

## 1.5.0 - 2026-12-27

### Project accounts and development review

- Select isolated Codex and Claude profiles per checkout. Pin the GitHub actor independently and verify the selected identity before launching a session.
- Save account-bound work checkpoints, review a handoff and reconcile pending external actions before resuming.
- Review first-attempt CI outcomes and pinned upstream changes on demand. Compare paired results with checked artifacts or signed receipts, then verify the gain on ten later jobs.
- Run the account, work and progress commands from the verified archive or tagged checkout. The full checkout also includes the Progress and Accounts panels in Mission Control.

### Fixed

- Give the owner a verification path when policy blocks an action and stop repeating approval requests.
- Reduce validation overhead for large routing decisions while preserving their evidence digests.
- Distinguish unknown overview data from an empty queue. Avoid redundant cleanup checks in Windows tests and wait for the child process in the timeout fixture.

### Acknowledgements

The isolated profile design draws on [T3 Code](https://github.com/pingdotgg/t3code).
The [reference guide](docs/DEVELOPMENT_SOURCES.md) credits the projects and links to the exact revisions reviewed.

## 1.4.6 - 2026-12-27

### Fixed

- Validate local Mission Control requests before serving dashboard content. If you run the web dashboard from a full checkout, update and restart it. The slim archive omits the web server.
- Find Claude Code transcripts in the configured project directory and count each response once across repeated content blocks and parent copies in subagent logs.
- Make GitHub MCP setup optional and point the project template to the official server.

### Thanks

Thanks to [@kolinabir](https://github.com/SethGammon/Citadel/pull/387) for the transcript and token accounting fix and [@CodeWizard0909](https://github.com/SethGammon/Citadel/issues/376) for flagging the archived GitHub MCP server.

## 1.4.5 - 2026-11-04

### Security

- Require machine-local approval for each exact project and command before running repository-configured typechecks or loop trigger and verifier commands. Hooks and agents cannot grant these approvals themselves.
- Contain session-end cleanup and archive destinations within the project, including paths with symlinked ancestors, and reject traversal outside the project.

### Fixed

- Resolve Citadel-namespaced skill ownership so the normal bundle activation gates apply to native plugin commands.
- Include the complete shared utility directory so installed hooks can load frontmatter parsing dependencies. Add package dependency-closure and hook-loading regression checks.
- Serialize cross-process coordination claims so simultaneous requests cannot acquire overlapping scopes.
- Guard recovery identity, checkpoint evidence, uncertain remote effects, and concurrent continuation after interruptions.
- Preserve authored project guidance and show the final dashboard decision from the complete decision log.
- Retain the selected intent route when application source or shell permission is missing, and report blocked activation honestly.

### Improved

- Honor proposal-only app requests and the host session's configured effort before starting downstream build work.
- Clarify source-only orchestration commands and local runner confirmations.
- Isolate live skill checks from account scheduling tools, supply valid safety preconditions, and verify authored-file preservation.
- Pin macOS verification to the standard Intel macOS 26 pool while retaining the required check names.
- Batch tagged release blob reads while preserving deterministic archive bytes.
- Add guarded delivery continuation and local-effect reconciliation to the source-only Operation Control CLI.

### Upgrade

- Repository-configured typechecks and loop commands now stay inactive until a person approves the exact command for that project. Review each displayed approval command and run it interactively; unattended approval is refused.
- Thanks to [@brandstaetter](https://github.com/brandstaetter) for the installed-hook dependency fix and the security audit fixes.

## 1.4.4 - 2026-10-16

### Fixed

- Normalize shared coordination scope claims so equivalent path casing and separators cannot admit overlapping owners.
- Keep repeated Stop advisories quiet while preserving fresh scans and blocking decisions, and resolve effective configuration once per Stop gate.
- Bind generated memory blocks to source provenance and freshness while preserving authored legacy content.
- Fix Windows fixture staging and avoid unnecessary handoff scans, first shipped from the changes in #354.

### Improved

- Correct installation, command, skill, and proof documentation to match the available package and runtime surfaces and their remaining verification gates.

### Maintenance

- Refresh pinned CI actions for Node setup, artifact upload and download, and plugin scanning.

## 1.4.3 - 2026-10-15

### Added

- Persist bounded loop execution and recovery evidence across interruptions, with serialized state updates and conservative handling of uncertain effects.
- Expose a read-only Fleet integration queue with revision-bound admission checks.
- Verify native Codex skill planning and lifecycle hooks with candidate-bound receipts and bounded teardown.

### Improved

- Preserve experiment isolation, frozen evaluator checks, and independent promotion decisions.
- Report benchmark execution and persistence honestly, without treating static validation as live execution.
- Limit fresh Codex installations to runtime script delegates so cold startup avoids scanning maintainer and test wrappers.
- Tolerate transient Windows file-sharing conflicts during atomic state replacement while preserving the previous destination on persistent denial.

### Fixed

- Resolve bundled Claude Code MCP entrypoints from the installed plugin root while preserving the consuming project as each server's working directory.
- Keep Claude-specific MCP path placeholders out of generated Codex configuration and verify both bundled servers from a separate project path.
- Emit configuration repair and activation commands with an executable script path and explicit project root so they work from any working directory, including before project delegates exist.

### Security

- State the direct-tool file-protection boundary precisely instead of implying that Citadel contains arbitrary shell effects.
- Report native-Windows Claude shell containment as unsupported and other host containment as runtime-unverified during hook installation.
- Reconcile `.env` template documentation with the different Read and Edit/Write behavior.

## 1.4.2 - 2026-09-14

### Security

- Remove the optional context-compression MCP shell-execution surface so commands remain subject to the host runtime's normal approval and sandbox controls.
- Harden repository-memory change-impact analysis against Git option injection by resolving and validating the requested base revision before diffing.
- Add regression coverage for command side effects, option-like revisions, malformed revisions, non-string input, and valid revision ranges.

Thanks to [@brandstaetter](https://github.com/brandstaetter) for responsibly reporting both issues.

## 1.4.1 - 2026-09-13

### Fixed

- Include the event contract required by the OpenCode hook runner in the release archive. The v1.4.0 source checkout included this file, but its downloadable archive omitted it.
- Verify both OpenCode plugin modules load from the extracted archive so missing packaged dependencies block future releases.

### Upgrade

- OpenCode archive users should upgrade from v1.4.0 to v1.4.1 and rerun the OpenCode installer and readiness check for their project.

## 1.4.0 - 2026-09-13

### Added

- Add OpenCode as a third runtime, including installation, agent and guidance projections, hook adaptation, pending notices, and readiness checks.

### Fixed

- Bind effective configuration receipts to explicit runtime identity and reject mismatched or ambiguous runtime evidence.
- Make Claude, Codex, and OpenCode installation portable and idempotent when multiple runtimes share a project.
- Preserve repository contents during ambiguous runtime initialization and avoid creating a runtime marker when identity is disputed.
- Preserve permission boundaries when projecting agent guidance.
- Align compatibility fixtures and configuration tests with runtime-bound receipts.

### Upgrade

- Use the verified GitHub release archive and the documented updater for standalone installations. Review its backup and rollback plan before applying.
- Existing projects using more than one runtime should run the appropriate installer and readiness check with an explicit runtime selection.
- Node.js 22 or newer is required; the release verification matrix covers Node 22 and 24 on Linux, macOS, and Windows.

## 1.3.7 - 2026-09-10

### Fixed

- Package fixes-only changelogs without requiring feature or verification headings.
- Finish the portable Claude executable cleanup reported by Hannes Brandstaetter-Mueller in #278, and remove a machine-specific MCP setup example.
- Restore the read-only health delegate omitted from the restricted utility list.
- Run upgrade-time coordination cleanup from the current plugin instead of a stale project delegate.
- Add regression coverage for release-version consistency, older project state, relocated plugin roots, and delegates in ES-module projects.

## 1.3.6 - 2026-09-10

### Added

- Preserve native permissions in local schedules, daemon sessions and default Claude forks.
- Require explicit local execution state, bound daemon sessions and estimated spend, and make new schedule records revocable.
- Make worktree creation report readiness without installing packages or copying secrets.
- Reject the unused Codex hook-trust bypass option, restrict generated delegates, and keep intake titles and filenames out of SessionStart context.
- Replace the machine-specific PowerShell daemon loop with the shared safe runner.
- Document removal and recreation of legacy schedules, which retain their stored commands after an update.
### Verification

- Security regression suites cover permission defaults, scheduled job revocation, bounded execution, secret isolation, delegate retirement and intake context.
- Thanks to Hannes Brandstätter-Müller (@brandstaetter) for the audit report in #278.

All notable Citadel changes are recorded here. Citadel follows semantic versioning.

## 1.3.5 - 2026-08-13

### Changed

- Codex agent projection now defaults to the current GPT-5.6 Sol, Terra, and
  Luna model families instead of deprecated GPT-5.4 variants.
- The strongest Claude arbiter role now uses the current `fable` alias at
  `max` effort; lightweight policy roles use the current Haiku 4.5 alias.
- Projects can configure Codex model-family mappings, per-agent models, and
  per-agent reasoning effort through a plan-first config command. Supported
  Codex effort levels now include `xhigh`, `max`, and `ultra`.

## 1.3.4 - 2026-08-13

### Fixed

- Fleet activation recovery now executes through the project-local
  `.citadel/scripts/citadel-config.js` delegate, so the displayed command works
  from an installed project rather than requiring a Citadel source checkout.

## 1.3.3 - 2026-08-13

### Fixed

- Codex `$skill` invocations now pass the same product-bundle activation gate
  as Claude Code `/skill` invocations.
- Fleet activation now presents one complete, runtime-bound recovery command.
  When Codex needs Citadel's managed worktree and approval adapter, that command
  explicitly records the required degraded-runtime opt-in instead of leaving
  Fleet unavailable after the bundle is enabled.
- The bug-report form no longer asks plugin users to clone Citadel and run the
  maintainer test suite, and its examples show both Codex and Claude Code skill
  syntax.

## 1.3.2 - 2026-08-12

### Fixed

- Deterministic release archives now canonicalize the informational GZIP
  source-OS marker, producing identical bytes on Windows, macOS, and Linux.

## 1.3.1 - 2026-08-12

### Fixed

- Tagged release packaging now reads tracked media with an explicit bounded Git
  output buffer instead of Node's 1 MiB child-process default.
- The Fleet isolation fixture now creates real detached Git worktrees rather
  than recursively copying a live `.git` directory.
- Release manifests report the supported Node 22/24 matrix.

### Release note

- `v1.3.0` was tagged but never published because its release matrix failed.
  `v1.3.1` is the first installable release in this series.

## 1.3.0 - 2026-08-12

### Distribution

- GitHub Releases are the sole supported release channel. Each release contains
  a deterministic archive, external manifest, and SHA-256 sidecar, with
  GitHub-native SLSA provenance covering all three files.
- Release contents now come from a committed allowlist that excludes benchmark
  corpora, research and grant material, site media, screenshots, test programs,
  and maintainer-only instrumentation.
- The root package is private and the unowned public npm publication workflow
  has been removed. `npm pack` remains a local packaging smoke test only.
- Tagged release manifests identify the peeled source commit for annotated tags
  and accept only an exact `v<package.version>` release ref.

### Added

- Operation Control v2 adds an installable `citadel operation` runtime for
  outcome-aware model, tool, and topology selection across a complete declared
  retry and fallback path.
- Codex and Claude CLI adapters, independent command verification, observed
  control reconciliation, three fail-honest economic lenses, digest-bound
  reports, OpenTelemetry-compatible GenAI attributes, and JSONL outcome learning.
- The public experience now uses four progressive levels: `/do`, durable
  continuation, coordinated work, and optional explicit Operation Control.
- Zero-to-Receipt showcase (`docs/SHOWCASE.md`): the canonical Operation Fork
  journey — objective, dual-runtime isolation, interruption and fresh-session
  recovery, honest comparison, human selection, landing, offline receipt
  verification, and redacted replay — with a reproducible demo repository.
- `docs/archive/` for superseded internal specifications.

### Changed

- Moved superseded internal specifications to `docs/archive/`.
- npm package excludes documentation images, archived specs, and raw benchmark
  fixture output (unpacked size 7.7 MB → ~5.8 MB).
- Internal planning state (experiment logs, compiled memory blocks, active
  strategy campaigns, PRDs) is now local-only and excluded from the repository.

### Added

- Operation Fork runs one objective through isolated Claude Code and Codex worktrees
  under one immutable objective, scope, policy, budget, workflow, and verifier contract.
- Signed per-branch receipts, evidence coverage, duration, cost, and diff metadata feed
  an honest comparison that preserves ties and insufficient evidence.
- Revision-bound selection is separate from a confirmed, clean-target landing action.
  Ambiguous landing effects block recovery instead of repeating a merge.
- `citadel fork start`, `resume`, `status`, `compare`, `select`, `land`, and `replay`
  provide the complete local journey with a safe default verifier.
- Mission Control adds a responsive side-by-side Forks view and typed same-origin
  selection endpoint. Browser selection never lands code.
- Deterministic public replay exports omit prompts, source, repository identity,
  paths, credentials, raw revisions, reasons, and signer material.

### Verification

- A frozen retrospective import verifies 120 signed real-repository cells,
  87 model attempts, source attestations and digests, zero adversarial false
  passes, and explicit preservation of the still-open performance gate.
- A preregistered prospective integration cell invokes Claude Code against a
  pinned public repository, reconciles the observed model and topology, requires
  the declared artifact change, and passes only after an independent verifier.
  Two infrastructure failures remain published beside the pass.
- Operation Control tests cover strict contracts, conservative Wilson outcome
  estimates, whole-path maximum admission, tool/model/topology reconciliation,
  failure-directed retry, runtime adapters, tamper detection, scale, CLI, and
  installed-package contents.
- Real git worktree isolation and recovery fault injection cover both runtime branches.
- Adversarial tests cover strict schemas, path containment, shell-free spawning,
  redaction, revision races, idempotency, and exactly-once landing boundaries.

This version is prepared in the repository. No package publication, tag, or hosted
service is created by the Operation Fork campaign.

## 1.2.0 - 2026-07-13 (source milestone; not published)

This version was prepared in source but did not receive a Git tag, GitHub
Release, or supported package publication.

### Added

- A conventional `citadel` package CLI for install, doctor, update, rollback, uninstall,
  Pack inspection, starter journeys, and offline receipt verification.
- Operations Protocol v0.1 contracts for specs, runs, attempts, intents, evidence, and
  receipts, plus deterministic adapter conformance and three-target workflow compilation.
- Durable journals, checkpoint recovery, chaos verification, and Ed25519 execution receipts.
- Three first-party outcome Packs with strict manifests, permissions, certification,
  dependency enforcement, and proof-producing journeys.
- A read-only GitHub verification Action, provenance-ready trusted publishing workflow, and
  a classified proof ledger that preserves passed, failed, blocked, and unknown outcomes.
- Typed MCP task control and actionable local Mission Control controls for pause, resume,
  stop, and retry through immutable intents.
- Hierarchical team policy, a five-operator pilot simulator, local-first encrypted Relay
  envelopes, external milestone gates, and privacy-safe reliability analysis.

### Changed

- Canonical package and plugin surfaces are aligned at `1.2.0`.
- The dashboard now presents authorized operation controls, exact next effects, confirmation
  for destructive actions, and honest pending-intent state.
- The strict suite now includes operation, Pack, proof, control, team, Relay, and reliability
  contracts.

### Security

- GitHub workflow argv is executed without a shell, YAML values are mechanically quoted,
  and semantic coverage is derived from generated artifacts.
- Independent proof requires an externally pinned trust root; bundle-controlled keys cannot
  claim independent provenance.
- Relay rejects nested sensitive fields, traversal, and symlinked outbox entries.
- Passed receipts require complete required-step and verifier evidence coverage.

## 1.1.0 - 2026-07-12

### Added

- Deterministic `tar.gz` release artifacts with an embedded release manifest, an external
  manifest, and a SHA-256 sidecar.
- Offline release verification for artifact integrity, file-level checksums, source ref,
  commit, and package/plugin version agreement.
- A plan-first local-artifact updater with explicit `--apply`, automatic backup, and an
  explicit rollback command.
- Strict Node 22/24 verification across Linux, macOS, and Windows before tagged packaging.
- Local activation funnel recording with strict schemas, opt-out controls, legacy migration,
  and explicitly exported redacted reports.
- Maintainer-local GitHub traffic snapshots that preserve daily acquisition history beyond
  GitHub's rolling traffic window.
- Deterministic Claude and Codex golden-path fixtures covering project preparation, setup,
  routing, verification, handoff, fresh-process resume, and exact rollback.
- A strict cross-platform matrix aggregator that requires real Windows, Linux, and macOS run
  evidence and keeps fixture timing separate from stranger timing.

### Changed

- Canonical package, Claude plugin, Claude marketplace, and Codex plugin versions are
  aligned at `1.1.0`.
- CI now treats warnings as failures and includes macOS.

### Security

- Release verification rejects corrupt archives, checksum drift, undeclared files,
  path traversal, version drift, and ref drift before update application.
- Activation records reject prompt, identity, repository, path, command, source-code, and
  credential fields; activation reporting performs no network requests.

## 1.0.0

- Initial public source baseline; no formal tagged release artifact was published.
