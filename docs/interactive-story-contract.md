# Citadel public site

The site is static HTML, CSS and JavaScript in `docs/`. The homepage has two
entry points. Get started opens the installation instructions. Try the demo
opens a five-scenario simulation that runs entirely in the browser.

## Visitor path

1. Show what carries across sessions and name Claude Code and OpenAI Codex.
2. Let visitors preview a request locally. Exact commands and keyword matches
   use the generated tables. A keyword match is a candidate. The preview
   cannot inspect the repository or execute the task.
3. Show the request, decisions, stored files and next step. The timeline,
   playback buttons and file tabs let visitors inspect the example at any pace.
4. Compare two branches using the same checks. Removing a verification
   record must prevent a winner being selected.
5. Show the result, scope and source of each of six claims. Separate the
   controlled trials from outside-authored work and its weak baseline.
6. Keep the pinned installation steps, copy buttons, setup instructions and
   first review together for each runtime. Distinguish a text handoff from
   resuming a saved campaign. Label the source-only PR inspector separately.
7. Link every source skill to its definition and let visitors search the catalog.

## Presentation

Use the shared sticky navigation, skip link, footer, and local type across
all pages. The illustrated skyline introduces the product. The observatory
marks research. Warm paper, navy text and teal accents separate reading
surfaces from the dark command preview and install panels. Source records
and code use a monospace font. Text and icons carry meaning alongside color.

The five guides use `assets/library.css`. Keep the result, test limits and
source links visible. Video posters use frames from the actual recordings.
Keep the original dates, captions and transcript updates accessible.

## Verification

- Keep the overview HTML, shared CSS and JavaScript under 250 KiB combined
  before compression. Serve fonts locally and avoid remote analytics.
- Preserve native scrolling, visible keyboard focus, manual playback, reduced
  motion, and an Escape path from the mobile menu. Check the smallest viewport
  at 320 CSS pixels. Confine wide data tables to their own scroll regions.
- Run `node scripts/site-release-manifest.js build` after changing site files,
  then `node scripts/test-citadel-site-story.js` and `node scripts/test-demo.js`.
- With Playwright and Chromium available, run `node scripts/audit-site-runtime.js`.
  Exercise the preview, timeline, missing evidence, copy fallback, video,
  and policy tabs. Inspect the actual published site after deployment.

## Build acceptance

The experience is ready only when a first-time visitor can answer these questions without opening the README:

1. What problem does Citadel solve?
2. Why did this request route where it did?
3. What survives after the session closes?
4. How do parallel agents avoid sharing one branch?
5. What happens when evidence is missing?
6. What real proof supports the claims?
7. How do I install it for my runtime and reach one verified success?

A technical evaluator must also be able to answer:

8. What has Citadel demonstrated prospectively?
9. Which performance and economic claims remain open?
10. What specific research result would funding buy?
