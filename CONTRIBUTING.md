# Contributing to Continuous · 研序

Thank you for your interest in contributing to **Continuous · 研序**!

Whether you want to add an adapter for another local AI CLI (such as Gemini CLI, OpenCode, Aider, or Cursor CLI), improve localization across our 10 supported languages, contribute curated Skills/Harness workflows, or fix a bug — we welcome pull requests of all sizes.

## Core Principles

1. **100% Local-First & Zero Credential Scraping** — Never read or proxy user API keys, browser cookies, or auth tokens. Always delegate to official local CLI processes.
2. **Fail-Closed Safety** — Never silently create blank chats on resume failure, never silently overwrite manual user edits during Git Worktree merge or rollback, and keep `Review` mode strictly read-only.
3. **Zero Personal Data in Commits** — Never commit `data/`, local SQLite files, personal chat logs, or machine-specific paths.

## Local Development Setup

```bash
git clone https://github.com/li-zijun/continuous-xuyan.git
cd continuous-xuyan

# Backend virtualenv (Python 3.11+)
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -r requirements-test.txt

# Run backend unit tests
.venv/bin/python -m unittest discover -s tests -v

# Frontend typecheck & build (Node 20+ / pnpm 10)
cd web
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit
pnpm build
```

## Adding a New Local AI CLI Adapter

Want Continuous 研序 to support another local CLI? Follow the Claude Code adapter pattern:

1. **Runtime & Streaming** (`backend/agents.py`): Add binary discovery, non-interactive streaming execution, native session resume flag (fail-closed if resume fails), dynamic/fallback reasoning effort tiers, and Doctor health check.
2. **Read-Only Local History** (`backend/<cli>_history.py` + `backend/transfer.py`): Add read-only listing, search, and detail parsing so users can continue existing sessions in place or inject context into another existing chat.
3. **UI Brand & Controls** (`web/src/Workspace.tsx`, `web/src/History.tsx`, `web/src/Doctor.tsx`, `web/src/effort.ts`): Add icon badge, source tab, Doctor card, and effort labels.
4. **Tests** (`tests/test_history_and_sharing.py`): Add unit tests covering history listing, streaming, and fail-closed resume behavior (without requiring real network calls).

## Pull Request Checklist

- [ ] Backend tests pass: `.venv/bin/python -m unittest discover -s tests -v`
- [ ] Frontend builds cleanly: `cd web && pnpm exec tsc --noEmit && pnpm build`
- [ ] Shell scripts pass syntax check: `bash -n install.sh start.sh launcher/build.sh launcher/make-dmg.sh`
- [ ] No private paths, chat logs, or credentials included in the diff
