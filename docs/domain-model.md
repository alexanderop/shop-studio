# What survives a restart?

| Record | Durable identity and facts | Lifetime |
|---|---|---|
| Workspace | Local ID, canonical trusted root, allowed remote and target branch | Until explicitly disconnected |
| Proposal | Workspace, base commit, branch, version, current candidate, state | Across prompts, previews and restarts |
| Run | Proposal, generation, prompt, starting revision, launch intent, optional CLI session ID, status | One attempt, including cancellations |
| Environment | Proposal, managed path, branch, ownership marker, generation | Reusable until explicit cleanup |
| Selection | Preview generation, source ID, route, instance, scope | Expires on rebuild or navigation |
| Candidate | Immutable commit, tree, parent, base, change manifest | A new candidate per revision |
| Verification | Candidate, check suite version, environment, fixtures, statuses, evidence references | Retained with candidate |
| Approval | Actor, candidate, base, verification, destination, time | Historical record, validity derived |
| Publication | Approval ID, branch, expected head, steps, remote observations, PR URL | One per proposal, updated by later sends |
| Review | State of the pull request and unanswered feedback from trusted authors | Read again from GitHub, handled feedback is kept |
| Receipt | Actor, proposal, request ID, payload identity, outcome | At least as long as the proposal may be retried |

Store recovery fields and command receipts in SQLite. Git owns file contents. Screenshots and bounded logs live in a private artifact directory outside the storefront, with references in SQLite. A missing required artifact invalidates readiness. Ports, process handles and subscriptions are ephemeral. Never infer ownership solely from a saved PID.

## Rules enforced inside transactions

- A unique constraint prevents concurrent editing runs per proposal. A separate coordinator lock prevents duplicate supervisors. Each new run advances a generation. Every completion must match the current run and generation.
- Version checks serialize proposal changes. Transient output has a separate sequence so progress never makes an approval command stale by itself.
- Verification belongs to a specific candidate and inputs. A failed, missing or incomplete required check blocks approval. Only an explicit owner action may approve. Changed target, base, code or required evidence invalidates that decision.
- Publication freezes proposal edits until resolved. Afterwards the requester may keep editing and send updates to the same pull request. Editing ends when a developer pushes, merges or closes it. Continue in a new proposal then.
- Version the database from its first schema. Migrate before starting workers, back up before incompatible changes and refuse newer unknown data. Never erase a store to repair a migration failure.
