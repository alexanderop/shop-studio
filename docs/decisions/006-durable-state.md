# 006 · Persist decisions before effects

Proposed. Commit the receipt, state transition and intent in one transaction. Reconcile publication using the approved commit and remote identity. Retain the audit trail without reconstructing the product from every streamed token.

This requires explicit uncertain states. A blind retry queue risks duplicate external effects. Revisit a dedicated workflow engine if the number of independent long-running operations grows. Kill after remote success and before the local acknowledgment.

Next · [Extension model](007-plugin-architecture.md)
