# Study Hub (mathsquest) - working rules for Claude

Static site: single-file HTML quests, no build step, deployed to GitHub Pages
from `main` by `.github/workflows/deploy-pages.yml`. Live URL:
https://sensairaka.github.io/mathsquest/

## Privacy (this repo and the site are public)

- Never write the child's name, school (or its initials), town, teachers or any
  parent's full name in a file, commit message or branch name. "Class 4" is fine.
- Her name lives on her own devices. Ask for it at run time:
  `var KID = window.HubId ? HubId.name() : "Champ";` in script, or
  `<span data-kid>Champ</span>` in markup. `HubId.own()` gives "Name's ".
- Handoff files often arrive with her name in greetings, in storage keys and in
  the name of the sync object, and with the school in a footer. Convert them
  before the first commit: `HubId.name()`, `hub_<subject>_v1`, `HubSync`, no
  school line. Then search the diff for the name and the school, ignoring case.
- Every page carries `<meta name="robots" content="noindex">`.
- The history of `main` was rewritten on 27 Dec 2026 to take those details out. Never
  merge or push from a clone or branch made before that date: clone `main` again.

## Shipping a module (handoff zips, new quests, index changes)

This is zero-impact work on a personal study site. Always take it all the way live:

1. Do the work on the session branch, commit with a clear message.
2. Merge the branch into `main` with a merge commit (`git merge --no-ff`),
   matching the existing history, and push `main`. Do not stop at the branch
   and do not wait for a PR review - there is none.
3. Watch the "Deploy to GitHub Pages" workflow run for that push until it
   succeeds, then smoke test the live URL at phone width (390px) and report
   the live link. Local-only testing is not "done". For a synced quest, also
   confirm the live `parent-dashboard.html` shows its card in the right group
   (see Conventions).
4. Report anything that deviated from the handoff notes.

## Conventions

- `index.html` is the root page. Its subject cards live in `GROUPS`, the
  sub-sections of the Class 4 Learning Hub (`wt1` Weekly Test 1, `wt2` Weekly
  Test 2, `mid` Mid-Term Preparation, `sp` Special Classes), each rendered as a
  collapsible `<details>`. A new module is one entry in the right group's
  `items` plus one `TESTS` row carrying that group's `id` in its `group` key.
  The sub-section holding the next upcoming test is the one that opens on load,
  so the `group` key is what makes the hub land on the right place - do not
  leave it off. Add a sub-section only when a new exam cycle needs one
  (copy a whole `{id, icon, name, note, items}` block and give it a
  `border-left-color` rule); otherwise do not restructure the page.
- Every quest that should sync across devices loads, in `<head>`, in this order:
  `hub-id.js` (before any other script), the two Firebase compat SDK scripts,
  `firebase-config.js`, then `sync.js`. A quest with only `sync.js` silently runs
  local-only - add the missing tags. The three local files carry the same
  `?v=YYYYMMDD` on every page: copy it from another quest, and when one of those
  files changes, raise it on all pages at once, so a cached old copy is never
  paired with a new page.
- The parent dashboard (`parent-dashboard.html`, not linked from the hub) finds
  modules on its own: it reads `index.html`'s `GROUPS` on every load, reads each
  new page once for its `sync.js` tag and its `STORE_KEY` / `STORAGE_KEY` / `KEY`
  constant, and shows every key in her progress document. So a new quest needs
  no dashboard edit, as long as (a) it is in `GROUPS`, (b) `GROUPS` stays a
  plain array literal declared as `const GROUPS = [`, and (c) the quest declares
  its storage key as one of those three constants with a quoted literal value.
  `KNOWN` in the dashboard is only a shortcut that skips fetching pages.
- The dashboard nests Class > Term > hub group, all collapsible. A group's school
  year (April-March, 2026-27 = Class 4) and term (Apr-Sep = Term 1, Oct-Mar =
  Term 2) come from its earliest `TESTS` date, so give every new exam group at
  least one `TESTS` row. Groups with no dated tests (`always:true` Every Day,
  Special Classes) sit under the latest class, outside the terms. To pin a group
  elsewhere, add `year:"2026-27"` and/or `term:1|2` to its `GROUPS` entry, e.g.
  pin Special Classes once Class 5 tests are added, or it moves up with them.
- The dashboard reads progress fields by name: points in `xp`/`stars`/`points`;
  streak in `streak`, or a `days` map of `"YYYY-MM-DD": number`; mistakes in
  `wrong` (object), `mistakes` (array), `totalWrong` or `mist` (object); last
  active in `lastDay`/`lastPlayed`/`lastPractice`, or epoch ms in `updatedAt`/`t`;
  mock scores in `boss.a`/`boss.b` as `{got, max}`. If a new quest uses other
  names, add a fallback reader after the existing ones so no other card changes.
  That edit is allowed despite "do not touch other files" below. Bump the
  dashboard's `BUILD` string on any change to it, because that is what makes a
  cached copy reload itself.
- The dashboard opens with "Help her with these first": `topicsOf()` turns each
  quest's saved state into topics and `level()` judges them all by the same rules.
  A new quest shows up there with no dashboard edit if its `mistakes` list holds
  objects with `topic` (a readable name), `q` and `correctAns`. If it saves only
  question ids, add a job to `tools/build-topics.js` and run it to rebuild
  `dashboard-topics.js`. Rerun it too after changing questions in a listed quest.
- `maths-daily.html` is the Daily Garden: one daily session for ALL subjects (the old
  `daily-study-hub.html` only forwards to it). Maths skills sit in `SKILLS`; every other
  subject topic is one `addTopic({...})` block under "SUBJECT TOPICS". Questions that come
  from an old quest carry that quest's key and question id, and `OLD[key]` reads the
  quest's unfixed mistakes once a day so those topics and questions come first. A new
  weekly-test quest should get its own `OLD[...]` reader and topic there after the test.
  In a topic, `pre:true` means not taught yet (waits for the taught ones) and `up:true`
  means just taught (comes first); change the flag when Papa says a topic is done.
  Run `node tools/build-topics.js` after adding or renaming a topic.
- The dashboard's last section shows Godawari's HANA Learning Hub, a separate app
  (repo Godawaris-Learning-Hub, `js/usage.js` writes the data). It uses its own
  `progress/HANA-...` document, so it never mixes with the child's data or totals.
- Each quest owns one localStorage key (`hub_<subject>_v1` style). Confirm
  it is unused by any other file before shipping. Keys that started with a name
  were renamed on 27 Dec 2026; `hub-id.js` carries the old saves over and leaves
  the old ones on the device. Do not add new quests to its `QUESTS` list.
- Do not touch other quests, `hub-id.js`, `sync.js`, or `firebase-config.js` when adding a module.
- Verify with the handoff's own suites if provided (`node qa.js`, `node soak.js`,
  need `npm i jsdom` in a scratch dir), plus a Playwright walk of the module's
  tabs at 390px using the preinstalled Chromium.
