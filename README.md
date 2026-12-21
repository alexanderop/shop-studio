# Shop Studio

![Shop Studio: a request in the assistant on the left, and the live shop with the element Claude is working on marked](docs/images/editor.png)

A local workspace for editing a real Vue application with Claude Code. The included project is Grove Market. The editor knows about source files, rendered elements, revisions and checks. Project-specific suggestions and acceptance tests live in [the trusted project configuration](studio.config.ts).

## Start

Use the main checkout on macOS with Git, Node 26.15.1, pnpm 12, sandbox-exec and a signed-in Claude CLI supporting restricted mode. Tested with Claude Code 2.1.346.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm dev
```

Open [Shop Studio](http://127.0.0.1:4177). Click **Select** and choose any visible element or describe a change directly. For example, ask for a dismissible welcome notice in a new Vue component. Use **Activity** to follow reads, edits and checks. Ask for a follow-up such as “Make it remember when I dismiss it.” Use **Send to developer** to compare screenshots and hand that revision over. Use **Undo** and **Redo** above the composer to step through changes, even after reloading. **History** shows saved versions and any available desktop and mobile screenshots. Select a version and click **Restore this version**. Undo can reverse that restore. Editing after an undo clears Redo, while the earlier versions stay in History.

Restoring code clears the check results and takes Claude's conversation back to that version, so it forgets what you undid and remembers what came before. The chat still shows every message. The proposal database stays as it is. Restoring an older backend may require a compatible database schema.

## Send it to a developer

The requester decides whether the change **behaves** as they want. A developer decides whether the **code** goes in.

1. **Send to developer** opens a draft PR. Claude suggests the name, the summary and the checks a developer can tick off. The requester can edit the name and checks first. The PR also holds the original request, before and after screenshots, and a warning when server code, the database schema or shared components changed. Those warnings come from the diff, not from Claude.
2. The developer **comments** on GitHub. The comment appears in Studio within about 20 seconds. **Let Claude fix it** works on the same change, and **Send update** adds a commit and a comment to the same PR. A comment that needs no work can be marked as done.
3. Or the developer **takes over**. As soon as they push a commit, Studio locks the change. It never overwrites their work.
4. The requester sees **In review**, **Approved** and **Accepted**. Accepted means merged. Studio does not know when your next release goes live.

| Send it with checks a developer can follow                                                                 | Their reply comes back to the editor                                                                  |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| ![Dialog with before and after screenshots, a summary, a name and acceptance checks](docs/images/send.png) | ![Review status with a developer comment and a button to let Claude fix it](docs/images/feedback.png) |

Studio never merges or deploys. Details worth knowing:

- Sending needs a GitHub origin and `gh auth login`. The base commit must already be on GitHub's main. Main may have newer commits: the PR says how many, and conflicts are solved there.
- Everyone who can read the repository can read the request and the screenshots. That is everyone if it is public.
- GitHub has no API for PR images, so screenshots go to a separate `studio-evidence/…` branch. Delete it after the merge.
- Only comments from owners, members and collaborators reach Studio. Others, including bots, are ignored, because feedback becomes a request to Claude.
- A lost reply from GitHub locks the change until **Check again** confirms what happened.

## Add the button to a shop

`pnpm shop` runs Grove Market by itself on [port 4178](http://127.0.0.1:4178) with a **Suggest a change** button. Pick an element and Studio opens with it attached. If Studio already has a change open, it asks whether this belongs to it. Keep `pnpm dev` running next to it.

The button is [one Vite plugin](apps/server/suggest.ts). It works during development only and is never part of a build:

```ts
plugins: [vue(), suggestChange()]
```

It opens Studio for the project in studio.config.ts. It does not make Studio support another app by itself.

## While Claude works

- **See where.** A selected element glows as soon as you send the request. Without a selection Claude points at each place right before changing it, and the reply lists what it finished. Select something else in the meantime to add it: its marker says **Added**, or **Up next** during the checks. If the place is off screen, click the note at the bottom of the preview to go there. API-only and hidden changes show a note instead of a marker.
- **Add to the current change.** Keep typing while Claude edits. It reads your message after its current step. During the checks your message waits above the composer and runs as the next change once they pass. If a run fails or you cancel it, waiting messages stay there until you move them back to the composer.
- **Answer a question.** When a request is ambiguous Claude can offer 2 to 4 answers. Pick one or type your own. Nothing keeps running in the meantime, so a restart is safe. Plan does not ask questions this way.
- **Automatic fix.** If the independent checks fail after an edit, Claude gets the result and one attempt to fix it. The fix belongs to the same version. If it still fails, the diff stays available and approval stays blocked.
- **Cost.** The composer shows the total for the proposal and **History** shows each version. These are the figures Claude Code reports at API prices, including automatic fixes. With a subscription they are not an extra charge. Cancelled runs report no cost and are missing from the total.

## Plan and preview

**Plan** gives Claude a separate source snapshot with only Read, Glob and Grep. Use **Use plan in Build** to draft a request you can revise before sending. **Edit text** picks visible copy in the preview and prepares a replacement request. **Select** attaches an element as context for any other change. On phones switch between Assistant and Preview using the header. Search saved proposals from the project menu.

## Design system

Open **Design system** in the top bar. Older proposals stay on their original source. Start a new proposal to use the library. Try changing **Colors → Brand**. The gallery updates immediately. **Save changes** writes a local revision and runs the normal checks without a Claude request. **Reset** discards the unsaved settings. Saved changes can be reviewed and undone. A library change applies to the current proposal and reaches other new proposals when merged into main.

[The Grove library](apps/storefront/design-system) is part of the storefront source tree. Its [catalog](apps/storefront/design-system/design-system.json) contains the tokens, usage guidance, props and examples Claude receives in Plan and Build. **Usage** finds direct component tags in shop files. Aliases, dynamic references and indirect usage are outside this count.

- Ask the shop assistant to show the product age below the price. It can reuse UiBadge and compose other components. Shop requests cannot save changes inside the shared folder.
- To extend the library, open **Components → Edit library** and request a new variant. Only files under design-system/ may change in this mode. The agent can read the entire shop in either mode. The server checks changed files before committing. These are editing scopes, not separate user accounts.
- To add a component by hand, create a UiName.vue file, export it from index.ts, describe it in design-system.json and render it with a matching data-example attribute in Gallery.vue. The gallery runs inside the local development preview. To reuse this library in a compatible Vue shop, copy the folder, load its theme module once, and use its named exports. There is no remote package synchronization.

[Design checks](apps/server/design.ts) compare source patterns per file. New native equivalents of supported controls, inline styles, common literal colors, token overrides and pixel spacing trigger one Claude correction attempt. A remaining violation blocks the edit. Existing literals, including illustrations, are grandfathered. These checks are heuristic. Review the rendered result for consistency and contrast. Verification checks accessible names for visible buttons, textboxes and comboboxes and renders catalog examples.

Run `node tests/design-journey.ts` with a fresh library proposal active to test the manager. Add `--new --save` to create a proposal and test saving and undoing a brand change.

## Local API

[The storefront](apps/storefront/App.vue) fetches products from [the editable API](apps/storefront/api/index.ts). Try “Let shoppers filter by country and fetch only matching products from the server.” Turn on **Show developer details** in the project menu, then click **API** to inspect the last 30 requests in this preview, including their status and duration. Query strings and bodies are omitted.

The [middleware](apps/server/api.ts) passes each local /api/ request to a [worker](apps/server/api-worker.ts) in the sandbox. The handler receives a SQLite connection and the method, path and parsed JSON body. Use idempotent schema changes. The worker commits successful responses and rolls back failures. Each proposal gets its own .studio/data/<proposal>/app.sqlite. Try posting a review and refreshing. Verification uses temporary data. Undo restores code only. Saved reviews and schema changes remain in the proposal database.

This is a local learning environment. Outbound calls from the worker are blocked. A hosted shop needs a separately configured test integration with its service. The static storefront build alone cannot serve the API.

## Trace a request

1. [The picker](apps/server/inspector.js) is injected in development. It sends a short visible label, route, viewport, DOM path and Vue component filenames when available. It cannot grant permissions. [Studio](apps/studio/App.vue) checks the source frame, origin and generation.
2. [The coordinator](apps/server/main.ts) accepts validated commands, checks versions, persists receipts in SQLite and broadcasts authoritative snapshots. One active proposal is shared between tabs. A browser disconnect leaves work running.
3. [Claude](apps/server/claude.ts) runs in a source-only copy of the active revision. Restricted mode enables Read, Glob, Grep, Edit and Write. [Seven local MCP tools](apps/server/browser-tools.ts) provide a TypeScript check, Chromium inspection with an optional click, local API requests, removal of a single source file, a question to the user, a note about the place it is about to change and a description of the finished change for the developer. [The live preview](apps/server/locate.ts) tags elements with their source lines so [Studio can mark that place](apps/server/spots.js). Checks run without these tags. Each inspection opens a fresh browser. Claude has no shell or publishing tool. Prompts, source content Claude reads and requested preview screenshots go to the configured Claude service and count toward usage. Claude persists its conversation locally for follow-ups. Each run continues in a copy, and every version remembers its own.
4. [The preview](apps/server/preview.ts) runs Vite in a separate process with a macOS sandbox profile. Changes appear through HMR. [Source validation](apps/server/files.ts) checks file types, sizes, links and paths. [Git](apps/server/git.ts) copies the complete accepted tree into the proposal worktree, tracks additions, deletions and edits, then commits locally.
5. [Independent verification](apps/server/check.ts) extracts pinned revisions, checks TypeScript and opens both versions at 1440 and 390 pixels. The operator's project checks run outside the editable tree. Failed checks keep the diff available and block approval. Claude gets one automatic attempt at a fix. After that ask for another or undo. Passing checks alone cannot establish that every requested behavior was implemented.
6. State, working copies and screenshots are local under the ignored .studio folder. On an interrupted edit the last committed version is restored for preview. Previous working copies are preserved under live-…-previous-… for inspection. No interrupted prompt is automatically replayed. Keep the directory while its Git worktrees are registered.

## Scope

This version targets a trusted local Vue 3/Vite source tree in this Git checkout, with a tracked index.html and dependencies installed by the owner. Change project.source, name, suggestions and check in studio.config.ts for another compatible app. Start a new proposal after changing the base. Use a separate checkout and database for a different project. Studio uses its own Vite configuration. Repository build scripts, dependency installation, external service administration, arbitrary commands and binary assets are outside the agent's tool set. The current text limits are 250 files, 256 KB per file and 750 KB total.

Use synthetic data and trusted projects. The local process restrictions are defense in depth. This is not a hardened environment for hostile code, a public service or a multi-user security boundary. Existing design notes in [docs](docs/vision.md) describe research and future safeguards.

## Verification

```sh
pnpm check
pnpm test
pnpm run build
node tests/full-stack.ts
pnpm journey
pnpm journey:agent
pnpm journey:handoff
```

`pnpm journey:agent` starts its own Studio on port 4377 with [a scripted Claude](tests/fake-claude/claude). It covers messages during a run, questions, automatic fixes, undo, cancellation and cost without using tokens. Stop any Studio running in the same checkout first.

`pnpm journey:handoff` goes from the shop's button to an accepted PR, including developer feedback and a takeover. It uses the scripted Claude, a local repository as origin and [a fake GitHub CLI](tests/fake-github/gh), so nothing leaves your machine. Set STUDIO_PORT if 4377 is taken.

`pnpm journey` checks a running instance. Run `node tests/editor.ts` to open a fresh proposal and test mobile selection, text replacement, history and API logging. Add `--plan` for one read-only Claude request. With a running demo, `pnpm journey --live` starts a new proposal and spends two Claude requests. It covers duplicate submissions, selection, a new nested component, dismissal, reload, review, a follow-up and two undo operations. It never pushes. The publication test uses simulated Git and GitHub replies.
