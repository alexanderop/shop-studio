# Shop Studio

A local learning project for proposing changes to Grove Market's Vue product cards. The studio controls the edit, preview and review lifecycle. Claude Code chooses a validated layout. The application writes real Vue source into a proposal worktree.

## Try it

Use the main checkout with Node 26.15.1, pnpm 12, Git with a local author configured and the signed-in Claude CLI. Tested on macOS with Claude Code 2.1.346. Run from this directory.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm dev
```

Open [the studio](http://127.0.0.1:4177). Click **Select**, then click Helles Lager. Choose **Add an age warning** and send it. The selected product provides context for a shared card change. Watch the preview and open **Activity** for progress. Check the beer, alcohol-free alternative, discounted wine and cart. The catalog labels are synthetic demo data.

**Review changes** shows the Git diff and captured before/after pages at two sizes. **Apply changes** records local approval of the tested commit. It never merges into main. Undo creates a restoring commit and invalidates the approval. Use the project menu to switch proposals or the plus button to start from the current local main. Only one proposal is active across tabs.

## What's implemented

- [Domain rules](packages/core/proposal.ts) and [Vue generator](packages/core/card.ts). You can remove or restore favorites across the catalog. Editable fields include age, origin, brand, volume, name and price, with ordering and style controls. Unrestricted site editing and runtime plugins are out of scope.
- [CLI adapter](apps/server/claude.ts). Each request uses a fresh tool-free Claude invocation with current layout and selected item. Your prompt and that context go to Claude and count against your plan. Chat history stays in the local database. No subscription tokens are read by Studio.
- [Coordinator](apps/server/main.ts). Validated commands, durable request receipts, one active proposal, WebSocket updates and recovery after interruption. Progress is reported at milestones. A disconnected browser can reconnect.
- [Git adapter](apps/server/git.ts) and [checks](apps/server/check.ts). Local worktrees, pinned revision screenshots and Chromium checks. The editable preview uses Vite HMR. The studio itself is built at startup. Restart after changing studio code.
- [Research and intended architecture](docs/vision.md). These notes include future safeguards beyond this prototype.

## Publishing and limits

GitHub publication is optional. It requires a matching GitHub origin and authenticated gh CLI. Remote main must match the proposal base. Configure the destination before approving. Only **Create draft PR** requests a push and draft. A lost response triggers reconciliation on a subsequent check. If the result stays uncertain, inspect the remote before continuing. Publication was tested with simulated Git and GitHub responses only.

Keep this prototype on loopback with the trusted demo repository. Git worktrees and local previews share the owner's machine and are not sandboxes. No multi-user access, remote hosting or support for arbitrary repositories. The studio stores prompts, screenshots, SQLite data and worktrees under the ignored .studio directory. Don't delete this directory while worktrees are registered. Unknown changes are preserved and block further edits. Inspect them on disk or create a fresh proposal.

## Checks

```sh
pnpm check
pnpm test
pnpm run build
pnpm journey
```

The last command checks the running app. Pass the flag below to create a fresh local test proposal, spend one Claude request, exercise duplicate submissions, check the change, approve locally and undo. It never publishes.

```sh
pnpm journey --live
```
