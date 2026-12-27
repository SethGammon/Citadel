# Development observations

Citadel can review the last 20 runs of its main test workflow and check a small set of public reference documents for changes. A review has two jobs. It shows the extra attempts hidden by a passing final result and identifies specific upstream revisions worth reading. Every account decision, code change, trial and release remains a separate action.

## Read the evidence

- **First** counts runs that succeeded on their only observed attempt. A rerun adds to **retried** only when its latest outcome is success. **Extra** counts all attempts beyond the first, including those in failed runs.
- **Failed** counts workflow failure, startup failure and timeout. **Unknown** covers pending, cancelled, stale, skipped, neutral and action-required workflow outcomes. Incomplete job data leaves the workflow counts intact and marks the evidence partial.
- The sample contains [Citadel Tests](https://github.com/SethGammon/Citadel/actions/workflows/tests.yml) runs triggered by pushes to `main`. Each exception links to the first and latest attempt on that same SHA. The optional PR number is a commit-subject hint. Use the SHA and GitHub run links as evidence. Failure, cancellation and other non-successful job links refer to attempt one. A failed workflow can contain cancelled jobs with no failed job. A missing job list never implies that all checks passed.
- **Complete** describes coverage of the requested sample. A complete report can contain failures. **Partial** means at least one source or outcome needs investigation. **Unavailable** means neither the workflow sample nor any upstream reference could be confirmed. Empty counts from an unavailable workflow are unsuitable for calculating rates.

Check whether a repeated failure still occurs on the current revision before proposing a change. Reruns alone do not tell us the cause, who intervened, whether a deployment happened or how much effort anyone spent. Measure intervention time in a separate comparison. Product-level claims require an independent owner to accept the result and reproduce the evidence. See the [proof program](https://github.com/SethGammon/Citadel#source-only-proof-program) for the trial protocol.

## Watch the right change

These are reference points for investigation. Each row links to the specific revision that last touched the watched path when the catalog was assembled.

| Source and pinned document | License reported by GitHub | Question to test in Citadel |
| --- | --- | --- |
| [T3 Code · Codex accounts](https://github.com/pingdotgg/t3code/blob/232b6e9b7a6717524bb3ea8dfc8fbe8e4cf7cae1/docs/user/providers-codex.md) | MIT | Can a user select a different account while keeping isolated work separate? |
| [T3 Code · Claude instances](https://github.com/pingdotgg/t3code/blob/945ab375e3cc6985baed2534b06f5a380f3f7f02/docs/user/providers-claude.md) | MIT | Does a profile change preserve the privacy of the original session? |
| [OpenAI Symphony · service specification](https://github.com/openai/symphony/blob/8001b52e3062495a16e520e4ceaf8f9de868c4d0/SPEC.md) | Apache-2.0 | Does a change in task ownership prevent stale retries and duplicate work? |
| [Promptfoo · evaluation guide](https://github.com/promptfoo/promptfoo/blob/9f55fd630076f75c786e0f29734dcc2de127375b/site/docs/getting-started.md) | MIT | Can the same held-out checks compare both revisions without concealing failed attempts? |
| [GitHub CLI · multiple accounts](https://github.com/cli/cli/blob/ba51bb47799e308109a980fca846a90d164f5811/docs/multiple-accounts.md) | MIT | Can two projects keep their GitHub actors independent? |

The catalog in [sources.js](../core/observations/sources.js) fixes the repository ID, name, path, license expectation, baseline SHA and experiment suggestion. A new source requires code review. No idea or instruction from a fetched title or document becomes a task.

GitHub reports the latest default-branch commit touching each path. On the first check, **baseline** means it matches the catalog. On later checks, **unchanged** means it matches the last observed revision. A different SHA produces **changed**, even if the path was removed or the history was rewritten. The comparison link spans whole revisions, so inspect the named path before drawing conclusions. A change can be an editorial correction. Check the substance, license at the intended revision and attribution obligations before reusing work.

**Unknown** covers missing, unavailable or inconsistent metadata. A license that is absent or different from the catalog triggers `license_review`. An unknown observation retains the last comparison SHA so a failed request cannot erase a later change. After a gap, the next good observation compares with that SHA. Each project should retain the snapshot it compared against if it needs an audit trail.

## Run locally

These examples run from the verified archive or a trusted Citadel checkout with Node.js 22 or newer. The offline demo uses invented runs, labels the output and suppresses links for those simulated events. It cannot be used as a live baseline.

```sh
node -e "const o=require('./core/observations'); console.log(JSON.stringify(o.summarize(o.demoSnapshot()),null,2))"
```

The [observation tests](https://github.com/SethGammon/Citadel/blob/main/scripts/test-observations.js) run offline from the full checkout.

To make a single public metadata request sequence, invoke the collector explicitly. This example prints the report and leaves storage to the caller.

```sh
node -e "const o=require('./core/observations'); o.collect().then(s=>console.log(JSON.stringify(o.summarize(s),null,2)))"
```

`collect({previous, limit})` accepts a prior real snapshot and a window from 1 to 20 runs. It returns a closed JSON object. Check `validateSnapshot(value)` on import and call `summarize(value)` to rebuild a report offline. The schema rejects extra fields, malformed IDs, invalid timestamps and duplicated job or run IDs. Shape validation cannot prove that an imported file originated on GitHub. Preserve capture times and treat local evidence as a record for review.

The collector performs at most 30 sequential anonymous GET requests. It reads one [workflow run list](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow), up to 20 [first-attempt job lists](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt), four repository records and five [path-filtered commit lists](https://docs.github.com/en/rest/commits/commits#list-commits). Each response has a 10-second timeout and a 3 MiB limit. A job list larger than 100 or an incomplete response stays unknown. GitHub limits [anonymous API usage](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). A rate limit, transport outage or timeout ends further requests in this review.

The collector never supplies credentials, follows redirects, reads files from upstream repositories, downloads logs, executes downloaded instructions, writes files or starts a background process. Local callers determine when to collect and what to retain. Only reviewed catalog strings, validated identifiers, times, outcome codes and derived GitHub links enter the report.
