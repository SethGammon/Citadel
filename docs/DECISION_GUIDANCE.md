# When an external action stops

A hard block means the command did not run. Replying “yes” in chat cannot
change that decision. The hook checks hard policy before consulting the
consent store. A session grant, a one-time grant and an auto-allow preference
all leave the block in place.

## What to do next

1. Stop retrying and keep the operation pending. Preserve any earlier user
   decision. Asking again for the same permission wastes a review.
2. Prepare a private handoff with the intended destination and acting account,
   the proposed change, supporting checks and what success would look like.
   For a GitHub API write, show the fields that would change. For a merge,
   include the PR head, base and required check results. Omit secrets.
3. Leave execution to the owner through their authorized process. Preserve
   branch protections, policy and all required approvals. Do not reroute a
   denied command through another tool.
4. If the owner acts, use a read-only check to verify the exact destination
   and resulting state. Report a pending handoff until the outcome is known.

For example, after an attempted release is blocked, an appropriate handoff is
“Release pending owner review. The proposed tag, source revision and asset
checks are ready. Once released, I can compare the published tag and checksums
with that revision.” Only make claims supported by the evidence at hand.

## Reading the hook result

The command-line hook still exits 2 on denial. With `CITADEL_UI=true`, an
ordinary hard refusal includes the following fields in `data`.

```json
{
  "label": "gh api (mutating)",
  "tier": "hard",
  "retry": false,
  "chat_approval": false,
  "next": "owner_review",
  "verify": "read_back"
}
```

Secret access, protected branch deletion and constitutional invariants remain
prohibited. Their denials also set `retry` and `chat_approval` to false.
Malformed input and policy errors fail closed. Actions explicitly configured
for soft consent retain their existing grant flow.

## Read local evidence

From the verified archive or a trusted checkout, run the following command in the project root.

```sh
node -e "console.log(require('./core/hooks/decision-guidance').readDecisionSummary(process.cwd()))"
```

`readDecisionSummary(projectRoot, { now: Date.now() })` returns a versioned
object. The optional clock is in milliseconds. The function reads three local
JSONL files in `.planning/telemetry/` without creating files, launching tools
or contacting services.

| Source | What the count measures |
| --- | --- |
| `hook-errors.jsonl` | External-action gate denials in seven categories. These include GitHub writes, Git writes, protected branches, invariants, secrets, consent prompts and other blocks. |
| `audit.jsonl` | Audited tool calls, including Bash and Edit or Write events. |
| `hook-timing.jsonl` | Timing events and the subset from post-edit. |

The window is the trailing 24 hours. Each file contributes at most its last
256 KiB and 2,048 nonempty lines. Repeated attempts count separately.
The summary cannot establish how many unique requests, people, approvals or
minutes were involved. It omits commands, paths, account names, identifiers
and log text. New terminal denials omit command text in the gate output and
its own block log. Separate governance logs, soft prompts and older local
records may contain sensitive details. Keep those files private.

A missing or unreadable input yields `null` counts. An empty readable log yields
zero. Check `sources` for per-file status, truncation, skipped lines and the
number of recognized records in the window. The overall state is `available`
for complete readable samples, `partial` for mixed or limited samples,
`missing` when all inputs are absent and `unreadable` when none can be read
and at least one failed. Treat these figures as local observations. They do
not verify log integrity or authorize actions.

## Checking edit coverage

`coverage.status` is `observed` when both edit audits and post-edit timings
appear in the sampled window. The records may come from different runs.
A shell-only audit leaves coverage `unconfirmed`. Neither status certifies
that the current runtime has installed and enabled its hooks.

To check the adapter in isolation, use the [decision guidance test](https://github.com/SethGammon/Citadel/blob/main/scripts/test-decision-guidance.js) in a full source checkout.
It projects a synthetic Codex `apply_patch` through governance and post-edit
in a disposable directory. To check an active installation, inspect the
runtime's configured matchers, then compare fresh audit and timing counts
around one normal file edit in the same project. Edits made through a shell
can appear only as Bash events. If either source stays silent, leave coverage
unconfirmed and check which runtime, project root and hook installation
handled the edit.

The summary also checks the bounded, project-local `.codex/hooks.json`
for Citadel pre-tool matchers. `coverage.local_codex` distinguishes
`legacy`, `apply_patch`, `mixed`, `other`, `unreadable` and `absent`.
It never executes or displays hook commands. A project file alone cannot
establish which installation the host loaded. Review the active plugin
and preserve local modifications before migrating older matchers.
