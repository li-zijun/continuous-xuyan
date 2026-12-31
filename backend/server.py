import asyncio
import base64
import binascii
import contextlib
import io
import re
import secrets
import time
import zipfile
from copy import deepcopy
from pathlib import Path

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from . import lab, literature, workflows, transfer, worktree
from .agents import Failure, binary, diagnose_all, models, normalize_effort
from .engine import ROLES, Engine
from .skills import HARNESS_PHASES, read_skill
from .storage import (
    DATA,
    IMAGE_MIME_TYPES,
    ROOT,
    Store,
    clean,
    commit,
    default_pane_meta,
    files,
    git,
    is_binary_image_path,
    is_image_path,
    normalize_worktree_mode,
    read_shared,
    safe,
    shared_files,
    validate_shared_dir,
)


def create_app(home=DATA, port=8765):
    st = Store(home)
    engine = Engine(st)
    if not st.projects:
        st.create(
            "我的研究", "请在这里写下你的研究问题、指标、输入数据与约束。\n", False
        )
        st.create("置信度与拒答策略", lab.BRIEF, True)
    if not any(p["kind"] == "general" for p in st.projects.values()):
        st.create("自由工作台", "", kind="general")
    landing = next(p for p in st.projects.values() if p["kind"] == "general")
    model_cache = {}
    doctor_cache = {"at": 0.0, "data": None}
    token = secrets.token_urlsafe(32)
    host = f"127.0.0.1:{port}"
    origin = "http://" + host

    @contextlib.asynccontextmanager
    async def lifespan(app):
        yield
        for p in list(st.projects.values()):
            if engine.active(p):
                await engine.stop(p)
        st.db.close()

    app = FastAPI(lifespan=lifespan, docs_url=None, openapi_url=None, redoc_url=None)
    app.state.engine = engine

    def trusted(req):
        return req.headers.get("host") == host and req.headers.get("origin") == origin

    def authorized(req):
        return trusted(req) and secrets.compare_digest(
            req.cookies.get("research_local_" + str(port), "").encode(), token.encode()
        )

    def authorized_get(req):
        return (
            req.headers.get("host") == host
            and req.headers.get("origin", origin) == origin
            and req.headers.get("sec-fetch-site", "same-origin")
            in ("same-origin", "none")
            and secrets.compare_digest(
                req.cookies.get("research_local_" + str(port), "").encode(),
                token.encode(),
            )
        )

    @app.middleware("http")
    async def protect(req: Request, nxt):
        if (
            req.headers.get("host") != host
            or req.headers.get("origin", origin) != origin
        ):
            return Response(status_code=403)
        if req.url.path == "/api/media" and req.method == "GET":
            if not authorized_get(req):
                return Response(status_code=403)
        elif req.url.path.startswith("/api/") and not authorized(req):
            return Response(status_code=403)
        max_len = 12_000_000 if req.url.path == "/api/upload_media" else 1_200_000
        if int(req.headers.get("content-length", "0")) > max_len:
            return Response(status_code=413)
        r = await nxt(req)
        r.headers.setdefault("Cache-Control", "no-store")
        r.headers.setdefault("X-Content-Type-Options", "nosniff")
        r.headers.setdefault("Referrer-Policy", "no-referrer")
        r.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; connect-src 'self' ws://"
            + host
            + "; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
        )
        return r

    @app.get("/")
    async def index():
        return FileResponse(ROOT / "web/dist/index.html")

    @app.get("/api/media")
    async def media(pid: str = "", path: str = "", scope: str = "auto"):
        p = st.projects.get(pid) if pid else landing
        if p is None:
            return Response(status_code=404)
        try:
            target, mime = st.resolve_media(p, path, scope)
            data = target.read_bytes()
        except FileNotFoundError:
            return Response(status_code=404)
        except ValueError as exc:
            return JSONResponse({"error": clean(str(exc))}, status_code=403)
        return Response(
            content=data,
            media_type=mime,
            headers={
                "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "no-store",
            },
        )

    @app.post("/session")
    async def session(req: Request):
        if not trusted(req) or req.headers.get("x-research-client") != "1":
            return Response(status_code=403)
        r = JSONResponse({"ready": True})
        r.set_cookie(
            "research_local_" + str(port), token, httponly=True, samesite="strict"
        )
        return r

    @app.websocket("/events")
    async def events(ws: WebSocket):
        if not authorized(ws):
            return await ws.close(code=1008)
        await ws.accept()
        prev = -1
        n = 0
        # Clients only receive version hints. Notice a window close immediately,
        # even if the next heartbeat is several seconds away.
        disconnect = asyncio.create_task(ws.receive())
        try:
            while not disconnect.done():
                if prev != engine.rev or n % 125 == 0:
                    prev = engine.rev
                    await ws.send_json({"rev": prev})
                n += 1
                await asyncio.wait([disconnect], timeout=0.12)
        except (WebSocketDisconnect, RuntimeError, OSError):
            pass
        finally:
            disconnect.cancel()
            await asyncio.gather(disconnect, return_exceptions=True)

    def state(p):
        shared_dir = p.get("shared_path", "")
        shared_exists = bool(shared_dir) and Path(shared_dir).is_dir()
        shared_is_git = shared_exists and worktree.is_git_repo(shared_dir)
        wt_list = (
            worktree.list_pane_worktrees(st.home, p["id"], shared_dir)
            if shared_is_git
            else []
        )
        wt_mode = normalize_worktree_mode(p.get("worktree_mode", "auto"))
        pm_raw = p.get("pane_meta") or default_pane_meta()
        view = {
            k: v
            for k, v in p.items()
            if k
            not in (
                "sessions",
                "baseline",
                "logs",
                "file_history",
                "last_turns",
                "pane_meta",
            )
        }
        view.update(
            logs=[x[-120:] for x in p["logs"]],
            active=engine.active(p),
            elapsed=engine.elapsed(p),
            root=str(st.base(p)),
            files=files(st.base(p)),
            shared_path=shared_dir,
            shared_context=bool(p.get("shared_context", True)),
            shared_exists=shared_exists,
            shared_is_git=shared_is_git,
            shared_files=shared_files(shared_dir, limit=300) if shared_exists else [],
            worktree_mode=wt_mode,
            worktree_active=shared_is_git
            and (wt_mode == "always" or (wt_mode == "auto" and any(w["dirty"] for w in wt_list))),
            worktrees=wt_list,
            pane_meta=[
                {
                    "native_source": str(m.get("native_source") or ""),
                    "native_id": str(m.get("native_id") or ""),
                    "native_mode": str(m.get("native_mode") or ""),
                    "has_pending_context": bool(str(m.get("pending_context") or "").strip()),
                    "context_label": str(m.get("context_label") or ""),
                }
                for m in pm_raw
            ],
            file_history=[
                {
                    "id": x["id"],
                    "at": x["at"],
                    "pane": x["pane"],
                    "scope": x["scope"],
                    "path": x["path"],
                    "diff": x.get("diff", ""),
                    "existed": x.get("existed", True),
                    "rolled_back": x.get("rolled_back", False),
                    "worktree_branch": x.get("worktree_branch", ""),
                }
                for x in reversed(p.get("file_history", [])[-30:])
            ],
            last_turns=[
                bool(x and x.get("text"))
                for x in (p.get("last_turns") or [None, None, None, None])
            ],
            run_ledger=list(reversed(p.get("run_ledger", [])[-60:])),
            sessions=[bool(v) for v in p["sessions"]],
            backends={k: bool(binary(k)) for k in ("codex", "antigravity", "claude")},
            port=port,
            projects=[
                {
                    "id": x["id"],
                    "name": x["name"],
                    "demo": x["demo"],
                    "kind": x["kind"],
                    "status": x["status"],
                    "updated": x.get("updated", 0),
                    "shared_path": x.get("shared_path", ""),
                    "harness": x.get("harness", ""),
                }
                for x in st.projects.values()
            ],
        )
        return view

    @app.post("/api/{action}")
    async def api(action: str, req: Request):
        try:
            b = await req.json()
            pid = b.get("pid")
            p = st.projects[pid] if pid else landing
            general = p["kind"] == "general"
            act = engine.active(p)
            if action == "state":
                return state(p)
            if action in ("history_list", "history_detail"):
                return await transfer.read(st, action, b)
            if action == "handoff_create":
                p = transfer.create(st, b)
                engine.rev += 1
                return state(p)
            if action == "history_open":
                p = await transfer.open_direct(st, b)
                engine.rev += 1
                return state(p)
            if action == "history_inject":
                target_p, slot = await transfer.inject_into(st, b)
                if engine.active(target_p):
                    raise ValueError("目标对话正在运行，请等待完成后再注入上下文")
                label = target_p["pane_meta"][slot].get("context_label") or "已带入引用上下文"
                engine.emit(target_p, slot, "tool", label)
                engine.save(target_p, "history_injected", {"slot": slot})
                return {**state(target_p), "focus_slot": slot}
            if action == "set_shared_context":
                if act:
                    raise ValueError("请等待当前任务结束后再切换多栏共享模式")
                p["shared_context"] = bool(b.get("shared_context", True))
                engine.save(
                    p, "shared_context_updated", {"shared_context": p["shared_context"]}
                )
                return state(p)
            if action == "sync_pane_context":
                if act:
                    raise ValueError("只能在空闲的对话中同步窗格上下文")
                engine.sync_pane_context(p, int(b["from_slot"]), int(b["to_slot"]))
                return state(p)
            if action == "clear_pending_context":
                i = int(b.get("slot", 0))
                if i not in range(4):
                    raise ValueError("无效窗格")
                pm = p.setdefault("pane_meta", default_pane_meta())[i]
                pm["pending_context"] = ""
                pm["context_label"] = ""
                engine.save(p, "pending_context_cleared", {"slot": i})
                return state(p)
            if action == "fork_session":
                if act:
                    raise ValueError("请等待当前任务结束后再新建分支")
                i = int(b.get("slot", 0))
                await engine.branch_session(
                    p, i, carry_context=bool(b.get("carry_context", True))
                )
                return state(p)
            if action == "delete_project":
                target_pid = str(b.get("target_pid") or p["id"])
                target_p = st.projects.get(target_pid)
                if not target_p:
                    raise ValueError("未找到要删除的对话")
                if engine.active(target_p):
                    raise ValueError("该对话正在运行，请先暂停或停止再删除")
                worktree.remove_all_worktrees(
                    st.home, target_pid, target_p.get("shared_path") or None
                )
                st.delete(target_pid)
                engine.rev += 1
                next_p = (
                    st.projects.get(p["id"])
                    if p["id"] != target_pid and p["id"] in st.projects
                    else next(
                        (x for x in st.projects.values() if x["kind"] == "general"),
                        next(iter(st.projects.values())),
                    )
                )
                return state(next_p)
            if action == "set_shared_path":
                if act:
                    raise ValueError("只能在空闲时调整共享目录")
                raw = str(b.get("path") or "").strip()
                new_dir = validate_shared_dir(raw, st.home) if raw else ""
                old_dir = p.get("shared_path", "")
                if old_dir != new_dir:
                    if old_dir:
                        worktree.remove_all_worktrees(st.home, p["id"], old_dir)
                    p["shared_path"] = new_dir
                    if b.get("reset_sessions"):
                        for slot_i in range(4):
                            p["sessions"][slot_i] = None
                    engine.emit(
                        p,
                        0,
                        "tool",
                        f"已绑定共享目录（保留当前会话上下文，改文件按权限把关）：{new_dir}"
                        if new_dir
                        else "已解除共享目录绑定（保留当前会话上下文）",
                    )
                    engine.save(p, "shared_path_updated", {"path": new_dir})
                return state(p)
            if action == "shared_read":
                shared_dir = p.get("shared_path", "")
                if not shared_dir:
                    raise ValueError("当前任务未绑定共享目录")
                resolved = validate_shared_dir(shared_dir, st.home)
                rel = str(b["path"] or "").strip()
                if is_binary_image_path(rel):
                    f = safe(resolved, rel)
                    if not f.is_file():
                        raise ValueError("图片文件不存在")
                    return {
                        "text": "",
                        "is_image": True,
                        "binary": True,
                        "path": rel,
                        "scope": "shared",
                        "size": f.stat().st_size,
                    }
                return {
                    "text": read_shared(resolved, rel),
                    "is_image": is_image_path(rel),
                    "binary": False,
                    "path": rel,
                    "scope": "shared",
                }
            if action == "upload_media":
                if act:
                    raise ValueError("请先暂停运行，再上传图片")
                if p["frozen"]:
                    raise ValueError("评测已经冻结，请先回到方案阶段再上传图片")
                raw_name = Path(str(b.get("name") or "image.png")).name
                ext = Path(raw_name).suffix.lower()
                if ext not in IMAGE_MIME_TYPES:
                    mime = str(b.get("mime") or "").lower()
                    ext = {
                        "image/png": ".png",
                        "image/jpeg": ".jpg",
                        "image/webp": ".webp",
                        "image/gif": ".gif",
                        "image/svg+xml": ".svg",
                        "image/bmp": ".bmp",
                        "image/avif": ".avif",
                    }.get(mime, "")
                if ext not in IMAGE_MIME_TYPES:
                    raise ValueError("仅支持 PNG / JPG / WebP / GIF / SVG 图片文件")
                stem = re.sub(r"[^A-Za-z0-9\u4e00-\u9fff._-]+", "-", Path(raw_name).stem).strip(".-_")
                if not stem:
                    stem = "image-" + time.strftime("%H%M%S")
                stem = stem[:64]
                b64 = str(b.get("data_base64") or "").strip()
                if "," in b64 and b64.lower().startswith("data:"):
                    b64 = b64.split(",", 1)[1]
                try:
                    raw_bytes = base64.b64decode(b64, validate=True)
                except (binascii.Error, ValueError) as exc:
                    raise ValueError("图片数据格式无效") from exc
                if not raw_bytes or len(raw_bytes) > 8_000_000:
                    raise ValueError("图片大小需在 8 MB 以内")
                rel = f"inputs/{stem}{ext}"
                idx_n = 2
                while safe(st.base(p), rel).exists():
                    rel = f"inputs/{stem}-{idx_n}{ext}"
                    idx_n += 1
                st.put_bytes(p, rel, raw_bytes)
                p["merged"] = False
                commit(st.repo(p), "Upload image")
                engine.save(p, "file_change", {"path": rel})
                return {**state(p), "uploaded_path": rel}
            if action == "lookup":
                return {"items": await literature.lookup(b["query"])}
            if action == "models":
                provider = b["provider"]
                cached = model_cache.get(provider)
                now = time.monotonic()
                stale = True
                if cached and not b.get("refresh"):
                    ts, payload = cached
                    quota = payload.get("quota") if isinstance(payload, dict) else None
                    ttl = (
                        45
                        if (
                            provider == "codex"
                            and quota
                            and not quota.get("allowed", True)
                        )
                        else 300
                    )
                    stale = (now - ts) > ttl
                if stale:
                    fresh = await models(provider, ROOT)
                    if isinstance(fresh, list):
                        fresh = {"items": fresh, "defaultModel": "", "quota": None}
                    model_cache[provider] = (now, fresh)
                return model_cache[provider][1]
            if action == "skills":
                return await engine.catalog.load(bool(b.get("refresh")))
            if action == "skill_sync":
                return await engine.catalog.sync_online()
            if action == "skill_sync_preview":
                return await engine.catalog.sync_online_preview()
            if action == "skill_sync_apply":
                return await engine.catalog.sync_online_apply(
                    str(b.get("token") or ""), b.get("slugs")
                )
            if action == "skill_install_preview":
                return await engine.catalog.install_github_preview(
                    str(b.get("url") or "")
                )
            if action == "skill_install_apply":
                return await engine.catalog.install_github_apply(
                    str(b.get("token") or ""), b.get("slugs")
                )
            if action == "doctor":
                now = time.monotonic()
                if (
                    doctor_cache["data"] is None
                    or b.get("refresh")
                    or (now - doctor_cache["at"]) > 60
                ):
                    doctor_cache["data"] = await diagnose_all(ROOT, port, st.home)
                    doctor_cache["at"] = now
                return doctor_cache["data"]
            if action == "set_permission":
                if act:
                    raise ValueError("只能在空闲时切换权限级别")
                perm = str(b.get("permission") or "").strip()
                if perm not in ("readonly", "confirm", "auto"):
                    raise ValueError("不支持的权限级别")
                if p.get("permission", "confirm") != perm:
                    p["permission"] = perm
                    engine.save(p, "permission_changed", {"permission": perm})
                return state(p)
            if action == "set_worktree_mode":
                if act:
                    raise ValueError("只能在空闲时调整工作副本模式")
                raw_mode = b.get("mode", b.get("enabled", "auto"))
                p["worktree_mode"] = normalize_worktree_mode(raw_mode)
                engine.save(p, "worktree_mode_changed", {"mode": p["worktree_mode"]})
                return state(p)
            if action == "worktree_diff":
                i = int(b["slot"])
                if i not in range(4):
                    raise ValueError("无效窗格")
                return {
                    "text": worktree.worktree_diff(
                        st.home, p["id"], i, p.get("shared_path") or None
                    )
                }
            if action == "worktree_apply":
                if act or not p.get("shared_path"):
                    raise ValueError("当前不可合入工作副本")
                i = int(b["slot"])
                if i not in range(4):
                    raise ValueError("无效窗格")
                shared_dir = validate_shared_dir(p["shared_path"], st.home)
                applied = worktree.apply_worktree_to_shared(
                    st.home, p["id"], i, shared_dir, force=bool(b.get("force"))
                )
                for ch in applied:
                    cid = engine.record_file_change(
                        p,
                        i,
                        "shared",
                        ch["path"],
                        ch["before"],
                        ch["after"],
                        bool(ch.get("existed", bool(ch["before"]))),
                        target_dir=shared_dir,
                    )
                    engine.emit(
                        p,
                        i,
                        "tool",
                        f"已从独立工作副本合入主目录 · {ch['path']}",
                        meta={"change_id": cid, "path": ch["path"], "scope": "shared"},
                    )
                if not applied:
                    raise ValueError("该工作副本暂无待合入的文件改动")
                engine.save(p, "worktree_applied", {"slot": i, "count": len(applied)})
                return state(p)
            if action == "worktree_discard":
                if act:
                    raise ValueError("请先暂停任务再清理工作副本")
                i = int(b["slot"])
                if i not in range(4):
                    raise ValueError("无效窗格")
                worktree.remove_pane_worktree(
                    st.home, p["id"], i, p.get("shared_path") or None
                )
                engine.save(p, "worktree_discarded", {"slot": i})
                return state(p)
            if action == "rollback":
                engine.rollback_change(
                    p, str(b.get("id") or ""), force=bool(b.get("force"))
                )
                return state(p)
            if action == "align_effort":
                if act:
                    raise ValueError("只能在空闲时对齐推理档位")
                slots = sorted(set(map(int, b.get("slots") or [0, 1])))
                eff = normalize_effort(b.get("effort", ""))
                for i in slots:
                    if i in range(4):
                        p["panes"][i]["effort"] = eff
                        prov = p["panes"][i].get("provider", "")
                        if not general and prov in ("codex", "antigravity"):
                            p["settings"][prov + "_effort"] = eff
                engine.save(p, "effort_aligned", {"slots": slots, "effort": eff})
                return state(p)
            if action == "retry":
                i = int(b["slot"])
                if i not in range(4) or i in act or "pipe" in act:
                    raise ValueError("当前窗格不可重试")
                engine.retry(p, i)
                return state(p)
            if action == "set_harness":
                if act:
                    raise ValueError("只能在空闲时切换 Harness 模式")
                mode = str(b.get("mode") or "").strip()
                if mode and mode not in HARNESS_PHASES:
                    raise ValueError("不支持的 Harness 阶段")
                if p.get("harness", "") != mode:
                    p["harness"] = mode
                    engine.save(p, "harness_changed", {"mode": mode})
                return state(p)
            if action == "skill_preview":
                item = (await engine.catalog.resolve([b["id"]]))[0]
                return {"body": read_skill(Path(item["path"]))[1][:80000]}
            if action == "skill_create":
                return await engine.catalog.create(
                    b["name"], b.get("description", ""), b["body"]
                )
            if action == "pane":
                i = int(b["slot"])
                if i not in range(4) or i in act or "pipe" in act or p["demo"]:
                    raise ValueError("当前窗格不可配置")
                old = p["panes"][i]
                who = b.get("provider", old["provider"])
                if who not in ("codex", "antigravity", "claude"):
                    raise ValueError("不支持的客户端")
                skills = [
                    item["id"]
                    for item in await engine.catalog.resolve(
                        b.get("skills", old["skills"])
                    )
                ]
                new = dict(
                    provider=who,
                    model=clean(b.get("model", old["model"])).strip()[:120],
                    effort=normalize_effort(b.get("effort", old.get("effort", ""))),
                    role=clean(b.get("role", old["role"])).strip()[:4000],
                    skills=skills,
                )
                if i in engine.active(p) or "pipe" in engine.active(p):
                    raise ValueError("当前窗格正在运行")
                if old != new:
                    provider_changed = old.get("provider") != new.get("provider")
                    explicit_reset = bool(b.get("reset_session"))
                    carry_ctx = bool(b.get("carry_context", True))
                    p["panes"][i] = new
                    if not general and i in (0, 1) and who in ("codex", "antigravity"):
                        p["settings"][who] = new["model"]
                        p["settings"][who + "_effort"] = new["effort"]
                    pm = p.setdefault("pane_meta", default_pane_meta())[i]
                    if provider_changed or explicit_reset:
                        prior_ctx = (
                            engine.extract_pane_context(p, i)
                            if (provider_changed and carry_ctx)
                            else ""
                        )
                        p["sessions"][i] = None
                        pm["native_source"] = ""
                        pm["native_id"] = ""
                        pm["native_mode"] = "context" if prior_ctx else ""
                        if prior_ctx:
                            pm["pending_context"] = (
                                f"【已切换至 {new['provider']}，以下为前序对话上下文】\n{prior_ctx}"
                            )
                            pm["context_label"] = "已携带当前对话上下文给新助手（下条发送无缝续聊）"
                            engine.emit(
                                p,
                                i,
                                "tool",
                                f"已切换助手并保留对话上下文，下一条将由 {new['provider']} 无缝续接",
                            )
                        else:
                            pm["pending_context"] = ""
                            pm["context_label"] = ""
                            engine.emit(p, i, "tool", "已切换配置并开启新对话")
                    engine.save(
                        p,
                        "pane_configured",
                        {"pane": i, "skills": skills, "effort": new["effort"]},
                    )
            elif action == "workflow":
                if not general or act:
                    raise ValueError("只能在空闲的通用项目中编辑流程")
                steps = await workflows.validate(engine.catalog, b["steps"])
                if engine.active(p):
                    raise ValueError("请等任务完成")
                workflows.replace(p, steps)
                engine.save(p, "workflow_changed")
            elif action == "rename":
                name = clean(b["name"]).strip()
                if not name:
                    raise ValueError("名称不能为空")
                p["name"] = name[:64]
                engine.save(p, "renamed")
            elif action == "create":
                name = b["name"].strip()
                brief = b.get("brief", "").strip()
                kind = b.get("kind", "research")
                demo = bool(b.get("demo"))
                if (
                    not name
                    or (kind == "research" and not brief and not demo)
                    or len(brief) > 24000
                ):
                    raise ValueError(
                        "请填写名称，研究项目还需填写研究问题。说明最多 24000 字"
                    )
                steps = panes = None
                if kind == "general":
                    source = st.projects[b["template"]] if b.get("template") else None
                    if source and source["kind"] != "general":
                        raise ValueError("请选择通用项目")
                    steps = await workflows.validate(
                        engine.catalog,
                        source["stages"] if source else b.get("steps", []),
                    )
                    if source:
                        panes = deepcopy(source["panes"])
                p = st.create(
                    name, lab.BRIEF if demo else brief, demo, kind, steps, panes
                )
                engine.rev += 1
            elif action == "chat":
                text = b["text"].strip()
                if not text or len(text) > 25000:
                    raise ValueError("请输入 1 到 25000 字")
                slots = sorted(set(map(int, b["slots"])))
                if not slots or any(i not in range(4) or i in act for i in slots):
                    raise ValueError("目标窗格不可用")
                overrides = b.get("overrides", {})
                if not isinstance(overrides, dict):
                    raise ValueError("临时 Skill 参数无效")
                for i in slots:
                    if str(i) in overrides:
                        await engine.catalog.resolve(overrides[str(i)])
                if any(i in engine.active(p) for i in slots) or "pipe" in engine.active(
                    p
                ):
                    raise ValueError("请等待当前工作结束")
                harness_mode = b.get("harness")
                if harness_mode is not None:
                    harness_mode = str(harness_mode).strip()
                    if harness_mode and harness_mode not in HARNESS_PHASES:
                        raise ValueError("不支持的 Harness 模式")
                fresh_map = b.get("fresh", {})
                if isinstance(fresh_map, bool):
                    fresh_map = {str(i): fresh_map for i in slots}
                elif not isinstance(fresh_map, dict):
                    fresh_map = {}
                raw_visible = b.get("visible_slots")
                visible_slots = (
                    sorted(set(int(x) for x in raw_visible if int(x) in range(4)))
                    if isinstance(raw_visible, list)
                    else None
                )
                for i in slots:
                    has_fresh_key = str(i) in fresh_map
                    engine.chat(
                        p,
                        i,
                        clean(text),
                        once=overrides.get(str(i)),
                        harness=harness_mode,
                        fresh_context=bool(fresh_map[str(i)])
                        if has_fresh_key
                        else False,
                        multi_active=len(slots) > 1,
                        visible_slots=visible_slots,
                    )
            elif action == "review":
                i = int(b["slot"])
                if i not in range(4):
                    raise ValueError("无效窗格")
                entry = next(
                    x
                    for x in p["logs"][i]
                    if x["id"] == b["message"] and x["kind"] == "assistant"
                )
                target = int(b.get("target", i ^ 1))
                if target == i or target not in range(4):
                    raise ValueError("请选择其他窗格")
                task = clean(b.get("text", "")).strip()[:25000]
                keep_ctx = b.get("keep_context")
                if keep_ctx is None:
                    keep_ctx = False
                engine.chat(
                    p,
                    target,
                    task or "独立审查另一方的原始产物",
                    entry["text"],
                    keep_context=bool(keep_ctx),
                    readonly_override=b.get("readonly"),
                    source_at=float(entry.get("at") or 0.0),
                )
            elif action == "new_session":
                i = int(b["slot"])
                if i not in range(4) or act:
                    raise ValueError("窗格不可用，请等任务结束")
                p["sessions"][i] = None
                p["logs"][i] = []
                lt = p.setdefault("last_turns", [None, None, None, None])
                lt[i] = None
                p.setdefault("pane_meta", default_pane_meta())[i] = default_pane_meta()[0]
                engine.save(p, "reset_chat")
            elif action == "start":
                if (
                    not general
                    and not p["demo"]
                    and p["brief"].startswith("请在这里写下你的研究问题")
                ):
                    raise ValueError(
                        "请先点击左侧「研究任务书」并编辑研究问题。直接对话无需填写。"
                    )
                engine.start(p, bool(b.get("one")))
            elif action == "rerun":
                if (
                    not general
                    and not p["demo"]
                    and p["brief"].startswith("请在这里写下你的研究问题")
                ):
                    raise ValueError("请先编辑研究任务书。")
                engine.reset(p, int(b["idx"]))
                engine.start(p, bool(b.get("one", True)))
            elif action == "reset":
                engine.reset(p, int(b["idx"]))
            elif action == "pause":
                await engine.stop(p, True)
            elif action == "stop":
                for x in list(st.projects.values()):
                    if engine.active(x):
                        await engine.stop(x, False)
            elif action == "answer":
                engine.answer(p, b["id"], b.get("ok") is True)
            elif action == "gate":
                if b["idx"] != p["idx"]:
                    raise ValueError("该确认已过期")
                engine.gate(p, b["ok"] is True)
            elif action == "clear_error":
                if p.get("error") or p.get("error_detail"):
                    p["error"] = ""
                    p["error_detail"] = None
                    engine.save(p, "error_cleared")
            elif action == "settings":
                if act:
                    raise ValueError("请先暂停再保存设置")
                conf = b["settings"]
                up = {}
                for key, lo, hi in [
                    ("trials", 1, 20),
                    ("stage_timeout_min", 1, 240),
                    ("total_timeout_min", 1, 1440),
                    ("pass_score", 0, 10),
                    ("max_rounds", 1, 4),
                ]:
                    up[key] = int(conf[key])
                    if not lo <= up[key] <= hi:
                        raise ValueError(f"{key} 应在 {lo} 至 {hi} 之间")
                for key in ROLES[:2]:
                    up[key] = clean(str(conf.get(key, "")).strip())[:100]
                    up[key + "_effort"] = normalize_effort(
                        conf.get(key + "_effort", p["settings"].get(key + "_effort", ""))
                    )
                p["settings"].update(up)
                # Single source of truth: keep pane model/effort in sync with research settings
                if not general:
                    for pane_cfg in p["panes"]:
                        prov = pane_cfg.get("provider", "")
                        if prov in ROLES[:2]:
                            pane_cfg["model"] = up[prov]
                            pane_cfg["effort"] = up[prov + "_effort"]
                engine.save(p, "settings")
            elif action == "read":
                rel = str(b["path"] or "").strip()
                if is_binary_image_path(rel):
                    f = safe(st.base(p), rel)
                    if not f.is_file():
                        raise ValueError("图片文件不存在")
                    return {
                        "text": "",
                        "is_image": True,
                        "binary": True,
                        "path": rel,
                        "scope": "local",
                        "size": f.stat().st_size,
                    }
                return {
                    "text": st.read(p, rel),
                    "is_image": is_image_path(rel),
                    "binary": False,
                    "path": rel,
                    "scope": "local",
                }
            elif action == "diff":
                return {
                    "text": clean(
                        git(
                            st.repo(p),
                            "diff",
                            "--no-ext-diff",
                            "main",
                            "--",
                            st.base(p).name,
                        )
                    )[:120000]
                }
            elif action == "write":
                if act:
                    raise ValueError("请先暂停运行，再编辑文件")
                path = b["path"].strip()
                text = clean(b["text"])
                if path.endswith("/") or path in ("notes", "inputs", "outputs"):
                    raise ValueError("请输入完整文件名，例如 notes/会议记录.md")
                if not path or len(text.encode()) > 950000:
                    raise ValueError("文件过大或路径为空")
                if general and (path.startswith("outputs/") or path == "outputs"):
                    raise ValueError("流程输出为只读，可另存到其他路径")
                if general and len(text.encode()) > 300000:
                    raise ValueError("单个任务文本请控制在 300 KB 以内")
                if not general and (
                    path.startswith(("runs/", "handoffs/", "reviews/"))
                    or path
                    in (
                        "claims.md",
                        "decisions.md",
                    )
                ):
                    raise ValueError("原始证据与审批记录为只读")
                if p["frozen"] and (
                    path.startswith(("eval/", "inputs/")) or path == "candidate.py"
                ):
                    raise ValueError("评测已经冻结，请先回到方案阶段再编辑")
                if not general and path == "brief.md" and not text.strip():
                    raise ValueError("研究任务书不能为空")
                if not general and path == "brief.md" and p["idx"] > 0:
                    raise ValueError("请先重置到文献调研阶段再修改研究问题")
                if not general and path in (
                    "ideas.md",
                    "plan.md",
                    "literature/survey.md",
                ):
                    stage = {
                        "ideas.md": "ideas",
                        "plan.md": "plan",
                        "literature/survey.md": "literature",
                    }[path]
                    if any(
                        s["id"] == stage and s["status"] == "done" for s in p["stages"]
                    ):
                        raise ValueError("请先回到对应阶段，避免使用过期的下游结果")
                if "old" in b and b["old"] != st.read(p, path):
                    raise ValueError("文件已变更，请重新打开")
                safe(st.base(p), path)
                if p["demo"] and (path.startswith("eval/") or path == "candidate.py"):
                    raise ValueError("离线示例使用固定评测，请在真实项目中自定义")
                st.put(p, path, text)
                if path == "brief.md":
                    p["brief"] = text
                if (
                    not general
                    and path.startswith("paper/")
                    and p["idx"] >= len(p["stages"]) - 1
                ):
                    p["checks"] = engine.evidence(p)
                    p["idx"] = len(p["stages"]) - 1
                    p["stages"][-1]["status"] = "pending"
                    p.update(status="paused", error="终审待重跑")
                p["merged"] = False
                commit(st.repo(p), "Edit workspace file")
                engine.save(p, "file_change", {"path": path})
            elif action == "merge":
                if (
                    general
                    or act
                    or p["idx"] != len(p["stages"])
                    or p["status"] != "completed"
                ):
                    raise ValueError("请先通过终审")
                if any(s["id"] == "final" for s in p["stages"]) and (
                    issues := engine.evidence(p)
                ):
                    raise ValueError("；".join(issues))
                repo = st.repo(p)
                if git(repo, "status", "--porcelain"):
                    raise ValueError("草稿存在未记录变更，请先检查")
                git(repo, "merge-base", "--is-ancestor", "main", "HEAD")
                engine.record(p, "确认将草稿合入本地 main")
                git(
                    repo,
                    "update-ref",
                    "refs/heads/main",
                    git(repo, "rev-parse", "HEAD"),
                    git(repo, "rev-parse", "main"),
                )
                p["merged"] = True
                engine.save(p, "merged")
            elif action == "export":
                buf = io.BytesIO()
                with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                    for f in files(st.base(p)):
                        if is_binary_image_path(f):
                            z.writestr(
                                st.base(p).name + "/" + f,
                                safe(st.base(p), f).read_bytes(),
                            )
                        else:
                            z.writestr(st.base(p).name + "/" + f, st.read(p, f))
                    if general:
                        from .storage import encode

                        z.writestr(
                            "workflow.json",
                            encode(dict(steps=p["stages"], panes=p["panes"])),
                        )
                        z.writestr("conversations.json", encode(p["logs"]))
                    z.writestr("AGENTS.md", (st.repo(p) / "AGENTS.md").read_text())
                return Response(buf.getvalue(), media_type="application/zip")
            else:
                raise ValueError("未识别操作")
            return state(p)
        except (
            KeyError,
            ValueError,
            IndexError,
            StopIteration,
            SyntaxError,
            TypeError,
            Failure,
            OSError,
        ) as exc:
            return JSONResponse(
                {"error": clean(str(exc))[:450] or "该操作不可用"}, status_code=400
            )

    app.mount(
        "/assets", StaticFiles(directory=ROOT / "web/dist/assets", check_dir=False)
    )
    return app
