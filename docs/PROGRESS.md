# Improve Citadel on its own work

Use these commands to decide which change deserves a review.
The question is how much human attention it takes to produce a result the
owner accepts and the verifier can reproduce. A new upstream commit, a green
rerun and a low model price each tell only part of that story.

These commands run once on demand. They install no listener, background job
or repository workflow. No command here applies a patch, creates a pull
request or grants permission to ship.

## First look

Use the verified archive or a trusted checkout with Node 22 or newer. The examples below
use `citadel` as shorthand for `node bin/citadel.js`. From a different
checkout invoke the absolute path to that script. Use `--project-root PATH`
to target another trusted project. Input file arguments are relative to your
current terminal directory.

```sh
node bin/citadel.js progress demo
node bin/citadel.js work demo
```

For the web dashboard, start Mission Control in the full tagged checkout
using the [source instructions](https://github.com/SethGammon/Citadel#source-only-proof-program).
The smaller release archive includes both command-line demos.

Open [Progress](http://127.0.0.1:4180/#/progress/demo) and
[Accounts](http://127.0.0.1:4180/#/accounts/demo) to explore the sample.
**Back to local** shows the actual checkout. **Refresh** reads local
changes. The sample has a fixed clock and cannot enroll a profile, start a
session, save a verdict or reach a provider.

## Decide what deserves attention

```sh
citadel progress review
citadel progress scan
citadel progress brief ci
citadel progress brief t3-codex
citadel progress review --json
```

- `review` combines the last public scan, a 24-hour local hook sample,
  checkpoint warnings and existing experiments. It never fetches private
  discussions, reads prompt history or starts a provider. Missing coverage
  stays unknown. See [decision guidance](DECISION_GUIDANCE.md).
- `scan` is the only progress command with network access. It makes
  anonymous, bounded reads against **SethGammon/Citadel** and five specific
  reference paths, even if the selected local project is different. Inspect
  the sample dates, coverage, and first-attempt jobs before diagnosing a
  failure. A cancellation alone cannot establish a defect. The daily history
  keeps up to 90 nonempty windows, one per UTC date. Never sum overlapping
  windows. See [source selection and licenses](DEVELOPMENT_SOURCES.md).
- `brief` prepares a Markdown plan or review from fixed guidance. Read
  the pinned reference and relevant tests, check its license, identify one
  observed problem here, then reproduce the problem on the current revision.
  Ignore popularity. Do not copy code, instructions or prompts from an
  observation. Use the existing focused improvement or experiment workflow
  in a separate worktree. Keep the measurement journal on one checkout
  throughout the experiment.
- The priority order favors a stopped comparison, regression or active
  review before new ideas. A pending effect, an unverified selection or
  uncertain hook coverage warrants inspection before tuning cost. A source
  already considered in a trial stays out of the suggestion list at the
  same revision. Failed ideas stay in the history.

## Compare a change

Choose deterministic, nonempty artifact-producing cases and a trusted
reference independent of the implementation. Freeze at least three held-out
cases *before* testing the change. One or two cases can diagnose a problem
but cannot qualify for review. Case ids and trial names must start with a
lowercase letter and use only lowercase letters, digits and hyphens, up to
48 characters. Never put a customer, token, path or prompt in an id.

Use `citadel progress fingerprint expected.out` for the SHA-256 of each
reference. Build a plan file such as this one. These illustrative outputs
are the single bytes `a`, `b` and `c` without line endings. Real plans
should represent the actual acceptance check, such as canonical verifier
outputs for a denied, retried and permitted action.

```json
[
  {"id":"denied","sha256":"ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb"},
  {"id":"retried","sha256":"3e23e8160039594a33894f6564e1b1348bbd7a0088d42c4acb73eeaed59c009d"},
  {"id":"permitted","sha256":"2e7d2c03a9507ae265ecf5b5356885a53393a2029d241394997265a1a25aefc6"}
]
```

```sh
citadel progress start fewer-prompts --focus approvals --metric attention --plan cases.json
citadel progress record fewer-prompts --case denied --arm baseline --outcome accepted --seconds 71 --elapsed 180 --corrections 1 --retries 0 --incident none --artifact baseline--denied.out
citadel progress review
```

Use separate, comparable environments. Match model, budget, task and verifier
unless one is the explicit variable. Record each assigned arm once, including
setup failures and abandoned work. Order alternates by case. For three cases
the sequence is baseline then candidate, candidate then baseline, baseline
then candidate. Stop when a safety problem appears. Only one undecided
comparison can be open. The next required case and arm appear in `review`.

`--seconds` is active human time and `--elapsed` is total wall time,
including retries. Both are whole seconds. Report cumulative retries and
corrections in the row. Optional `--cost-usd` includes every attempt and
review charge, up to six decimal places. Unknown costs must be omitted.
For recovery comparisons supply `--recovered yes` or `--recovered no`.
A successful recovery requires an accepted, matching result. Choose one of
`accepted`, `failed`, `rejected` or `abandoned`. Only accepted results
require the actual artifact. Regular input files up to 32 MiB are supported.

### Import measurements from an existing runner

Use `citadel progress import fewer-prompts --from results` instead of
typing individual records. Inside `results`, place a `runs.json` array
in assigned order, starting with the next open slot. An accepted run
must have a sibling file named `ARM--CASE.out`. For example the next
row after the command above requires `candidate--denied.out`.

```json
[
  {
    "arm": "candidate", "case": "denied", "outcome": "accepted",
    "seconds": 55, "elapsed": 182, "corrections": 0, "retries": 0,
    "cost_micros": null, "recovered": null, "incident": "none"
  }
]
```

Cost is in millionths of a US dollar, or null for unknown. Each file is
checked locally against the precommitted digest. The importer accepts no
shell commands or artifact paths in the input. Invalid rows cannot replace
earlier measurements. Review the recorded count after a safety stop.

### Use Citadel operation receipts

For tasks with many possible valid outputs, use a trusted verifier that
already issues signed Citadel execution receipts. Obtain its Ed25519
public key independently and pin it at the start. Never supply a signing
key. Use this plan shape, replacing the example digest with the canonical
operation digest for each case.

```json
[
  {"id":"verify","operation_digest":"sha256:ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb"}
]
```

```sh
citadel progress start repair --focus recovery --metric recovery --plan operations.json --public-key verifier.pem --json
```

The JSON report provides `assignments` for the runner and the next
`run_id`. Use that exact id for each assigned operation. For an accepted
result, pass its signed JSON envelope as `--artifact` or place it in the
batch's `ARM--CASE.out` file. Use the same plan format for ten later jobs.

Citadel checks the signature against the pinned key, a passing receipt
with evidence, the operation digest, the assigned case and arm, and the
issue time between assignment and recording. An accepted claim with an
invalid receipt stops the trial. A baseline receipt cannot stand in for
its candidate. The journal stores the public verification key and the
checked outcome. Preserve original receipts separately for independent
review. A signed receipt says nothing about cost, operator time or owner
acceptance. Those fields still come from the operator.

## How a decision works

| Chosen measure | Local threshold for review |
| --- | --- |
| `attention` | At least 20% less active human time per verified acceptance |
| `cost` | At least 20% lower total cost per verified acceptance with complete prices |
| `corrections` | At least 25% fewer corrections per job |
| `recovery` | At least 20 percentage points higher verified recovery with complete coverage |

All measures include the cost and effort of unsuccessful jobs. Zero
acceptances means unknown cost and time per acceptance. Receipt of a
mismatched artifact marked accepted, or any reported `false-pass`,
`wrong-account`, `duplicate-effect` or `policy-bypass`, stops the
comparison. Use `none` only if you checked for incidents. A lower verified
acceptance rate, regression on any paired case, more retries per job, zero accepted candidates or more
than 15% extra elapsed time per job also stop it.

Review the actual diff, checks, limitations and rollback before deciding.
A result of `review` only makes the change eligible for independent review.
Save a negative result with `citadel progress decide fewer-prompts reject`.
After an approved adoption, freeze **ten new comparable jobs** in the
same plan format with different case ids.

```sh
citadel progress brief fewer-prompts
citadel progress decide fewer-prompts keep --plan next-ten.json
citadel progress review
```

Use `--arm followup` or import the ten results in order. The comparison
normalizes for sample size. `retained` means the local threshold held.
`rollback` is a recommendation to inspect and restore the prior behavior.
Neither outcome changes a file or external system on your behalf.

The dashboard's 24-hour, seven-day and 30-day totals cover recorded runs
across all arms by recording time. Use the paired table for decisions.
Once you have independently restored and verified the prior behavior, use
`citadel progress decide fewer-prompts rollback` to record that outcome.
The command never changes the code itself.

These records are private local measurements. The operator supplies
acceptance, incident status, cost, timing and recovery. Byte equality alone
cannot verify the quality of a reference file or establish user benefit.
Use the separate independent owner trial for product claims.

## Use the result in an existing check

```sh
citadel progress gate fewer-prompts --json
citadel progress gate fewer-prompts --stage retention --json
```

The first check exits zero only at the independent review milestone. The
second exits zero only after the ten later jobs retained the gain. Each
returns 2 for a different or blocked milestone and 1 for an input or
storage error. Both are offline reads of the local journal. Inspect the
JSON reason before proceeding. Do not use a local verdict to authorize a
merge, bypass policy, or infer that a rollout succeeded. An import can
successfully record a negative result. Use the gate for the decision.

## Local storage and recovery

Both commands use `~/.citadel-progress/<checkout digest>/`. The work
journal holds opaque profile references, checkpoint metadata and digests.
The progress journal keeps public metadata, trial ids, digests and results.
The CLI never copies artifact contents into the journals. Keep ids neutral.
Moving a project changes the lookup key. A stale or damaged journal stops
the operation. Preserve it before repair. Reads are bounded and updates
check the original revision before atomic replacement. The stores are for
local use and are neither tamper-proof nor independent proof of authorship.

See [accounts and checkpoints](ACCOUNTS.md) for session recovery. Close
running clients and preserve any pending-effect evidence before removing
local journals. Deleting a journal loses history and does not log out a
provider, cancel work or reverse an external action.
