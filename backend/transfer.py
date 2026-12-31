"""Read-only history views, native direct continuation, existing-chat injection, and new-task handoff."""

import asyncio
import time
import unicodedata

from .storage import (
    clean,
    commit,
    default_pane_meta,
    default_panes,
    normalize_worktree_mode,
    uid,
    validate_shared_dir,
)

SOURCES = ("codex", "antigravity", "claude", "yanxu")
SOURCE_LABELS = {
    "codex": "Codex",
    "antigravity": "Antigravity",
    "claude": "Claude Code",
    "yanxu": "Continuous 研序",
}


def local_index(store):
    rows = store.db.execute("SELECT id, updated FROM projects ORDER BY updated DESC")
    for pid, updated in rows:
        p = store.projects[pid]
        yield dict(
            id=pid,
            source="yanxu",
            title=p["name"],
            cwd=p.get("shared_path") or str(store.base(p)),
            updated=updated,
            kind="session",
            project_kind=p.get("kind", "general"),
            native_resumable=True,
        )


def local_detail(store, pid):
    entry = next((x for x in local_index(store) if x["id"] == pid), None)
    if not entry:
        raise ValueError("未找到这个任务，请刷新列表")
    p = store.projects[pid]
    messages = []
    if p["brief"].strip():
        messages.append({"role": "artifact", "text": p["brief"]})
    events = sorted(
        (l for pane in p["logs"] for l in pane if l["kind"] in ("user", "assistant")),
        key=lambda l: l.get("at", 0),
    )
    for e in events:
        messages.append(
            dict(role=e["kind"], text=e["text"], provider=e.get("provider"))
        )
    return {
        **entry,
        "messages": messages,
        "truncated": any(len(log) >= 120 for log in p["logs"]),
    }


async def read(store, action, b):
    source = b["source"]
    if source not in SOURCES:
        raise ValueError("请从列表选择任务来源")
    if source == "codex":
        from . import codex_history as adapter
    elif source == "antigravity":
        from . import agy_history as adapter
    elif source == "claude":
        from . import claude_history as adapter
    if action == "history_list":
        query = str(b.get("query", "")).strip()[:200]
        cursor = b.get("cursor")
        if cursor is not None and (not isinstance(cursor, str) or len(cursor) > 6000):
            raise ValueError("分页信息无效，请重新搜索")
        if source == "yanxu":
            items = [
                x
                for x in local_index(store)
                if query.casefold() in (x["title"] + " " + x["cwd"]).casefold()
            ]
            return {"items": items, "cursor": None}
        try:
            return await asyncio.wait_for(
                adapter.listing(cursor=cursor, query=query), 60
            )
        except TimeoutError as exc:
            raise ValueError("读取历史超时，请稍后刷新。") from exc
    sid = b["id"]
    if not isinstance(sid, str) or not 0 < len(sid) <= 300:
        raise ValueError("请选择一条记录")
    try:
        data = (
            local_detail(store, sid)
            if source == "yanxu"
            else await asyncio.wait_for(adapter.detail(sid), 60)
        )
    except TimeoutError as exc:
        raise ValueError("任务加载超时，请稍后重试") from exc
    result = []
    left = 400000
    for message in reversed(data.get("messages", [])):
        if message.get("role") not in ("assistant", "user", "artifact"):
            continue
        body = clean(message["text"])
        if len(body) > left:
            data["truncated"] = True
        if not left:
            break
        result.append(dict(role=message["role"], text=body[:left]))
        left -= min(len(body), left)
    return {**data, "messages": list(reversed(result))}


def _validate_attachments(selected, base_len: int) -> dict[str, str]:
    if not isinstance(selected, list) or len(selected) > 12:
        raise ValueError("每次最多选择 12 个文件")
    names = set()
    attachments = {}
    total = base_len
    for f in selected:
        filename = f["name"].strip()
        body = f["text"]
        if (
            not filename
            or filename.startswith(".")
            or len(filename.encode()) > 160
            or any(c in filename for c in "/:\\")
            or any(ord(c) < 32 for c in filename)
        ):
            raise ValueError("文件名无效，请选择普通文本文件")
        key = unicodedata.normalize("NFC", filename).casefold()
        if key in names:
            raise ValueError("文件重名，请调整文件名")
        names.add(key)
        if not isinstance(body, str) or "\0" in body or len(body.encode()) > 300000:
            raise ValueError("只支持 300 KB 以内的文本文件")
        body = clean(body)
        total += len(body)
        if total > 120000:
            raise ValueError("请将交接内容和附件合计精简到 12 万字以内")
        attachments["inputs/" + filename] = body
    return attachments


