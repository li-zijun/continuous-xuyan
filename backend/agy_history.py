"""Read-only Antigravity history picker. Never touches credentials or triggers model calls."""

import asyncio
import datetime
import json
import re
import sqlite3
from pathlib import Path
from urllib.parse import unquote, urlparse

from .storage import clean

DEFAULT_ROOTS = (
    Path.home() / ".gemini" / "antigravity",
    Path.home() / ".gemini" / "antigravity-cli",
)

_PAGE = 24
_MAX_TEXT = 16_000
_MAX_TOTAL = 96_000
_MAX_MESSAGES = 80
_MAX_ARTIFACT_BYTES = 200_000
_ID = re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", re.I)
_TAG_BLOCK = re.compile(
    r"<(SYSTEM_MESSAGE|ADDITIONAL_METADATA|EPHEMERAL_MESSAGE|environment_context|system-reminder)"
    r"(?:\s+[^>]*)?>.*?(?:</\1\s*>|\Z)",
    re.S | re.I,
)
_USER_WRAP = re.compile(r"</?USER_REQUEST\s*>", re.I)
_INTERNAL_TREE = re.compile(
    r"(?:/AutoResearch/data/[^/]+/trees/|/(?:private/)?var/folders/.+/trees/|/work/check\.[^/]+/)",
    re.I,
)


def _parse_ts(value) -> int:
    if isinstance(value, (int, float)):
        return int(value) if value > 946_684_800 else 0
    if not isinstance(value, str) or not value.strip():
        return 0
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        ts = int(datetime.datetime.fromisoformat(text).timestamp())
        return ts if ts > 946_684_800 else 0
    except ValueError:
        return 0


def _decode_uri(uri: str) -> str:
    if not isinstance(uri, str) or not uri.strip():
        return ""
    if uri.startswith("file://"):
        parsed = urlparse(uri)
        return unquote(parsed.path or "")
    return uri.strip()


def _extract_workspace(raw_uris: str) -> tuple[str, bool]:
    """Return (resolved existing local directory or '', is_internal_temp_worktree)."""
    if not isinstance(raw_uris, str) or not raw_uris.strip():
        return "", False
    try:
        items = json.loads(raw_uris)
    except ValueError:
        items = [raw_uris]
    if not isinstance(items, list):
        return "", False
    paths = [p for u in items if (p := _decode_uri(u))]
    if paths and all(_INTERNAL_TREE.search(p) for p in paths):
        return "", True
    for raw in paths:
        if _INTERNAL_TREE.search(raw):
            continue
        try:
            candidate = Path(raw).expanduser()
            if candidate.is_dir():
                return clean(str(candidate.resolve())), False
        except OSError:
            continue
    return "", False


_FILES_HEADER = re.compile(
    r"\A\s*#+\s*Files\s+(?:mentioned|pasted|attached)\s+by\s+the\s+user\s*:.*?(?:^|\n)##+\s*(?:My\s+request|User\s+request|Request)\s*:\s*",
    re.S | re.I,
)
_CODE_FENCE = re.compile(r"```[\s\S]*?```", re.M)


def _clean_user_text(value) -> str:
    if not isinstance(value, str):
        return ""
    text = _TAG_BLOCK.sub("", value)
    text = _USER_WRAP.sub("", text).strip()
    text = _FILES_HEADER.sub("", text).strip()
    return clean(text)


def _clean_title(title, preview) -> str:
    for raw in (title, preview):
        text = _clean_user_text(raw)
        if not text:
            continue
        text = _CODE_FENCE.sub(" ", text)
        for ln in text.splitlines():
            s = re.sub(r"^\s*(?:#+\s*|[-*>]\s*)+", "", ln).strip()
            if not s or re.fullmatch(r"[-=*_`~]{3,}", s):
                continue
            if s.lower().startswith(("files pasted by the user", "files mentioned by the user")):
                continue
            collapsed = " ".join(s.split())
            if collapsed:
                return collapsed[:120]
    return "未命名的 Antigravity 任务"


def _connect_ro(db_path: Path):
    if not db_path.is_file():
        return None
    try:
        return sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=2.0)
    except sqlite3.Error:
        return None


def _scan_index(roots=None) -> list[tuple[dict, Path]]:
    roots = tuple(Path(r) for r in (roots if roots is not None else DEFAULT_ROOTS))
    by_id: dict[str, tuple[dict, Path]] = {}
    for root in roots:
        conn = _connect_ro(root / "conversation_summaries.db")
        if conn is None:
            continue
        try:
            cols = {
                row[1]
                for row in conn.execute("PRAGMA table_info(conversation_summaries)")
            }
            if "conversation_id" not in cols:
                continue
            select_cols = [
                "conversation_id",
                "title" if "title" in cols else "''",
                "preview" if "preview" in cols else "''",
                "last_modified_time" if "last_modified_time" in cols else "''",
                "workspace_uris" if "workspace_uris" in cols else "''",
                "non_top_level" if "non_top_level" in cols else "0",
                "parent_conversation_id" if "parent_conversation_id" in cols else "''",
            ]
            sql = f"SELECT {', '.join(select_cols)} FROM conversation_summaries"
            for row in conn.execute(sql):
                cid, title, preview, modified, uris, non_top, parent_id = row
                if not isinstance(cid, str) or not _ID.fullmatch(cid):
                    continue
                if non_top or (isinstance(parent_id, str) and parent_id.strip()):
                    continue
                cwd, is_internal = _extract_workspace(uris)
                if is_internal:
                    continue
                updated = _parse_ts(modified)
                entry = {
                    "id": cid,
                    "title": _clean_title(title, preview),
                    "cwd": cwd,
                    "updated": updated,
                    "source": "antigravity",
                    "kind": "session",
                    "app_dir": root.name,
                    "native_resumable": root.name == "antigravity-cli",
                }
                existing = by_id.get(cid)
                if existing is None or updated > existing[0]["updated"]:
                    by_id[cid] = (entry, root)
        except sqlite3.Error:
            continue
        finally:
            conn.close()
    return sorted(by_id.values(), key=lambda pair: pair[0]["updated"], reverse=True)


