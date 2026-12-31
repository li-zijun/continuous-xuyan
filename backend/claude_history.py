"""Read-only Claude Code history picker. Reads ~/.claude/projects/*/*.jsonl without touching credentials or calling models."""

import asyncio
import datetime
import json
import re
from pathlib import Path

from .storage import clean

DEFAULT_ROOT = Path.home() / ".claude" / "projects"

_PAGE = 24
_MAX_TEXT = 16_000
_MAX_TOTAL = 96_000
_MAX_MESSAGES = 80
_ID = re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", re.I)
_TAG_BLOCK = re.compile(
    r"<(system-reminder|local-command-caveat|command-name|command-message|command-args|"
    r"local-command-stdout|environment_context|persisted-output)"
    r"(?:\s+[^>]*)?>.*?(?:</\1\s*>|\Z)",
    re.S | re.I,
)
_CODE_FENCE = re.compile(r"```[\s\S]*?```", re.M)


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


def _extract_content(msg_obj) -> str:
    if not isinstance(msg_obj, dict):
        return ""
    content = msg_obj.get("content")
    if isinstance(content, str):
        raw = content
    elif isinstance(content, list):
        parts = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict) and block.get("type") == "text":
                t = block.get("text")
                if isinstance(t, str):
                    parts.append(t)
        raw = "\n".join(parts)
    else:
        return ""
    raw = _TAG_BLOCK.sub("", raw).strip()
    return clean(raw)


def _clean_title(text: str) -> str:
    if not text:
        return "未命名的 Claude 对话"
    t = _CODE_FENCE.sub(" ", text)
    for ln in t.splitlines():
        s = re.sub(r"^\s*(?:#+\s*|[-*>]\s*)+", "", ln).strip()
        if not s or re.fullmatch(r"[-=*_`~]{3,}", s):
            continue
        collapsed = " ".join(s.split())
        if collapsed:
            return collapsed[:120]
    return "未命名的 Claude 对话"


def _scan_file_header(path: Path) -> dict | None:
    if not path.is_file() or path.is_symlink():
        return None
    stem = path.stem
    if not _ID.fullmatch(stem):
        return None
    cwd = ""
    title = ""
    model = ""
    updated = 0
    has_dialogue = False
    try:
        mtime = int(path.stat().st_mtime)
        updated = mtime
        with path.open("r", encoding="utf-8", errors="replace") as fh:
            for idx, line in enumerate(fh):
                if idx > 220 and title and cwd:
                    break
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except ValueError:
                    continue
                if obj.get("isSidechain"):
                    continue
                if not cwd and isinstance(obj.get("cwd"), str) and obj["cwd"].strip():
                    cand = Path(obj["cwd"]).expanduser()
                    if cand.is_dir():
                        cwd = clean(str(cand.resolve()))
                ts = _parse_ts(obj.get("timestamp"))
                if ts > updated:
                    updated = ts
                kind = obj.get("type")
                if kind == "user":
                    txt = _extract_content(obj.get("message"))
                    if txt:
                        has_dialogue = True
                        if not title:
                            title = _clean_title(txt)
                elif kind == "assistant":
                    msg = obj.get("message") or {}
                    if not model and isinstance(msg.get("model"), str):
                        model = clean(msg["model"]).strip()
                    if _extract_content(msg):
                        has_dialogue = True
    except OSError:
        return None
    if not has_dialogue:
        return None
    return {
        "id": stem,
        "title": title or "未命名的 Claude 对话",
        "cwd": cwd,
        "updated": updated,
        "source": "claude",
        "kind": "session",
        "model": model,
        "native_resumable": True,
        "_path": path,
    }


def _scan_all(root: Path | None = None) -> list[dict]:
    base = Path(root) if root is not None else DEFAULT_ROOT
    if not base.is_dir():
        return []
    by_id: dict[str, dict] = {}
    try:
        for proj_dir in base.iterdir():
            if not proj_dir.is_dir() or proj_dir.is_symlink():
                continue
            for jf in proj_dir.glob("*.jsonl"):
                item = _scan_file_header(jf)
                if not item:
                    continue
                prev = by_id.get(item["id"])
                if prev is None or item["updated"] > prev["updated"]:
                    by_id[item["id"]] = item
    except OSError:
        return []
    return sorted(by_id.values(), key=lambda x: x["updated"], reverse=True)


def _listing_sync(cursor: str | None = None, query: str = "", root: Path | None = None) -> dict:
    if not isinstance(query, str) or len(query) > 256:
        raise ValueError("请输入不超过 256 字的搜索关键词。")
    offset = 0
    if cursor:
        if not isinstance(cursor, str) or not cursor.isdigit():
            raise ValueError("历史列表已变化，请重新打开。")
        offset = int(cursor)
    q = query.strip().casefold()
    entries = _scan_all(root)
    if q:
        entries = [
            x
            for x in entries
            if q in (x["title"] + " " + x["cwd"]).casefold()
        ]
    page = [
        {k: v for k, v in x.items() if k != "_path"}
        for x in entries[offset : offset + _PAGE]
    ]
    nxt = str(offset + _PAGE) if offset + _PAGE < len(entries) else None
    return {"items": page, "cursor": nxt}


async def listing(cursor: str | None = None, query: str = "", root: Path | None = None) -> dict:
    return await asyncio.to_thread(_listing_sync, cursor, query, root)


def _detail_sync(sid: str, root: Path | None = None) -> dict:
    if not isinstance(sid, str) or not _ID.fullmatch(sid):
        raise ValueError("无效的 Claude 对话。")
    match = next((x for x in _scan_all(root) if x["id"] == sid), None)
    if not match:
        raise ValueError("该 Claude 对话已移除或不可读取。")
    path: Path = match["_path"]
    raw_msgs = []
    try:
        with path.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except ValueError:
                    continue
                if obj.get("isSidechain"):
                    continue
                kind = obj.get("type")
                if kind not in ("user", "assistant"):
                    continue
                text = _extract_content(obj.get("message"))
                if text:
                    raw_msgs.append({"role": kind, "text": text})
    except OSError:
        raw_msgs = []

    recent = []
    remaining = _MAX_TOTAL
    clipped = False
    for msg in reversed(raw_msgs):
        if not remaining or len(recent) >= _MAX_MESSAGES:
            clipped = True
            break
        text = msg["text"]
        limit = min(remaining, _MAX_TEXT)
        if len(text) > limit:
            text = text[: max(1, limit - 1)] + "…"
            clipped = True
        remaining -= len(text)
        recent.append({"role": msg["role"], "text": text})
    entry = {k: v for k, v in match.items() if k != "_path"}
    return {
        **entry,
        "messages": list(reversed(recent)),
        "truncated": clipped,
    }


async def detail(id: str, root: Path | None = None) -> dict:
    return await asyncio.to_thread(_detail_sync, id, root)
