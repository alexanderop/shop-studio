# Investigation record

Pi revision `dadd95045c6902b9c05c4f19a0e35bd7c788c553`, macOS, 21 December 2026. Node 26.15.1 for build and tests. The initial dependency install used the shell's Node 22.22.3 and warned about engine requirements. The checkout had no tracked changes after the build.

| Selected upstream suites | Files | Passed |
|---|---:|---:|
| Chord remote objects, WebSocket, migrations and outbox | 11 | 547 |
| Chord isolated relay and hold | 2 | 208 |
| Durable recovery and submission | 6 | 97 |
| Roam access, sessions, workers, apply, selection and Git parsing | 10 | 163 |
| Roam review and Git backend | 5 | 29 |
| **Total, excluding duplicate runs** | **34** | **1,044** |

All final selections passed. The first run of Durable and Roam could not load unbuilt Pi AI exports. The first build mixed macOS /var and /private/var paths and failed on duplicate branded types. Building from the physical path fixed it. Chord passed twice. The isolated config was run separately because the default excludes those two files.

## Reproduction

Use a fresh checkout of [this commit](https://github.com/earendil-works/pi/commit/dadd95045c6902b9c05c4f19a0e35bd7c788c553), Node 26.15.1, and a shell with brace expansion. Begin at the repository root. Hydration uses the upstream model data task.

```sh
cd "$(pwd -P)"
npm ci --ignore-scripts
npm run hydrate:model-data
npm run build
(
  cd packages/chord
  ../../node_modules/.bin/vitest run --reporter=verbose test/remote \
    test/store/table-migration.test.ts test/store/outbox.test.ts \
    test/link/websocket.test.ts
  ../../node_modules/.bin/vitest run --config vitest.isolated.config.ts \
    test/remote/{relay,hold}.test.ts
)
(
  cd packages/durable
  ../../node_modules/.bin/vitest run \
    test/harness-{generation-recovery,nested-tools-restart,restart-failure,submit-in-commit,tasks-recovery,tools-recovery}.test.ts
)
(
  cd apps/roam
  npm test -- test/access.test.ts test/admit-by-session-access.test.ts \
    plugins/runner/test/{worker,runner}.test.ts plugins/sessions/test/chat.test.ts \
    plugins/git/test/git-parse.test.ts plugins/sessions/test/agent-conversation.test.ts \
    plugins/runner/test/runner-e2e.test.ts test/applying.test.ts test/selection-store.test.ts
  npm test -- plugins/vcs/test/{anchors,patch,load}.test.ts \
    plugins/git/test/backend.test.ts plugins/vcs/test/vcs-object.test.ts
)
```

These runs exercise selected Pi code including worker processes and temporary Git repositories. They do not prove the full product, browser experience, Radius service, Claude CLI integration or any Shop Studio behavior. No live agent prompt, remote push or PR was part of this investigation.

## Captured runner summaries

Timing and result lines from the local runs, with terminal colors removed.

```text
Chord
Test Files  11 passed (11)
Tests  547 passed (547)
Duration  61.05s (transform 6.64s, setup 8.09s, import 937ms, tests 62.84s, environment 0ms)
Chord isolated
Test Files  2 passed (2)
Tests  208 passed (208)
Duration  3.71s (transform 1.69s, setup 38ms, import 2.07s, tests 3.19s, environment 0ms)
Durable
Test Files  6 passed (6)
Tests  97 passed (97)
Duration  2.77s (transform 3.69s, setup 1.81s, import 2.93s, tests 3.83s, environment 0ms)
Roam
✔ plugins/git/test/git-parse.test.ts (0.5 s)
✔ test/access.test.ts (0.2 s)
✔ plugins/sessions/test/chat.test.ts (1.6 s)
✔ test/admit-by-session-access.test.ts (1.0 s)
✔ plugins/runner/test/worker.test.ts (2.7 s)
✔ test/applying.test.ts (2.0 s)
✔ test/selection-store.test.ts (2.3 s)
✔ plugins/sessions/test/agent-conversation.test.ts (4.7 s)
✔ plugins/runner/test/runner-e2e.test.ts.slow (9.5 s)
✔ plugins/runner/test/runner.test.ts (9.6 s)
✔ plugins/runner/test/runner.test.ts.slow (11.7 s)
✔ plugins/runner/test/runner-e2e.test.ts (14.0 s)
ℹ tests 163
ℹ pass 163
ℹ fail 0
ℹ cancelled 0
ℹ todo 0
ℹ jobs failed 0
Roam reviews
✔ plugins/vcs/test/patch.test.ts (0.1 s)
✔ plugins/vcs/test/anchors.test.ts (0.2 s)
✔ plugins/vcs/test/load.test.ts (0.8 s)
✔ plugins/git/test/backend.test.ts (1.6 s)
✔ plugins/vcs/test/vcs-object.test.ts (5.8 s)
ℹ tests 29
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ todo 0
ℹ jobs failed 0
```