def _parse_cursor(cursor: str | None) -> int:
    if not cursor:
        return 0
    if not isinstance(cursor, str) or not cursor.isdigit():
        raise ValueError("历史列表已变化，请重新打开。")
    offset = int(cursor)
    if offset < 0 or offset > 100_000:
        raise ValueError("历史列表已变化，请重新打开。")
    return offset


def _listing_sync(cursor: str | None = None, query: str = "", roots=None) -> dict:
    if not isinstance(query, str) or len(query) > 256:
        raise ValueError("请输入不超过 256 字的搜索关键词。")
    offset = _parse_cursor(cursor)
    q = query.strip().casefold()
    entries = [entry for entry, _ in _scan_index(roots)]
    if q:
        entries = [
            x
            for x in entries
            if q in (x["title"] + " " + x["cwd"]).casefold()
        ]
    page = entries[offset : offset + _PAGE]
    nxt = str(offset + _PAGE) if offset + _PAGE < len(entries) else None
    return {"items": page, "cursor": nxt}


async def listing(cursor: str | None = None, query: str = "", roots=None) -> dict:
    """List local Antigravity conversations ordered by most recent update."""
    return await asyncio.to_thread(_listing_sync, cursor, query, roots)


def _read_transcript(root: Path, cid: str) -> list[dict]:
    transcript = root / "brain" / cid / ".system_generated" / "logs" / "transcript.jsonl"
    if not transcript.is_file() or transcript.is_symlink():
        return []
    messages = []
    try:
        with transcript.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except ValueError:
                    continue
                kind = obj.get("type")
                if kind == "USER_INPUT":
                    text = _clean_user_text(obj.get("content", ""))
                    if text:
                        messages.append({"role": "user", "text": text})
                elif kind == "PLANNER_RESPONSE":
                    content = obj.get("content", "")
                    if isinstance(content, str):
                        text = clean(content).strip()
                        if text:
                            messages.append({"role": "assistant", "text": text})
    except OSError:
        return []
    return messages


def _read_artifacts(root: Path, cid: str) -> list[dict]:
    brain_dir = root / "brain" / cid
    if not brain_dir.is_dir() or brain_dir.is_symlink():
        return []
    artifacts = []
    try:
        for child in sorted(brain_dir.iterdir()):
            if (
                child.name.startswith(".")
                or child.is_symlink()
                or not child.is_file()
                or child.suffix.lower() != ".md"
            ):
                continue
            try:
                if child.stat().st_size > _MAX_ARTIFACT_BYTES:
                    continue
                body = clean(child.read_text(encoding="utf-8", errors="replace")).strip()
                if body:
                    artifacts.append(
                        {"role": "artifact", "text": f"【产物：{child.name}】\n{body}"}
                    )
            except OSError:
                continue
    except OSError:
        return []
    return artifacts


def _read_fts(root: Path, cid: str) -> list[dict]:
    conn = _connect_ro(root / "conversation_summaries.db")
    if conn is None:
        return []
    messages = []
    try:
        tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type IN ('table', 'view')"
            )
        }
        if "conversations_fts" not in tables:
            return []
        rows = conn.execute(
            "SELECT user_body, agent_body FROM conversations_fts "
            "WHERE conversation_id = ? ORDER BY chunk_index ASC",
            (cid,),
        ).fetchall()
        for user_body, agent_body in rows:
            u = _clean_user_text(user_body)
            if u:
                messages.append({"role": "user", "text": u})
            a = clean(agent_body).strip() if isinstance(agent_body, str) else ""
            if a:
                messages.append({"role": "assistant", "text": a})
    except sqlite3.Error:
        return []
    finally:
        conn.close()
    return messages


def _apply_limits(messages: list[dict]) -> tuple[list[dict], bool]:
    recent = []
    remaining = _MAX_TOTAL
    clipped = False
    for msg in reversed(messages):
        text = msg.get("text", "")
        if not text:
            continue
        if not remaining or len(recent) >= _MAX_MESSAGES:
            clipped = True
            break
        limit = min(remaining, _MAX_TEXT)
        if len(text) > limit:
            text = text[: max(1, limit - 1)] + "…"
            clipped = True
        remaining -= len(text)
        recent.append({"role": msg["role"], "text": text})
    return list(reversed(recent)), clipped


def _detail_sync(cid: str, roots=None) -> dict:
    if not isinstance(cid, str) or not _ID.fullmatch(cid):
        raise ValueError("无效的 Antigravity 任务。")
    match = next(
        ((entry, root) for entry, root in _scan_index(roots) if entry["id"] == cid),
        None,
    )
    if not match:
        raise ValueError("该任务已移除或不可读取。")
    entry, root = match
    convo = _read_transcript(root, cid)
    if not convo:
        convo = _read_fts(root, cid)
    artifacts = _read_artifacts(root, cid)
    combined = artifacts + convo
    messages, truncated = _apply_limits(combined)
    result = {**entry, "messages": messages, "truncated": truncated}
    if not messages:
        result["notice"] = "本机只能读取这条任务的标题和路径，未能载入聊天正文。"
    return result


async def detail(id: str, roots=None) -> dict:
    """Resolve an Antigravity conversation UUID and return cleaned messages, artifacts, and cwd."""
    return await asyncio.to_thread(_detail_sync, id, roots)
