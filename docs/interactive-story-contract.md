# Citadel public site

The site runs from static files in `docs/`. A visitor can interrupt a worked
example, inspect the saved state and decide what another session should do.
Installation and the written walkthrough are available independently.

## Visitor path

1. Start the empty-cart example on request. Move immediately to the first
   action, then stop at the release note. Let the visitor interrupt it and
   restart. Keep every scene available directly, with pause, back, next and
   reset controls. Leave the walkthrough accessible with scripting disabled.
2. Show the test failure, one-line change, verification and handoff as an
   illustration. Use the recorded trial for recovery decisions. Compare the
   blind restart with Citadel and show both journal snapshots for each of
   six interruption points. A pending entry cannot establish whether an
   action finished. A pause can also delay work that never ran.
3. Explain exactly what the trial measures. In one process, with a fixed
   clock, the runner injects faults around a counter change. Six boundaries,
   two action types and two restart policies produce 24 trials. The three
   duplicates on blind restart, zero with Citadel and four pauses concern
   the non-repeatable action. The trial sends no posts and does not simulate
   power loss or test a real deployment.
4. Keep the playground request in this tab. Explain exact versus possible
   matches, allow a choice of plan and show what can be copied to a fresh
   session in each agent's syntax. The preview cannot inspect a repository
   or run commands. Show how separate worktrees share a discovery.
5. Reproduce the offline PR inspector from a full source checkout. The PR
   head and merge have different revisions. Both overall statuses succeed,
   yet the checkout check was skipped on the merge. Approval and deployment
   require separate verification.
6. Keep the three matched merge trials distinct from the separate queue
   replay. Withhold a verdict when a verification record is missing. Preserve
   the limited prospective result, outside-authored baseline failure and
   open savings question in the reports, alongside links to their sources.
7. Pin installation to the current release for both agents. Include hook
   inspection, a first test with unchanged assertions, a handoff and links to
   permissions and removal instructions. Explain how inspecting a registered
   campaign differs from continuing it. Link each skill to its definition.

## Presentation and verification

Use shared navigation, a skip link, visible focus, local fonts and native
scrolling. Provide an Escape path from the mobile menu. Respect reduced motion,
keep status readable without color and let visitors advance at their own pace.
Check 320 CSS pixels through desktop widths, including keyboard navigation,
long requests and overflow inside data tables. Preserve dated video sources,
captions, transcripts and updates in the walkthrough archive.

Keep homepage HTML and all directly loaded CSS and JavaScript, including the
trace, under 250 KiB combined before compression. The budget excludes images,
fonts and media. Keep the request preview free of network calls and persistent
browser storage.

Run `node scripts/test-citadel-site-story.js` to regenerate the trial in memory,
compare it with the published trace, check both PR tables against the offline
inspector and verify the site contract. For an intentional fixture update, use
`node scripts/build-site-trace.js build` and review the journal and study limits.
Run `node scripts/test-demo.js` for router parity. Rebuild the release manifest
with `node scripts/site-release-manifest.js build` after final site edits.

With Playwright and Chromium installed, run these browser checks.

- `node scripts/audit-site-runtime.js` checks layout, focus and navigation across the site.
- `node scripts/test-site-experience.js` exercises the session interruption, six recovery
  checkpoints, playground, examples and both installers. The clipboard is simulated.
- After deployment, repeat the experience check with `--hosted` and run
  `node scripts/hosted-site-smoke.js` for the published pages and nested 404.

## Acceptance questions

1. What does Citadel keep when a session ends?
2. Which part of the cart example comes from a measured trial?
3. When should a fresh agent pause, run once or skip an action?
4. How does a request become a plan, and what still needs an agent?
5. How can a shared discovery change two other branches?
6. Which check was skipped after the merge?
7. What changes when evidence is missing?
8. Which results were measured and what remains unproven?
9. How can I install, verify and remove Citadel for my agent?
10. How do I resume a handoff or inspect a saved campaign?
