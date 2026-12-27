# Pick up a pull request

Someone hands you a PR and says the fix shipped. Start with the two revisions.
The **PR head** is the change proposed for review. The **merge commit** is what
GitHub records as landed. Checks on the first can differ from checks on the
second. A successful merge alone leaves deployment and user acceptance open.

Run these commands from a Citadel source checkout with Node.js 22 or newer.
The inspector needs no Citadel installation, project setup or model. It is a
source tool included in the full Git checkout and omitted from the slim release archive.

## Try a handoff offline

```sh
node scripts/inspect-pr.js --demo
```

The example uses simulated data and runs the same evidence checks as the live
command. The build passed twice. The checkout journey ran on the PR head, then
was skipped on the merge commit. A green rollup can hide this difference.

```text
Citadel  /  Offline example  /  MERGED
PR head   a1b2c3d4a1b2   2 passed
Merge     f3e2d1c0f3e2   1 passed, 1 skipped
          skipped  Checkout journey

Next  Verify "Checkout journey" on the merge commit before relying on it.

Review approval and deployment were not checked.
```

## Check an actual handoff

With [GitHub CLI](https://cli.github.com/) authenticated to github.com, try
Citadel's [v1.4.5 release PR](https://github.com/SethGammon/Citadel/pull/373).
The checkout you run this from can be on any branch.

```sh
node scripts/inspect-pr.js --pr https://github.com/SethGammon/Citadel/pull/373
```

You can ask whether the PR still has the exact head you reviewed and
whether one particular check passed on the final revision.

```sh
node scripts/inspect-pr.js --pr https://github.com/SethGammon/Citadel/pull/373 --expect-head 9b5a230f0149582c1479bb05a144e70c3f0f4455 --require-check "golden path on windows" --json
```

- `--expect-head` compares the full 40-digit commit ID to the **PR head**, even
  after merge. A match says nothing about who reviewed it.
- `--require-check` matches one exact, case-sensitive check or status name on the
  **merge commit** for a merged PR or on the **head** otherwise. Missing, skipped,
  neutral, ambiguous, incomplete, pending or unsuccessful results cannot satisfy
  it. Check names alone do not authenticate their source.
- `--json` prints full commit IDs, the visible checks and GitHub rollups,
  unmet requirements, other concerns and the next step. A snapshot can change.
  Refresh it before relying on it.

| Exit | Meaning |
|---|---|
| 0 | Report produced. Any explicit requirements were satisfied. Other concerns may remain. |
| 1 | Input, access, transport or response error. No trustworthy report. |
| 2 | Report produced with at least one explicit requirement unmet. |

The inspector sends one read-only query to github.com through `gh`. It uses
the repository and PR number from the URL. It never reads local source, runs
project commands, writes Citadel state, reruns checks, merges or deploys.
The response includes up to 100 check contexts per revision. A truncated list
is marked incomplete. An open PR's temporary test merge is ignored.

For a release decision, also check the review history, repository policy,
deployed build identity and the actual user workflow. This report is a starting
point for that investigation. It grants no permission to act.
