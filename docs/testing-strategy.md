# Proof plan for Shop Studio

These are proposed tests. The [upstream runs](research/tests.md) cover Pi only.

## Build in this order

1. **Prove the revision boundary first.** Use a disposable Git repository, a scripted editor, one SQLite database and a local fake remote. Edit a beer card, freeze revision A, verify and approve it. Modify it to B. Prove an attempt to publish under A's approval creates no remote change. This needs no Claude tokens or polished UI.
2. **Prove restart behavior.** Kill the coordinator at deterministic barriers using a separate test process. Reopen the same store and workspace. Assert observed files, recorded receipts, process counts and remote calls. Include crash after remote success before local acknowledgment.
3. **Prove the user journey.** Run the real Vue storefront and studio with Playwright, two tabs and an editor fixture that streams output and writes actual files. Exercise selection, live reload, cancel, undo and fresh review. Check accessible names and screenshots on desktop and phone layouts.
4. **Replace only the editor adapter.** Use a manual local Claude run against synthetic data. Record observed stream variants without secrets. Confirm the adapter handles permission refusal and interruption. Keep CI deterministic with captured fixtures.
5. **Exercise publication last.** After verifying authority separation, use an explicitly authorized test repository for a draft PR. Confirm the diff and head match the approved commit. No automatic merge.

## Failure matrix

| Inject | Observable pass condition |
|---|---|
| Two tabs send the same request after reply loss | One receipt, one writer, both tabs converge |
| Same ID and different prompt | Conflict, original receipt preserved |
| Two different prompts against the same version | One wins, one explicit conflict |
| Database commit fails during submission | No launched child, no accepted receipt |
| Tab closes or a slow client fills its queue | Active edit continues, next snapshot is correct |
| Split multibyte stream, stderr noise, malformed final line | No invented success, useful failure and preserved edits |
| Cancel while starting, then late success | No surviving writer, no stale transition |
| Old iframe posts after navigation or another origin sends a command | Selection rejected, zero agent calls |
| Candidate A's check finishes after B starts | A cannot authorize B |
| Missing file in review, unexpected symlink or changed trusted check | Approval blocked with a specific explanation |
| Existing worktree contains unknown edits | No deletion and original checkout remains unchanged |
| Target branch advances or remote head diverges | Publication pauses and no remote overwrite occurs |
| Push or draft succeeds but response vanishes | Reconcile existing result, no duplicate write |
| Older or newer database opens | Migrate the older fixture, refuse unsupported newer data without erasing it |

## Product acceptance

Use fixture-defined labels for qualifying products. Test beer, a discounted alcoholic product, a non-alcoholic alternative and missing classification in category and search views. Check add-to-cart behavior and unchanged checkout rules. Verify no horizontal overflow or clipped price at 390 and 1440 CSS pixels. Show the difference between observed and untested routes. A skipped check is never displayed as passing.
