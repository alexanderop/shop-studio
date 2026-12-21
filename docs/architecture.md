# Proposed architecture

**The unit of work is a proposal.** The model, the live preview and the browser tabs can all disappear while the proposal survives. The most important output is a reviewable revision with evidence.

    Studio tab ── commands and snapshots ── Local coordinator ── SQLite
         │                                      │
         │ selection hints                      ├── Claude CLI → editable worktree
         │                                      ├── preview manager → Vite
    Storefront frame ← preview origin           ├── verifier → clean candidate copy
                                                └── publisher → approved Git ref and draft PR

## Boundaries

| Owner | Owns | Must never decide |
|---|---|---|
| Vue studio | Draft text, selection highlight, viewport, last snapshot | Whether a run passed or may publish |
| Coordinator | Authenticated commands, transitions, transactions, command receipts, process scopes | Product classification rules |
| Storefront | Product rendering and existing catalog logic | Agent launch, Git operations or approvals |
| Claude adapter | CLI process, typed stream translation, session reference, exit | Whether observed files are verified |
| Verifier | Clean checkout of pinned commit, fixture runs and evidence | Human approval |
| Publisher | Destination checks, remote branch, PR reconciliation | Which working files to include |

Use a pure TypeScript domain with explicit state transitions. The application orchestrates ports for storage, process execution, version control, preview, checks and publication. Concrete Node and Effect adapters implement these ports. Vue consumes versioned public contracts. Keep the storefront outside the studio dependency graph except for a small development inspector. Only the coordinator writes the database. Start as modules in one server, with separate child processes for commands that must have their own lifecycle.

## From selection to evidence

The development build maps Vue source locations to opaque component IDs in a server-owned manifest. A click supplies an ID, route, fixture ID, frame generation and viewport. Resolve the ID against that preview's manifest. Show the difference between selecting one card instance and editing the shared component. Reject ambiguous mappings or ask the owner to select again after a rebuild. No arbitrary path or HTML from the frame becomes a command.

Each accepted prompt begins from an identified baseline. Live HMR is useful feedback, but the page may contain stale state or unsaved data. After the writer stops, inspect the complete change set and create a local candidate commit with a known parent. Rebuild a fresh review preview from that commit with the same fixture inputs as the baseline. Display both the candidate identity and verified scenarios. A second prompt invalidates approval immediately.

## Sync protocol

The studio issues authenticated local commands over HTTP. A WebSocket carries updates. Each command includes a unique request ID, proposal ID, expected version and validated payload. The server derives the actor. For a known ID, check the actor and payload first and return the stored result before checking a now-stale version. Reject ID reuse with a different payload. For a new ID, check permission, compare version and commit state, receipt and any work intent together.

Subscribe before reading the initial snapshot and buffer newer notifications during the read. Send the snapshot with its version, then only newer state. Ignore duplicates. On a gap or reconnect fetch a fresh snapshot including active run and pending publication. A slow reader gets resynchronized instead of retaining an unbounded queue. Stream transient progress separately by run and sequence. A dropped token never changes business state.

## Where to simplify Pi

Take the contract, ownership and recovery ideas. Use ordinary commands, snapshots and three explicit actor roles. Defer distributed object references, dynamic plugins, per-session databases, custom agent scheduling and network tunnels. See the [decision records](decisions/001-local-first.md) for alternatives and revisit conditions.
