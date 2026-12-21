# Shop Studio

A local workspace for editing a real Vue application with Claude Code. The included project is Grove Market. The editor knows about source files, rendered elements, revisions and checks. Project-specific suggestions and acceptance tests live in [the trusted project configuration](studio.config.ts).

## Start

Use the main checkout on macOS with Git, Node 26.15.1, pnpm 12, sandbox-exec and a signed-in Claude CLI supporting restricted mode. Tested with Claude Code 2.1.346.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm dev
```

Open [Shop Studio](http://127.0.0.1:4177). Click **Select** and choose any visible element or describe a change directly. For example, ask for a dismissible welcome notice in a new Vue component. Use **Activity** to follow reads, edits and checks. Ask for a follow-up such as “Make it remember when I dismiss it.” Use **Review changes** to compare screenshots, read the full diff and approve that revision. Use **Undo** and **Redo** above the composer to step through changes, even after reloading. **History** shows saved versions and any available desktop and mobile screenshots. Select a version and click **Restore this version**. Undo can reverse that restore. Editing after an undo clears Redo, while the earlier versions stay in History.

Restoring code resets Claude's session and clears approval. The proposal database stays as it is. Restoring an older backend may require a compatible database schema.

**Apply changes** records approval in this proposal. It leaves main alone. **Create draft PR** is a separate action requiring a GitHub origin, gh authentication and matching remote main. A lost create response enters reconciliation. No merge or deploy. A change to a proposal invalidates previous verification and approval. Opening an older proposal may require running the new checks again.

## Plan and preview

**Plan** gives Claude a separate source snapshot with only Read, Glob and Grep. Use **Use plan in Build** to draft a request you can revise before sending. **Edit text** picks visible copy in the preview and prepares a replacement request. **Select** attaches an element as context for any other change. On phones switch between Assistant and Preview using the header. Search saved proposals from the project menu.

## Local API

[The storefront](apps/storefront/App.vue) fetches products from [the editable API](apps/storefront/api/index.ts). Try “Let shoppers filter by country and fetch only matching products from the server.” Click **API** to inspect the last 30 requests in this preview, including their status and duration. Query strings and bodies are omitted.

The [middleware](apps/server/api.ts) passes each local /api/ request to a [worker](apps/server/api-worker.ts) in the sandbox. The handler receives a SQLite connection and the method, path and parsed JSON body. Use idempotent schema changes. The worker commits successful responses and rolls back failures. Each proposal gets its own .studio/data/<proposal>/app.sqlite. Try posting a review and refreshing. Verification uses temporary data. Undo restores code only. Saved reviews and schema changes remain in the proposal database.

This is a local learning environment. Outbound calls from the worker are blocked. A hosted shop needs a separately configured test integration with its service. The static storefront build alone cannot serve the API.

## Trace a request

1. [The picker](apps/server/inspector.js) is injected in development. It sends a short visible label, route, viewport, DOM path and Vue component filenames when available. It cannot grant permissions. [Studio](apps/studio/App.vue) checks the source frame, origin and generation.
2. [The coordinator](apps/server/main.ts) accepts validated commands, checks versions, persists receipts in SQLite and broadcasts authoritative snapshots. One active proposal is shared between tabs. A browser disconnect leaves work running.
3. [Claude](apps/server/claude.ts) runs in a source-only copy of the active revision. Restricted mode enables Read, Glob, Grep, Edit and Write. [Four local MCP tools](apps/server/browser-tools.ts) provide a TypeScript check, Chromium inspection with an optional click, local API requests and removal of a single source file. Each inspection opens a fresh browser. Claude has no shell or publishing tool. Prompts, source content Claude reads and requested preview screenshots go to the configured Claude service and count toward usage. Claude persists its conversation locally for follow-ups.
4. [The preview](apps/server/preview.ts) runs Vite in a separate process with a macOS sandbox profile. Changes appear through HMR. [Source validation](apps/server/files.ts) checks file types, sizes, links and paths. [Git](apps/server/git.ts) copies the complete accepted tree into the proposal worktree, tracks additions, deletions and edits, then commits locally.
5. [Independent verification](apps/server/check.ts) extracts pinned revisions, checks TypeScript and opens both versions at 1440 and 390 pixels. The operator's project checks run outside the editable tree. Failed checks keep the diff available and block approval. Ask Claude to fix the issue or undo. Passing checks alone cannot establish that every requested behavior was implemented.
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
```

The last command checks a running instance. Run `node tests/editor.ts` to open a fresh proposal and test mobile selection, text replacement, history and API logging. Add `--plan` for one read-only Claude request. With a running demo, `pnpm journey --live` starts a new proposal and spends two Claude requests. It covers duplicate submissions, selection, a new nested component, dismissal, reload, review, local approval, a follow-up and two undo operations. It never pushes. The publication test uses simulated Git and GitHub replies.
