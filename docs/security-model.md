# Trust model for the first local prototype

The first target is a known demonstration shop on the owner's Mac. A Git worktree separates ordinary edits. It shares repository metadata and host access. If the agent, build or dependency can invoke arbitrary host commands as the owner, it may bypass application-level controls. Do not promise isolation from hostile code.

| Actor | Allowed through Studio | Denied through Studio |
|---|---|---|
| Signed-in local owner | Select, prompt, cancel, inspect, approve, request publication | Silent deployment or automatic merge |
| Storefront frame | Report a selection and preview readiness | File paths as authority, shell, approval, credentials |
| Agent | Inspect and edit scoped shop sources through permitted tools | Studio policy edits, publication, credential retrieval |
| Verifier | Read candidate and write evidence in a disposable environment | Alter approved revision or use publishing credentials |
| Publisher | Read approved metadata and submit exact commit to approved destination | Arbitrary branches or revisions supplied by the browser |

## Controls to demonstrate before using real repositories

- Bind locally. Validate Host and Origin on HTTP and WebSocket entry, require a per-launch owner session and protect mutating requests against cross-site submission. Keep preview content on a separate origin with no studio credential. Cookies can span ports. Do not rely on port separation alone.
- Check message source, exact origin, frame generation and schema. Resolve IDs from a trusted manifest. A valid selection is still untrusted context. Exclude customer data, cookies and secrets from prompts, logs and images.
- Preserve Claude's permission checks. Use a minimal environment, a known executable and a restricted tool set. Keep publishing credentials outside agent and build environments. Removing environment variables alone cannot protect credentials available in the same user's home directory or keychain. Disable real publishing until that boundary is demonstrated.
- Restrict edits to allowed source paths. Resolve symlinks, reject traversal, inspect untracked and staged files, renames, file modes, lockfiles, hooks and configuration. Block unsupported binaries, submodules, unknown scripts or incomplete reviews. Use trusted Git configuration and bounded read commands.
- Run the preview and checks as executable code. For unfamiliar repositories require an isolated runtime with constrained mounts, credentials, networking and resources. Keep trusted checks outside the writable shop. A changed assertion cannot establish its own correctness.
- Use synthetic catalog fixtures. A UI label does not enforce purchase eligibility. Keep checkout policy out of scope and surface missing or contradictory classification data.

Until these controls have tests, use a disposable shop and a local fake remote. The local subscription is for the owner's use. Shared access would require a separate identity, entitlement and isolation design.
