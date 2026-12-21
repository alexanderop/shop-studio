# Commands, cancellation and crash recovery

## Normal path

| Current state | Trigger and guard | Next state and durable effect |
|---|---|---|
| Draft | Prepare with trusted root and base | Preparing, reserve managed path and branch |
| Preparing | Ownership and preview readiness confirmed | Ready, attach environment |
| Ready or Review or Approved | Submit with matching version | Editing, invalidate prior acceptance and reserve run |
| Editing | Current writer exits successfully with inspectable changes | Verifying, pin local commit and schedule checks |
| Editing | No changes | Ready, record empty result |
| Verifying | Results recorded | Review, display failures too |
| Review | Owner sends the complete passing revision to the shown repository | Publishing, bind approval to candidate and evidence, freeze and persist destination and intent |
| Publishing | Preflight fails before any write | Review, nothing was sent |
| Publishing | Remote head and draft PR confirmed | Published, persist URL and head |
| Published | Owner edits or answers feedback while the remote head is still ours | Editing, later sends add commits to the same PR |
| Any with a PR | A developer pushed, merged or closed it | Published, no further edits |
| Any editable state | Discard with no active worker or publication | Archived, retain audit trail and clean only owned resources |

Track preview health separately. A broken frame does not mean the writing process has ended. A cancelled edit moves through Stopping until the child and descendants exit. Keep partial edits in Needs review. A failed preparation can retry after reconciling its path. A failed verification can rerun against the same commit. A failed or uncertain publication stays locked until reconciliation.

## What to do when something dies

1. Open and migrate the store under a single coordinator lock. Rebuild the recovery list from durable intents. Check ownership before touching files or processes. If an old writer might still be alive, block replacement until its exit is established.
2. An unclaimed queued run can start. Once launch intent is committed, a crash may have happened either side of spawning Claude. Mark uncertain runs interrupted, show the diff and offer explicit continuation. Never automatically resubmit a prompt. A CLI session ID restores context only.
3. Recreate an unavailable preview with a new generation. Reject messages from the old frame. Cap restarts and surface a manual retry. Recheck idle status on timeout. Closing the final tab does not cancel editing.
4. A verifier may repeat read-only checks in a fresh disposable copy. Invalidate results if its source or fixture identity differs. Only accept matching completions. A late successful exit after cancellation cannot mark the candidate verified.
5. Undo selects a prior recorded snapshot for a new iteration, retains the displaced work and invalidates approval. Never clean the owner's checkout. Preserve unknown edits and ask for resolution when ownership is unclear.

## Publication is a separate workflow

Consider a network timeout after the remote creates a draft PR. The local process cannot tell from its timeout whether the request succeeded.

- Persist the intended remote, source branch, target, approved commit, expected previous remote state and a unique proposal marker before any network write. Revalidate the target base, absence of unreviewed changes and the exact checks. Never stage the current directory during publication.
- Push only the approved commit to the reserved proposal branch, with a conditional update matching the expected remote state. If the branch already points to that commit, record success. If it points elsewhere, stop. Never overwrite another writer.
- Query the host for matching PRs, including closed ones, by repository, head branch, target and proposal marker. Verify the actual head commit. Adopt a matching open draft. Surface closed, merged or conflicting matches for human resolution.
- When no prior creation was attempted, record creation intent and request one draft. On timeout, retry reads with backoff. An ambiguous create stays unresolved until the result is known or the owner explicitly resolves it. An empty list immediately after a timeout is insufficient proof of absence.
- Recheck remote state before reporting success. If the target advanced during the remote operation, show the draft as needing fresh review. Local and remote writes cannot share a transaction. Never claim exactly-once delivery.

## Stream and process details

Spawn an argument vector in the approved directory with bounded output. Parse complete newline-delimited records across arbitrary byte chunks. Keep stderr separate. Validate records before use. Unknown event types may be logged in redacted form. A truncated final result, CLI error result, nonzero exit or missing completion prevents automatic success. Drain both pipes, close stdin, and own timeouts, graceful cancellation and escalation in the process scope. Deleting a proposal must wait for cleanup or report what remains.
