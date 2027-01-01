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

## Reviewing GitHub notifications in a trusted host

Before attempting a shell command, a host can use `prepareNotificationRead`
from `core/hooks/decision-guidance.js`. This is a separate owner operation.
It never authorizes a shell command. It cannot undo a denied request or infer
consent from a transcript. Hosts without this integration retain the owner
handoff above.

The host must keep the credential, session and decision callback outside
agent-accessible tools and storage. Supply these dependencies directly from
the authenticated host, never from repository data or hook JSON.

- `ownerSession` is the host's unique authenticated session object. Its
  `githubUserId` is the numeric account ID linked to the owner.
- `isActive(session)` synchronously checks that the owner is still signed in
  to the same session and has authority to manage this inbox.
- `request(method, path, body)` uses a single pinned GitHub.com account
  and returns `{ status, data }` for one REST page or write. Use the same
  credentials throughout. Disable redirects, cache, retries and account fallback.
  Reject incomplete pages. Never expose this transport to the model.

Show the account, cutoff and full reviewable batch in a private confirmation
view. Render GitHub values as plain text. Bind an explicit owner decision to
that view, including for an authenticated chat approval if the host supports
binding a direct reply to a specific prompt. Keep the original references
on the server. Never reconstruct them from a response payload.

```js
const review = await prepareNotificationRead({ ownerSession, isActive, request });
if (review.status !== 'pending') return review;
const { preview, decide } = review;
// The trusted UI associates this callback with exactly this preview.
// The current session comes from the authenticated event dispatcher.
return ownerUi.present(preview, (currentSession, choice) =>
  decide(currentSession, preview, choice));
```

Only the explicit `approve` choice can submit the fixed
[mark-as-read request](https://docs.github.com/en/rest/activity/notifications#mark-notifications-as-read).
A declined, stale or consumed decision grants nothing. Closing the host loses
the pending review. Never persist or queue the capability. Review expires after
five minutes and a fresh snapshot must match the preview before the write.

The entire eligible batch must consist of CI check suites or subscribed PRs
and releases. A protected or unknown category stops the operation. The GitHub
endpoint uses an inclusive time cutoff, so later updates are left unread.
GitHub provides no atomic compare-and-set for a list of thread IDs. An update
backdated to the cutoff between the final read and write could still be included.

`observed-read` reports the read-back state through the cutoff. The separate
`accepted` flag only describes the HTTP acknowledgement. A timeout or queued
request can produce `unverified`. Reconcile with read-only checks and never
replay the write. This operation cannot change subscriptions, notification
delivery, workflows or account permissions.

### GitHub REST integration

`reviewGitHubInbox` in the same module handles the request path, JSON body,
timeout, redirect policy and read-back for a trusted host. The host supplies
a Fetch-compatible function bound to one account at `https://api.github.com`.
Keep the credential in that service. Never accept a token, URL, command or
session object from the renderer. Do not use a workflow bot token or put
personal credentials in CI. Check GitHub's
[notification API authentication requirements](https://docs.github.com/en/rest/activity/notifications)
before integrating.

```js
const result = await reviewGitHubInbox({
  ownerSession, isActive, githubFetch,
  through: reviewedCutoff, expectedCount: reviewedCount,
  present: preview => ownerUi.confirm(preview).then(event => ({
    session: authenticatedSessionFor(event),
    preview,
    choice: event.choice,
  })),
});
```

The host must bind the event to that exact private view. Only an explicit
authenticated click can select `approve`. Cancel or discard the view when
its session ends. A string reply, a copied session or a serialized preview
does not authorize the operation. Do not expose this API as an agent tool.

Optional `through` is a canonical UTC timestamp at second precision. Later
updates are excluded even when they predate the start of the review.
Optional `expectedCount` stops a changed batch before showing the view.
Always inspect the newly prepared preview. Matching a count alone does not
identify the original threads or establish approval. Without these options,
the review covers the current unread inbox.

The source test suite exercises this integration over loopback with a synthetic
owner and a disposable inbox. It uses no GitHub credentials. Verify the live
result separately with an authenticated read of the intended account.

## Private Codespaces inbox host

The source checkout includes a private, single-review host for GitHub Codespaces.
It is an owner action. It never starts on install, checkout, CI or hook invocation.
The [GitHub Actions delivery control](https://github.com/settings/notifications)
is separate. Under **System → Actions**, choose **Don't notify** and save.
Leave participating, mentions, review requests and security settings as they are.
Changing this personal delivery setting leaves repository checks running.

1. Start a fresh private Codespace from a trusted Citadel revision in your own
   account. Use Node 22 or later. Keep agents and other untrusted processes
   out of that Codespace. Stop if the terminal is shared or recorded.
2. Use a short-lived classic personal access token with **only** the
   [notifications scope](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps).
   This scope also permits subscription changes. The host permits only user
   identity, inbox listing and a bounded mark-as-read request. The integration
   rejects missing or broader scopes and verifies the Codespace owner.
   Keep the credential out of chat, files, command arguments, URLs, CI and
   the browser form.
3. In the private Bash terminal, use the following command from the repository
   root. Replace the two example arguments with the UTC cutoff and maximum
   number of threads you intend to review. The hidden prompt supplies the token
   to this process only. The subshell closes on exit.

```bash
( read -rs -p 'Notifications-only token: ' key && printf '\n' && CITADEL_INBOX_TOKEN="$key" node core/hooks/github-inbox-host.js 2026-01-01T12:00:00Z 50 )
```

4. Verify port 4617 is **Private** in the Ports panel. Open its HTTPS address
   in a separate browser tab and enter the one-time pairing code shown in the
   terminal. Never share the code or make the port public. Pairing is limited to
   five attempts. The host expires after ten minutes and the review after five.
5. Check the account, inclusive cutoff, count and individual thread list.
   Fewer items than the maximum may remain if some were already read or
   updated. Only the current preview can be approved. Cancel if anything
   differs from your intent. A changed, mixed or oversized batch cannot write.
6. Check the result, close the tab, revoke the dedicated token and delete
   the Codespace. A queued or uncertain write calls for a read-only check
   of the [GitHub inbox](https://github.com/notifications). Never replay it.

No repository permissions, saved account selection, watch settings, delivery
preferences or standing command approvals are changed by the host.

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