def _messages_to_logs(messages: list[dict], provider: str, base_ts: float) -> list[dict]:
    items = [m for m in messages if m.get("role") in ("user", "assistant")][-120:]
    out = []
    start = max(1.0, base_ts - len(items))
    for idx, m in enumerate(items):
        out.append(
            {
                "id": uid(),
                "at": start + idx,
                "kind": m["role"],
                "text": clean(m.get("text", "")),
                "provider": provider,
            }
        )
    return out


def _context_summary_from_messages(
    messages: list[dict], title: str, source: str, cwd: str = "", max_chars: int = 12000
) -> str:
    role_map = {"user": "用户", "assistant": "助手", "artifact": "产物"}
    header = [f"以下为来自 {SOURCE_LABELS.get(source, source)} 原对话「{title}」的历史上下文："]
    if cwd:
        header.append(f"原工作目录：{cwd}")
    chunks = []
    budget = max_chars - sum(len(x) + 2 for x in header)
    for m in reversed(messages):
        if m.get("role") not in role_map:
            continue
        piece = f"【{role_map[m['role']]}】\n{clean(m.get('text', ''))}"
        if len(piece) > budget:
            if chunks:
                break
            piece = piece[: max(200, budget - 1)] + "…"
        chunks.append(piece)
        budget -= len(piece) + 2
        if budget <= 120:
            break
    return "\n\n".join(header + list(reversed(chunks)))


async def open_direct(store, b):
    """Open an existing Codex / Antigravity / Yanxu conversation directly for in-place continuation."""
    source = b.get("source", "")
    sid = str(b.get("id") or "").strip()
    if source not in SOURCES or not sid:
        raise ValueError("请选择一条历史对话")
    if source == "yanxu":
        p = store.projects.get(sid)
        if not p:
            raise ValueError("未找到该本地对话，请刷新列表")
        return p

    share_path = bool(b.get("share_path", True))
    force_new = bool(b.get("force_new", False))
    detail = await read(store, "history_detail", {"source": source, "id": sid})
    raw_cwd = str(detail.get("cwd") or "").strip()
    resolved_dir = ""
    if share_path and raw_cwd:
        try:
            resolved_dir = validate_shared_dir(raw_cwd, store.home)
        except ValueError:
            resolved_dir = ""

    # Reuse existing linked Continuous workspace for this native session instead of creating duplicates
    if not force_new:
        for proj in store.projects.values():
            if proj.get("kind") != "general":
                continue
            pm0 = (proj.get("pane_meta") or [{}])[0]
            if pm0.get("native_source") == source and pm0.get("native_id") == sid:
                hist_logs = _messages_to_logs(
                    detail.get("messages", []),
                    source,
                    float(detail.get("updated") or time.time()),
                )
                if len(hist_logs) > len(
                    [x for x in proj["logs"][0] if x["kind"] in ("user", "assistant")]
                ):
                    proj["logs"][0] = hist_logs
                if resolved_dir and not proj.get("shared_path"):
                    proj["shared_path"] = resolved_dir
                if source == "codex" or detail.get("native_resumable"):
                    if not proj["sessions"][0]:
                        proj["sessions"][0] = sid
                    pm0["native_mode"] = "native"
                store.save(proj, "history_reopened", {"source": source, "id": sid})
                return proj

    panes = default_panes()
    if source == "antigravity":
        panes[0], panes[1] = panes[1], panes[0]
    elif source == "claude":
        panes[0]["provider"] = "claude"
    if detail.get("model"):
        panes[0]["model"] = clean(str(detail["model"])).strip()[:120]

    hist_logs = _messages_to_logs(
        detail.get("messages", []),
        source,
        float(detail.get("updated") or time.time()),
    )
    can_native = source in ("codex", "claude") or bool(detail.get("native_resumable"))
    pane_meta = default_pane_meta()
    sessions = [None, None, None, None]
    title_name = clean(detail.get("title") or "").strip()[:64] or f"{SOURCE_LABELS[source]} 对话"
    if can_native:
        sessions[0] = sid
        pane_meta[0] = {
            "native_source": source,
            "native_id": sid,
            "native_mode": "native",
            "pending_context": "",
            "context_label": "",
        }
    else:
        ctx = _context_summary_from_messages(
            detail.get("messages", []),
            title_name,
            source,
            cwd=resolved_dir,
        )
        pane_meta[0] = {
            "native_source": source,
            "native_id": sid,
            "native_mode": "context",
            "pending_context": ctx,
            "context_label": f"已载入 Antigravity 桌面历史（{len(hist_logs)} 条），首轮发送自动续接",
        }

    return store.create(
        title_name,
        "",
        kind="general",
        panes=panes,
        shared_path=resolved_dir,
        worktree_mode="auto",
        sessions=sessions,
        logs=[hist_logs, [], [], []],
        pane_meta=pane_meta,
    )


