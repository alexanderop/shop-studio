# 003 · Versioned snapshots

Proposed. Authenticated commands return receipts. WebSocket subscribers get authoritative snapshots and bounded progress. On loss, resubscribe and read the current state.

This sends more bytes than Chord's member subscriptions but avoids a distributed object runtime. Keep logs paginated. Revisit deltas only after measuring snapshot size and update rate. Test missing and reordered messages.

Next · [Agent execution](004-agent-execution.md)
