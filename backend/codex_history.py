"""Read-only Codex task picker. No session resumption, rollout file access or model calls."""

import asyncio
import re
from contextlib import asynccontextmanager

from .agents import Agent, Failure, binary, env_for_cli, kill_tree, spawn
from .storage import ROOT, clean

_PAGE = 24
_MAX_TEXT = 16_000
_MAX_TOTAL = 96_000
_MAX_MESSAGES = 80
_SOURCES = ("cli", "vscode", "appServer", "exec")
_ID = re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", re.I)
_PRIVATE = re.compile(
    r"<(environment_context|app-context|oai-mem-citation|INSTRUCTIONS|"
    r"permissions(?: instructions)?|skills_instructions|subagent_notification|"
    r"turn_aborted|system-reminder|developer_instructions|user_instructions|"
    r"collaboration_mode|multi_agent_mode|command_sessions|ide_context|"
    r"skill|skills|attachments|persisted-output|local-command-caveat)"
    r"(?:\s+[^>]*)?>.*?(?:</\1\s*>|\Z)",
    re.S | re.I,
)


@asynccontextmanager
async def _client():
    exe = binary("codex")
    if not exe:
        raise ValueError("未找到 Codex，请先安装或打开 Codex 客户端。")
    agent = Agent("codex", ROOT, lambda *_: None, None)
    try:
        async with asyncio.timeout(18):
            agent.proc = await spawn([exe, "app-server"], ROOT, env_for_cli())
            reader = asyncio.create_task(agent.stderr())
            try:
                await agent.request(
                    "initialize", {"clientInfo": {"name": "yanxu", "version": "2.1"}}
                )
                await agent.write({"method": "initialized", "params": {}})
                yield agent
            finally:
                await kill_tree(agent.proc)
                reader.cancel()
                await asyncio.gather(reader, return_exceptions=True)
    except (Failure, OSError, TimeoutError, KeyError, TypeError) as exc:
        raise ValueError("暂时无法读取 Codex 历史，请检查本机客户端后重试。") from exc


_FILES_HEADER = re.compile(
    r"\A\s*#+\s*Files\s+(?:mentioned|pasted|attached)\s+by\s+the\s+user\s*:.*?(?:^|\n)##+\s*(?:My\s+request|User\s+request|Request)\s*:\s*",
    re.S | re.I,
)
_FILES_ONLY_HEADER = re.compile(
    r"\A\s*#+\s*Files\s+(?:mentioned|pasted|attached)\s+by\s+the\s+user\s*:.*?(?:\n\s*\n|\Z)",
    re.S | re.I,
)
_CODE_FENCE = re.compile(r"```[\s\S]*?```", re.M)


def _visible_text(value):
    if not isinstance(value, str):
        return ""
    text = _PRIVATE.sub("", value).strip()
    if text.lower().startswith(
        (
            "# agents.md instructions",
            "you are a newly spawned child agent",
            "you are now a newly spawned child agent",
            "<subagent_notification>",
            "message type: new_task",
        )
    ):
        return ""
    text = _FILES_HEADER.sub("", text).strip()
    if text.startswith("# Files mentioned by the user:") and "## My request:" in text:
        text = text.split("## My request:", 1)[1].strip()
    return clean(text)


def _clean_title(raw_name, raw_preview):
    for raw in (raw_name, raw_preview):
        text = _visible_text(raw)
        if not text:
            continue
        text = _FILES_ONLY_HEADER.sub("", text).strip()
        text = _CODE_FENCE.sub(" ", text)
        lines = []
        for ln in text.splitlines():
            s = re.sub(r"^\s*(?:#+\s*|[-*>]\s*)+", "", ln).strip()
            if not s or re.fullmatch(r"[-=*_`~]{3,}", s):
                continue
            if s.lower().startswith(("files pasted by the user", "files mentioned by the user", "attached files")):
                continue
            lines.append(s)
        if lines:
            first = " ".join(lines[0].split())
            if len(first) < 8 and len(lines) > 1:
                first = " ".join((lines[0] + " " + lines[1]).split())
            if first:
                return first[:120]
    return "未命名的 Codex 任务"


def _card(row, archived):
    tid = row.get("id")
    if (
        not isinstance(tid, str)
        or not _ID.fullmatch(tid)
        or row.get("source") not in _SOURCES
        or row.get("originator") in ("local_research", "yanxu")
        or row.get("ephemeral")
    ):
        return None
    # A thread preview is the first user message. It can contain prompt scaffolding or raw Markdown.
    title = _clean_title(row.get("name"), row.get("preview"))
    updated = row.get("updatedAt") or row.get("createdAt")
    return {
        "id": tid,
        "title": title,
        "cwd": clean(row.get("cwd") or ""),
        "updated": int(updated) if isinstance(updated, (int, float)) else 0,
        "source": "codex",
        "archived": archived,
    }


