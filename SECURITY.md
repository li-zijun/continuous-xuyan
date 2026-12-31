# Security Policy

## Local-First Security Architecture

**Continuous · 研序** is designed exclusively as a single-user local workbench:

- **Loopback Only**: The FastAPI backend binds strictly to `127.0.0.1` and validates `Host`, `Origin`, and random `HttpOnly` session cookies on HTTP and WebSocket endpoints.
- **No Credential Handling**: Continuous 研序 never extracts, stores, or transmits API keys, OAuth tokens, or browser cookies. All model execution is delegated to official local CLIs (`codex`, `agy`, `claude`) running under the user's own account.
- **Write Guardrails**:
  - `Read-only` and `Harness Review` modes block all disk writes.
  - Multi-pane repository edits isolate each assistant in a verified Git Worktree belonging to the same repository.
  - Worktree merges and 1-click rollbacks perform base/current content hash checks before modifying files so manual edits are never silently overwritten.
- **Zero Telemetry**: No analytics, crash uploads, or external relay servers are contacted.

## Reporting a Vulnerability

If you discover a security vulnerability (such as path traversal, origin/CSRF bypass, command injection, or unintended file write in read-only mode):

1. **Please do NOT open a public GitHub issue** with exploit details.
2. Use GitHub's private **Security Advisories** feature (`Security → Advisories → Report a vulnerability`) on `li-zijun/continuous-xuyan`.
3. Include reproduction steps, affected file/version, and impact. We will acknowledge reports promptly and coordinate a fix before public disclosure.