async def inject_into(store, b):
    """Inject selected context from conversation A into an EXISTING conversation B without creating a new chat."""
    source = str(b.get("source") or "")
    if source not in SOURCES:
        raise ValueError("请选择有效的来源对话")
    brief = clean(str(b.get("brief") or "")).strip()
    if not brief or len(brief) > 24000:
        raise ValueError("请勾选或填写要带入的对话内容（最多 24000 字）")
    attachments = _validate_attachments(b.get("files", []), len(brief))
    share_path = bool(b.get("share_path"))
    raw_cwd = str(b.get("cwd") or "").strip()
    resolved_dir = (
        validate_shared_dir(raw_cwd, store.home) if (share_path and raw_cwd) else ""
    )

    target_type = str(b.get("target_type") or "existing_yanxu")
    if target_type == "existing_codex":
        target_id = str(b.get("target_id") or "").strip()
        if not target_id:
            raise ValueError("请选择要接收的目标 Codex 对话")
        p = await open_direct(
            store, {"source": "codex", "id": target_id, "share_path": True}
        )
        slot = 0
    elif target_type == "existing_antigravity":
        target_id = str(b.get("target_id") or "").strip()
        if not target_id:
            raise ValueError("请选择要接收的目标 Antigravity 对话")
        p = await open_direct(
            store, {"source": "antigravity", "id": target_id, "share_path": True}
        )
        slot = 0
    elif target_type == "existing_claude":
        target_id = str(b.get("target_id") or "").strip()
        if not target_id:
            raise ValueError("请选择要接收的目标 Claude 对话")
        p = await open_direct(
            store, {"source": "claude", "id": target_id, "share_path": True}
        )
        slot = 0
    elif target_type == "existing_yanxu":
        target_pid = str(b.get("target_pid") or "").strip()
        p = store.projects.get(target_pid)
        if not p or p.get("kind") != "general":
            raise ValueError("请选择一个有效的目标对话")
        slot = int(b.get("target_slot", 0))
        if slot not in range(4):
            raise ValueError("目标窗格无效")
    else:
        raise ValueError("不支持的目标对话类型")

    # Save readable snapshot + optional attachments into target project's workspace
    snap_name = f"inputs/from-{source}-{uid()[:6]}.md"
    store.put(p, snap_name, brief)
    for rel, body in attachments.items():
        store.put(p, rel, body)
    commit(store.repo(p), f"Attach context from {source}")

    if resolved_dir and not p.get("shared_path"):
        p["shared_path"] = resolved_dir

    pm = p.setdefault("pane_meta", default_pane_meta())[slot]
    existing_ctx = pm.get("pending_context", "").strip()
    incoming = f"【来自 {SOURCE_LABELS[source]} 的引用上下文】\n{brief}"
    combined = (existing_ctx + "\n\n" + incoming) if existing_ctx else incoming
    pm["pending_context"] = combined[-28000:]
    src_title = clean(str(b.get("source_title") or "")).strip()[:40]
    pm["context_label"] = (
        f"已带入 {SOURCE_LABELS[source]}「{src_title}」的上下文（下条发送生效）"
        if src_title
        else f"已带入来自 {SOURCE_LABELS[source]} 的上下文（下条发送生效）"
    )
    return p, slot


def create(store, b):
    who = b["provider"]
    source = b["source"]
    if who not in ("codex", "antigravity", "claude", "dual") or source not in SOURCES:
        raise ValueError("请选择来源和接手的助手")
    name = clean(b["name"]).strip()
    brief = clean(b["brief"]).strip()
    if not name or not brief or len(brief) > 24000:
        raise ValueError("请填写任务名和交接单，交接单最多 24000 字")
    attachments = _validate_attachments(b.get("files", []), len(brief))
    share_path = bool(b.get("share_path"))
    raw_cwd = str(b.get("cwd") or "").strip()
    resolved_dir = (
        validate_shared_dir(raw_cwd, store.home) if (share_path and raw_cwd) else ""
    )
    panes = default_panes()
    if who == "antigravity":
        panes[0], panes[1] = panes[1], panes[0]
    elif who == "claude":
        panes[0]["provider"] = "claude"
    wt_mode = normalize_worktree_mode(
        b.get("worktree_mode", "always" if who == "dual" else "auto")
    )
    return store.create(
        name,
        brief,
        kind="general",
        panes=panes,
        transfer={
            "source": source,
            "provider": who,
            "shared_path": resolved_dir,
            "dual": who == "dual",
        },
        attachments=attachments,
        shared_path=resolved_dir,
        worktree_mode=wt_mode,
    )