async def _index(agent, archived, **extra):
    # Restrict *both* browsing and direct detail lookups to the signed-in account.
    params = dict(
        useStateDbOnly=True,
        currentAccountOnly=True,
        sourceKinds=list(_SOURCES),
        sortKey="updated_at",
        sortDirection="desc",
        modelProviders=[],
        archived=archived,
        **extra,
    )
    return await agent.request("thread/list", params)


def _page(cursor):
    if not cursor:
        return False, None
    if (
        not isinstance(cursor, str)
        or len(cursor) > 2048
        or not cursor.startswith(("active:", "archive:"))
    ):
        raise ValueError("历史列表已变化，请重新打开。")
    kind, _, position = cursor.partition(":")
    return kind == "archive", position or None


async def listing(cursor: str | None = None, query: str = ""):
    """Recent active tasks followed by archived pages, with title search."""
    archived, position = _page(cursor)
    if not isinstance(query, str) or len(query) > 256:
        raise ValueError("请输入不超过 256 字的标题关键词。")
    query = query.strip()
    async with _client() as agent:
        for _ in range(6):
            result = await _index(
                agent, archived, cursor=position, limit=_PAGE, searchTerm=query or None
            )
            items = [card for row in result["data"] if (card := _card(row, archived))]
            nxt = result.get("nextCursor")
            if nxt:
                cursor = ("archive:" if archived else "active:") + nxt
            elif not archived:
                cursor = "archive:"
            else:
                cursor = None
            if items or cursor is None:
                break
            archived, position = _page(cursor)
    return {"items": items, "cursor": cursor}


def _message(item):
    kind = item.get("type")
    if kind == "userMessage":
        parts = [
            _visible_text(part.get("text"))
            for part in item.get("content", [])
            if part.get("type") == "text"
        ]
        text = "\n".join(filter(None, parts))
        role = "user"
    elif kind == "agentMessage" and item.get("phase") in ("final_answer", None):
        if (item.get("moderation") or {}).get("moderated"):
            return None
        text = _visible_text(item.get("text"))
        role = "assistant"
    else:
        return None
    if text:
        return {"role": role, "text": text}
    return None


async def _read_messages(agent, tid):
    # Summary pages avoid hydrating raw tool results or reasoning, even temporarily.
    recent = []
    remaining = _MAX_TOTAL
    clipped = False
    cursor = None
    for _ in range(5):
        result = await agent.request(
            "thread/turns/list",
            dict(
                threadId=tid,
                itemsView="summary",
                sortDirection="desc",
                limit=10,
                cursor=cursor,
            ),
        )
        for turn in result["data"]:
            for item in reversed(turn["items"]):
                msg = _message(item)
                if not msg:
                    continue
                if not remaining or len(recent) >= _MAX_MESSAGES:
                    return list(reversed(recent)), True
                limit = min(remaining, _MAX_TEXT)
                if len(msg["text"]) > limit:
                    msg["text"] = msg["text"][: limit - 1] + "…"
                    clipped = True
                remaining -= len(msg["text"])
                recent.append(msg)
        cursor = result.get("nextCursor")
        if not cursor:
            break
    return list(reversed(recent)), bool(cursor) or clipped


async def detail(id: str):
    """Resolve an allowed UUID, then return only visible user/assistant text and cwd."""
    if not isinstance(id, str) or not _ID.fullmatch(id):
        raise ValueError("无效的 Codex 任务。")
    async with _client() as agent:
        card = None
        for archived in (False, True):
            indexed = await _index(agent, archived, includedThreadIds=[id], limit=1)
            card = next(
                (
                    _card(row, archived)
                    for row in indexed["data"]
                    if row.get("id") == id
                ),
                None,
            )
            if card:
                break
        if not card:
            raise ValueError("该任务已移除，或当前 Codex 账户无法查看。")
        try:
            thread = (
                await agent.request(
                    "thread/read", dict(threadId=id, includeTurns=False)
                )
            )["thread"]
            if thread.get("id") != id:
                raise ValueError("任务已变化，请重新选择。")
            messages, truncated = await _read_messages(agent, id)
            model = clean(str(thread.get("model") or "")).strip()
        except (Failure, ValueError, KeyError):
            return {
                **card,
                "model": "",
                "native_resumable": True,
                "messages": [],
                "truncated": True,
                "notice": "本机只能读取这条任务的标题和路径，未能载入聊天正文。",
            }
    return {
        **card,
        "model": model,
        "native_resumable": True,
        "messages": messages,
        "truncated": truncated,
    }
