# 004 · CLI as a supervised child

Proposed. Invoke the owner's installed Claude Code CLI per turn and store its session reference separately. A narrow adapter maps validated events to progress. A coordinator scope owns cancellation and cleanup.

Building a model loop would expose finer checkpoints but change the learning goal and authentication design. With the CLI, partial effects require inspection. Kill a run after a write and ensure no automatic replay.

Next · [Worktrees](005-worktree-isolation.md)
