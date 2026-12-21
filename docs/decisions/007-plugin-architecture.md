# 007 · Static feature modules first

Proposed. Separate shared schemas, server capabilities, UI and optional agent tools. Register only trusted modules at build time. Keep generated storefront code outside the coordinator.

Runtime discovery makes external integrations easier but requires trust policy, version negotiation and reload recovery. Extract a plugin API when a second independent storefront adapter exposes a stable seam. Verify a generated file cannot register new studio privileges.

Next · [Proof plan](../testing-strategy.md)
