"""One official stdio subprocess per active turn. No access to account files."""

import asyncio
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse

import psutil

from .storage import IMAGE_MIME_TYPES, ROOT, clean, encode, is_image_path


_MIME_TO_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "image/bmp": ".bmp",
    "image/avif": ".avif",
}


def _extract_media_items(obj, out: list[dict], depth: int = 0):
    """Extract image base64 payloads or newly generated image file links from official CLI payloads."""
    if depth > 6 or obj is None or len(out) >= 12:
        return
    if isinstance(obj, list):
        for item in obj:
            _extract_media_items(item, out, depth + 1)
        return
    if not isinstance(obj, dict):
        return
    btype = str(obj.get("type") or "").lower()
    if btype == "image":
        data = obj.get("data")
        mime = str(obj.get("mimeType") or obj.get("mime_type") or "").lower()
        src = obj.get("source")
        if not data and isinstance(src, dict) and src.get("type") == "base64":
            data = src.get("data")
            mime = str(src.get("media_type") or src.get("mimeType") or mime).lower()
        if isinstance(data, str) and len(data) > 16 and mime in _MIME_TO_EXT:
            out.append({"kind": "base64", "data": data, "mime": mime, "name": str(obj.get("name") or "")})
            return
    if btype == "resource_link":
        uri = str(obj.get("uri") or "")
        mime = str(obj.get("mimeType") or "").lower()
        if uri.lower().startswith("file://") and (mime in _MIME_TO_EXT or is_image_path(uri)):
            out.append({"kind": "file", "path": unquote(urlparse(uri).path), "name": str(obj.get("name") or "")})
            return
    if btype == "resource" and isinstance(obj.get("resource"), dict):
        res = obj["resource"]
        blob = res.get("blob")
        mime = str(res.get("mimeType") or "").lower()
        if isinstance(blob, str) and len(blob) > 16 and mime in _MIME_TO_EXT:
            out.append({"kind": "base64", "data": blob, "mime": mime, "name": str(res.get("uri") or "")})
            return
    for key in ("image_path", "imagePath", "saved_path", "savedPath", "output_path", "outputPath"):
        val = obj.get(key)
        if isinstance(val, str) and val.startswith("/") and is_image_path(val):
            out.append({"kind": "file", "path": val, "name": Path(val).name})
    for key in ("content", "result", "items", "images", "output", "outputs"):
        if key in obj:
            _extract_media_items(obj.get(key), out, depth + 1)


def binary(who):
    if who == "antigravity":
        local = ROOT / "bin" / ("agy.exe" if os.name == "nt" else "agy")
        return str(local) if local.is_file() else shutil.which("agy")
    if who == "claude":
        found = shutil.which("claude")
        if found:
            return found
        for cand in (
            Path.home() / ".local" / "bin" / "claude",
            Path.home() / ".claude" / "local" / "claude",
            Path("/opt/homebrew/bin/claude"),
            Path("/usr/local/bin/claude"),
        ):
            if cand.is_file():
                return str(cand)
        return None
    mac = "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"
    return shutil.which("codex") or (mac if Path(mac).is_file() else None)


def env_for_cli():
    env = os.environ.copy()
    for k in list(env):
        if k.startswith(("AR_", "CODEX_THREAD_", "CODEX_INTERNAL_")):
            env.pop(k)
    if sys.platform == "darwin":
        from urllib.parse import urlsplit

        def live(port):
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=0.25):
                    return True
            except OSError:
                return False

        try:
            info = subprocess.check_output(["/usr/sbin/scutil", "--proxy"], text=True)
            port = int(re.search(r"HTTPSPort\s*:\s*(\d+)", info).group(1))
            if (
                re.search(r"HTTPSEnable\s*:\s*1", info)
                and re.search(r"HTTPSProxy\s*:\s*(127\.0\.0\.1|localhost)\s", info)
                and live(port)
            ):
                for k in [
                    "HTTPS_PROXY",
                    "HTTP_PROXY",
                    "https_proxy",
                    "http_proxy",
                    "ALL_PROXY",
                    "all_proxy",
                ]:
                    url = urlsplit(env.get(k, ""))
                    if not url.hostname or (
                        url.hostname in ("localhost", "127.0.0.1")
                        and not live(url.port)
                    ):
                        env[k] = f"http://127.0.0.1:{port}"
        except Exception:
            pass
    return env


EFFORT_RE = re.compile(r"^[a-z0-9_-]{1,24}$")
_QUOTA_ERRORS = {
    "usageLimitExceeded",
    "rateLimitExceeded",
    "apiKeySpendLimitExceeded",
    "projectSpendLimitExceeded",
    "organizationSpendLimitExceeded",
    "gatewaySpendLimitExceeded",
}


def normalize_effort(value):
    text = clean(str(value or "")).strip().lower()
    if not text:
        return ""
    if not EFFORT_RE.fullmatch(text):
        raise ValueError("不支持的推理等级")
    return text


def extract_reset_hint(message):
    raw = clean(str(message or ""))
    m = re.search(
        r"(?:try again at|resets? (?:at|on))\s+([^.,\n]+)",
        raw,
        re.IGNORECASE,
    )
    return m.group(1).strip() if m else ""


def format_quota_error(message, who):
    hint = extract_reset_hint(message)
    when = f"（预计 {hint} 恢复）" if hint else ""
    if who == "codex":
        return (
            f"Codex 账户额度已用尽{when}。"
            "这是当前登录的 ChatGPT/Codex 账号自身配额限制，并非研序故障；"
            "可等待恢复、在 chatgpt.com/settings/usage 补充额度，或先切换到其他助手继续。"
        )
    if who == "claude":
        return (
            f"Claude Code 账户额度已达上限{when}。"
            "这是当前登录的 Claude 账号配额限制，并非研序故障；可等待恢复或转给 Codex / Antigravity 继续。"
        )
    return f"Antigravity 账户额度已达上限{when}。可等待恢复或先切换到其他助手继续。"


def category(s):
    s = str(s).lower()
    if re.search(
        r"quota|rate.?limit|too many requests|\b429\b|usage limit|resource.?exhausted|insufficient credits",
        s,
    ):
        return "quota"
    if re.search(r"login|sign.?in|authenticat|unauthoriz|\b401\b|invalid_grant", s):
        return "auth"
    if re.search(r"denied|declined|permission|权限|拒绝", s):
        return "denied"
    if "timeout" in s or "timed out" in s:
        return "timeout"
    return "crash"


class Failure(Exception):
    def __init__(self, message, kind=None, raw="", who="", reset_hint=""):
        self.kind = kind or category(message)
        self.raw = clean(raw or message)[:800]
        self.who = who
        self.reset_hint = clean(reset_hint)[:64]
        super().__init__(clean(message)[:650])


async def spawn(cmd, cwd, env=None):
    flags = (
        {"start_new_session": True}
        if os.name != "nt"
        else {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP}
    )
    return await asyncio.create_subprocess_exec(
        *cmd, cwd=cwd, env=env, stdin=-1, stdout=-1, stderr=-1, limit=4_194_304, **flags
    )


async def kill_tree(proc):
    if proc is None:
        return
    try:
        children = psutil.Process(proc.pid).children(recursive=True)
    except (psutil.Error, OSError):
        children = []

    def stop(force=False):
        try:
            if os.name == "nt":
                if proc.returncode is None:
                    proc.kill() if force else proc.terminate()
            else:
                os.killpg(proc.pid, signal.SIGKILL if force else signal.SIGTERM)
        except (OSError, ProcessLookupError):
            pass
        for child in reversed(children):
            try:
                child.kill() if force else child.terminate()
            except (psutil.Error, OSError):
                pass

    stop()
    try:
        await asyncio.wait_for(proc.wait(), 0.65)
    except TimeoutError:
        pass
    stop(True)
    try:
        await asyncio.wait_for(proc.wait(), 2)
    except TimeoutError:
        raise Failure("子进程仍未退出，请核查系统进程")


def check_result(r, err=""):
    if r.get("denied_actions") or re.search(
        r"(soft.denied|denied (action|tool)|permission denied|requires approval|was denied|auto.denied)",
        err,
        re.IGNORECASE,
    ):
        raise Failure("工具操作未获授权，任务不完整", "denied")
    if (
        r.get("status") != "SUCCESS"
        or r.get("error")
        or r.get("stop_reason") not in (None, "end_turn", "stop", "STOP")
    ):
        raise Failure(r.get("error") or "未收到有效完成标记")
    return r.get("response", "")


class Agent:
    def __init__(
        self,
        who,
        tree,
        emit,
        approve,
        readonly=True,
        model="",
        session=None,
        shared_path=None,
        effort="",
    ):
        self.who = who
        self.agy = who == "antigravity"
        self.is_claude = who == "claude"
        self.tree = tree
        self.shared_path = Path(shared_path) if shared_path else None
        self.emit = emit
        self.ask = approve
        self.ro = readonly
        self.model = model
        self.sid = session
        self.effort = normalize_effort(effort) if effort else ""
        self.skills = []
        self.out = ""
        self.last = ""
        self.denied = False
        self.proc = None
        self.turn = None
        self.counter = 0
        self.err = ""
        self.enabled = False
        self.tokens = 0
        self._reasoned = False
        self.media_items = []
        self._media_keys = set()

    def _record_media(self, obj):
        found = []
        _extract_media_items(obj, found)
        for item in found:
            key = (
                item.get("kind"),
                item.get("path") or (item.get("data", "")[:64] + ":" + str(len(item.get("data", "")))),
            )
            if key in self._media_keys:
                continue
            self._media_keys.add(key)
            self.media_items.append(item)

    async def write(self, obj):
        self.proc.stdin.write((encode({"jsonrpc": "2.0", **obj}) + "\n").encode())
        await self.proc.stdin.drain()

    async def stderr(self):
        while line := await self.proc.stderr.readline():
            self.err = (self.err + line.decode(errors="replace"))[-4096:]

    async def request(self, method, params):
        self.counter += 1
        key = self.counter
        await self.write({"method": method, "params": params, "id": key})
        while True:
            a = await self.read()
            if a.get("id") == key and "method" not in a:
                if "error" in a:
                    raise Failure(a["error"].get("message", "RPC 请求失败"))
                return a["result"]
            await self.event(a)

    async def read(self):
        while line := await self.proc.stdout.readline():
            try:
                return json.loads(line)
            except (ValueError, UnicodeError):
                continue
        raise Failure(
            "客户端意外退出。"
            + (
                "请检查客户端运行目录写入权限"
                if "not permitted" in self.err.lower()
                else "请检查网络或登录状态"
            ),
            category(self.err),
        )

    async def respond(self, a):
        m = a["method"]
        p = a.get("params", {})
        res = {}
        if m == "session/request_permission":
            op = p.get("toolCall", {})
            name = op.get("title", "工具请求")
            opts = p.get("options", [])
            allowed = next((o for o in opts if o["kind"] == "allow_once"), None)
            ok = (
                not self.ro
                and allowed
                and await self.ask(name, clean(encode(op.get("rawInput", {})))[:4000])
            )
            pick = (
                allowed
                if ok
                else next((o for o in opts if o["kind"] == "reject_once"), None)
            )
            res = {
                "outcome": {"outcome": "selected", "optionId": pick["optionId"]}
                if pick
                else {"outcome": "cancelled"}
            }
        elif m in (
            "item/commandExecution/requestApproval",
            "item/fileChange/requestApproval",
        ):
            name = p.get("command") or p.get("reason") or "文件修改"
            ok = not self.ro and await self.ask(
                name,
                clean(
                    str(p.get("cwd", ""))
                    + "\n"
                    + str(p.get("reason") or "仅批准这一次操作")
                ),
            )
            res = {"decision": "accept" if ok else "decline"}
        elif m == "item/permissions/requestApproval":
            ok = False
            res = {"permissions": {}, "scope": "turn"}
        else:
            self.denied = True
            return await self.write(
                {
                    "id": a["id"],
                    "error": {"code": -32601, "message": "Unsupported callback"},
                }
            )
        if not ok:
            self.denied = True
        await self.write({"id": a["id"], "result": res})

    async def event(self, a):
        m = a.get("method")
        p = a.get("params", {})
        if not m:
            return
        if "id" in a:
            return await self.respond(a)
        if not self.enabled:
            return
        u = p.get("update", {})
        t = u.get("sessionUpdate")
        if m == "item/agentMessage/delta" or t == "agent_message_chunk":
            if m == "item/agentMessage/delta" and self.last != p.get("itemId"):
                self.last = p.get("itemId")
                self.out = ""
            content_obj = u.get("content")
            if isinstance(content_obj, (dict, list)):
                self._record_media(content_obj)
            chunk = p.get("delta") or (
                content_obj.get("text", "") if isinstance(content_obj, dict) else ""
            )
            if chunk:
                self.out += chunk
                self.emit("stream", clean(self.out))
        elif (
            (m == "item/started" and p.get("item", {}).get("type") == "reasoning")
            or m == "item/reasoning/summaryTextDelta"
            or t == "agent_thought_chunk"
        ):
            if not self._reasoned:
                self._reasoned = True
                self.emit("tool", "正在深度推理…")
        elif m == "item/started" or t == "tool_call":
            item = p.get("item", {})
            if t == "tool_call" or item.get("type") in (
                "commandExecution",
                "fileChange",
                "webSearch",
                "mcpToolCall",
                "imageGeneration",
            ):
                self.emit(
                    "tool",
                    u.get("title") or item.get("command") or item.get("type", "tool"),
                )
        elif t == "tool_call_update":
            self._record_media(u)
        elif m == "item/completed":
            item = p.get("item", {})
            if item.get("type") == "agentMessage":
                if item.get("text"):
                    self.out = item["text"]
                self._record_media(item)
            elif item.get("type") in ("imageGeneration", "imageView", "mcpToolCall"):
                self._record_media(item)
            if item.get("status") == "declined":
                self.denied = True
        elif m == "thread/tokenUsage/updated":
            self.tokens = p.get("tokenUsage", {}).get("last", {}).get("totalTokens", 0)
        elif m == "error":
            err_obj = p.get("error") or {}
            err_msg = err_obj.get("message", "客户端错误")
            err_info = str(err_obj.get("codexErrorInfo") or "")
            if err_info in _QUOTA_ERRORS or category(p) == "quota":
                raise Failure(
                    format_quota_error(err_msg, self.who),
                    "quota",
                    raw=err_msg,
                    who=self.who,
                    reset_hint=extract_reset_hint(err_msg),
                )
            if not p.get("willRetry"):
                raise Failure(err_msg, raw=err_msg, who=self.who)
        elif m == "turn/completed":
            turn = p["turn"]
            if turn["status"] != "completed":
                err_obj = turn.get("error") or {}
                err_msg = err_obj.get("message", turn["status"])
                err_info = str(err_obj.get("codexErrorInfo") or "")
                if err_info in _QUOTA_ERRORS or category(err_obj) == "quota":
                    raise Failure(
                        format_quota_error(err_msg, self.who),
                        "quota",
                        raw=err_msg,
                        who=self.who,
                        reset_hint=extract_reset_hint(err_msg),
                    )
                raise Failure(err_msg, raw=err_msg, who=self.who)
            return True

    async def codex(self, prompt):
        await self.request(
            "initialize", {"clientInfo": {"name": "local_research", "version": "1.0"}}
        )
        await self.write({"method": "initialized", "params": {}})
        par = {
            "cwd": str(self.shared_path or self.tree),
            "sandbox": "read-only",
            "approvalPolicy": "never" if self.ro else "untrusted",
            "approvalsReviewer": "user",
        }
        if self.model:
            par["model"] = self.model
        if self.sid:
            try:
                r = await self.request("thread/resume", {**par, "threadId": self.sid})
            except Failure as exc:
                if exc.kind in ("quota", "auth", "denied"):
                    raise
                raw_err = str(exc.raw or exc)
                if "already has an active writer" in raw_err.lower():
                    raise Failure(
                        "原 Codex 会话正被桌面端占用，已停止发送以避免产生额外空白对话。"
                        "请先关闭 Codex 桌面端中的该对话窗口后重试，或主动选择「新建分支继续」。",
                        kind="session_locked",
                        raw=raw_err,
                        who="codex",
                    ) from exc
                raise Failure(
                    "原 Codex 会话无法恢复，已停止发送以避免产生额外空白对话。"
                    "你可以主动选择「新建分支继续」携带上下文开启新对话。",
                    kind="session_lost",
                    raw=raw_err,
                    who="codex",
                ) from exc
        else:
            r = await self.request("thread/start", par)
        self.sid = r["thread"]["id"]
        self.enabled = True
        turn_params = {
            "threadId": self.sid,
            "input": [{"type": "text", "text": prompt}, *self.skills],
        }
        if self.model:
            turn_params["model"] = self.model
        if self.effort:
            turn_params["effort"] = self.effort
        r = await self.request("turn/start", turn_params)
        self.turn = r["turn"]["id"]
        while not await self.event(await self.read()):
            pass

    async def acp(self, prompt):
        await self.request(
            "initialize",
            {
                "protocolVersion": 1,
                "clientInfo": {"name": "local_research", "version": "1.0"},
                "clientCapabilities": {},
            },
        )
        par = {"cwd": str(self.shared_path or self.tree), "mcpServers": []}
        if self.sid:
            try:
                r = await self.request("session/load", {**par, "sessionId": self.sid})
            except Failure as exc:
                if exc.kind in ("quota", "auth", "denied"):
                    raise
                raw_err = str(exc.raw or exc)
                raise Failure(
                    "原 Antigravity 会话无法恢复，已停止发送以避免产生额外空白对话。"
                    "你可以主动选择「新建分支继续」携带上下文开启新对话。",
                    kind="session_lost",
                    raw=raw_err,
                    who="antigravity",
                ) from exc
        else:
            r = await self.request("session/new", par)
        self.sid = r.get("sessionId") or self.sid
        config_options = r.get("configOptions") or []
        if self.ro:
            await self.request(
                "session/set_mode", {"sessionId": self.sid, "modeId": "plan"}
            )
        if self.model:
            rm = await self.request(
                "session/set_config_option",
                {"sessionId": self.sid, "configId": "model", "value": self.model},
            )
            if isinstance(rm, dict) and rm.get("configOptions"):
                config_options = rm["configOptions"]
        if self.effort:
            tl = next(
                (
                    v
                    for v in config_options
                    if isinstance(v, dict) and v.get("id") == "thought_level"
                ),
                None,
            )
            if tl is not None:
                avail = [
                    o.get("value")
                    for o in (tl.get("options") or [])
                    if isinstance(o, dict) and o.get("value")
                ]
                if avail:
                    chosen = self.effort if self.effort in avail else None
                    if chosen is None:
                        for fb in ("xhigh", "high", "medium", "low"):
                            if fb in avail:
                                chosen = fb
                                break
                    if chosen:
                        await self.request(
                            "session/set_config_option",
                            {
                                "sessionId": self.sid,
                                "configId": "thought_level",
                                "value": chosen,
                            },
                        )
            elif not config_options:
                try:
                    await self.request(
                        "session/set_config_option",
                        {
                            "sessionId": self.sid,
                            "configId": "thought_level",
                            "value": self.effort,
                        },
                    )
                except Failure as exc:
                    if exc.kind in ("quota", "auth"):
                        raise
        self.enabled = True
        r = await self.request(
            "session/prompt",
            {"sessionId": self.sid, "prompt": [{"type": "text", "text": prompt}]},
        )
        if r.get("stopReason") != "end_turn":
            raise Failure("Antigravity 未正常结束 " + str(r.get("stopReason")))
        self.tokens = (r.get("usage") or {}).get("totalTokens", 0)

    async def claude_run(self, prompt):
        """Stream a turn via official Claude Code CLI (-p --output-format stream-json) with native --resume."""
        if self.proc.stdin:
            self.proc.stdin.write(prompt.encode("utf-8"))
            await self.proc.stdin.drain()
            self.proc.stdin.close()
        result_obj = None
        while line := await self.proc.stdout.readline():
            raw_line = line.decode(errors="replace").strip()
            if not raw_line:
                continue
            try:
                ev = json.loads(raw_line)
            except ValueError:
                continue
            etype = ev.get("type")
            if etype == "system" and ev.get("session_id"):
                if not self.sid:
                    self.sid = str(ev["session_id"])
            elif etype == "stream_event":
                inner = ev.get("event") or {}
                delta = inner.get("delta") or {}
                if delta.get("type") == "text_delta" and delta.get("text"):
                    self.out += delta["text"]
                    self.emit("stream", clean(self.out))
                elif delta.get("type") == "thinking_delta" and not self._reasoned:
                    self._reasoned = True
                    self.emit("tool", "正在深度推理…")
            elif etype == "assistant":
                msg = ev.get("message") or {}
                self._record_media(msg.get("content"))
                parts = [
                    b.get("text", "")
                    for b in (msg.get("content") or [])
                    if isinstance(b, dict) and b.get("type") == "text"
                ]
                joined = "".join(parts)
                if joined and len(joined) >= len(self.out):
                    self.out = joined
                    self.emit("stream", clean(self.out))
            elif etype == "user":
                self._record_media((ev.get("message") or {}).get("content"))
            elif etype == "result":
                result_obj = ev
                if ev.get("session_id"):
                    self.sid = str(ev["session_id"])
                usage = ev.get("usage") or {}
                self.tokens = int(
                    (usage.get("input_tokens") or 0)
                    + (usage.get("output_tokens") or 0)
                    + (usage.get("cache_read_input_tokens") or 0)
                )
                if ev.get("result") and not self.out.strip():
                    self.out = str(ev["result"])
        rc = await self.proc.wait()
        err_text = clean(
            (result_obj.get("result") if (result_obj and result_obj.get("is_error")) else "")
            or self.err
        )
        if (result_obj and result_obj.get("is_error")) or rc != 0:
            low = err_text.lower()
            if self.sid and any(
                k in low for k in ("no conversation found", "session not found", "could not find session")
            ):
                raise Failure(
                    "原 Claude 会话无法恢复，已停止发送以避免产生额外空白对话。"
                    "你可以主动选择「新建分支继续」携带上下文开启新对话。",
                    kind="session_lost",
                    raw=err_text,
                    who="claude",
                )
            if category(err_text) == "quota":
                raise Failure(
                    format_quota_error(err_text, "claude"),
                    kind="quota",
                    raw=err_text,
                    who="claude",
                    reset_hint=extract_reset_hint(err_text),
                )
            if category(err_text) == "auth" or "not logged in" in low:
                raise Failure(
                    "Claude Code 尚未登录，请先在终端运行 `claude auth login` 后重试。",
                    kind="auth",
                    raw=err_text,
                    who="claude",
                )
            raise Failure(err_text or "Claude Code 执行失败", raw=err_text, who="claude")

    async def run(self, prompt):
        exe = binary(self.who)
        if not exe:
            raise Failure("未找到官方客户端 " + self.who, "auth")
        if self.agy:
            cmd = [exe, "acp", "--process-per-session", "--sandbox"]
            if self.shared_path:
                cmd.extend(["--add-dir", str(self.shared_path)])
        elif self.is_claude:
            cmd = [
                exe,
                "-p",
                "--verbose",
                "--output-format",
                "stream-json",
                "--include-partial-messages",
                "--permission-mode",
                "plan",
                "--disallowedTools",
                "Bash",
                "Edit",
                "Write",
                "NotebookEdit",
            ]
            if self.sid:
                cmd.extend(["--resume", self.sid])
            if self.model:
                cmd.extend(["--model", self.model])
            if self.effort:
                eff = self.effort if self.effort in ("low", "medium", "high", "xhigh", "max") else "high"
                cmd.extend(["--effort", eff])
            if self.shared_path:
                cmd.extend(["--add-dir", str(self.shared_path)])
        else:
            cmd = [exe, "app-server"]
        self.proc = await spawn(cmd, self.shared_path or self.tree, env_for_cli())
        reader = asyncio.create_task(self.stderr())
        try:
            if self.agy:
                await self.acp(prompt)
            elif self.is_claude:
                await self.claude_run(prompt)
            else:
                await self.codex(prompt)
            if self.denied:
                raise Failure("存在未获授权的工具，不能标为完成", "denied")
            if not self.out.strip():
                raise Failure("客户端未返回正文")
            return clean(self.out)
        except asyncio.CancelledError:
            if self.sid and self.proc.returncode is None:
                try:
                    if self.agy:
                        await self.write(
                            {
                                "method": "session/cancel",
                                "params": {"sessionId": self.sid},
                            }
                        )
                    elif self.turn:
                        await self.write(
                            {
                                "method": "turn/interrupt",
                                "id": 99999,
                                "params": {"threadId": self.sid, "turnId": self.turn},
                            }
                        )
                except Exception:
                    pass
            raise
        finally:
            await kill_tree(self.proc)
            reader.cancel()


async def fork_codex_thread(thread_id: str, cwd, model: str = "") -> str:
    """Explicitly fork an existing Codex thread into a new branch preserving full history."""
    exe = binary("codex")
    if not exe:
        raise Failure("未找到官方 Codex 客户端", "auth")
    a = Agent("codex", Path(cwd), lambda *_: None, None)
    a.proc = await spawn([exe, "app-server"], Path(cwd), env_for_cli())
    reader = asyncio.create_task(a.stderr())
    try:
        async with asyncio.timeout(20):
            await a.request(
                "initialize", {"clientInfo": {"name": "local_research", "version": "1.0"}}
            )
            await a.write({"method": "initialized", "params": {}})
            par = {
                "threadId": thread_id,
                "cwd": str(cwd),
                "sandbox": "read-only",
                "approvalPolicy": "never",
                "approvalsReviewer": "user",
            }
            if model:
                par["model"] = model
            r = await a.request("thread/fork", par)
            new_id = (r.get("thread") or {}).get("id")
            if not new_id:
                raise Failure("Codex 未返回新分支 ID")
            return new_id
    finally:
        await kill_tree(a.proc)
        reader.cancel()


def _extract_acp_efforts(config_options):
    tl = next(
        (
            v
            for v in (config_options or [])
            if isinstance(v, dict) and v.get("id") == "thought_level"
        ),
        None,
    )
    if not tl:
        return "", []
    efforts = [
        {
            "id": o["value"],
            "name": o.get("name") or o["value"],
            "description": o.get("description") or "",
        }
        for o in (tl.get("options") or [])
        if isinstance(o, dict) and o.get("value")
    ]
    return str(tl.get("currentValue") or ""), efforts


async def models(who, cwd):
    """Query the installed client for models, reasoning effort options, and quota status without submitting a prompt."""
    if who == "claude":
        efforts = [
            {"id": "low", "name": "Low", "description": "快速响应"},
            {"id": "medium", "name": "Medium", "description": "日常均衡"},
            {"id": "high", "name": "High", "description": "深度推理"},
            {"id": "xhigh", "name": "Extra High", "description": "复杂排错与架构"},
            {"id": "max", "name": "Max", "description": "极限单步推理"},
        ]
        return {
            "items": [
                {"id": "sonnet", "name": "Claude Sonnet (默认最新)", "default": True, "defaultEffort": "medium", "efforts": efforts},
                {"id": "opus", "name": "Claude Opus (旗舰深度)", "default": False, "defaultEffort": "high", "efforts": efforts},
                {"id": "haiku", "name": "Claude Haiku (极速轻量)", "default": False, "defaultEffort": "low", "efforts": efforts},
                {"id": "claude-sonnet-4-6", "name": "claude-sonnet-4-6", "default": False, "defaultEffort": "medium", "efforts": efforts},
                {"id": "claude-opus-4-6", "name": "claude-opus-4-6", "default": False, "defaultEffort": "high", "efforts": efforts},
            ],
            "defaultModel": "sonnet",
            "quota": None,
        }
    if who not in ("codex", "antigravity") or not (exe := binary(who)):
        raise ValueError("未找到客户端")
    a = Agent(who, cwd, lambda *_: None, None)
    cmd = (
        [exe, "app-server"]
        if who == "codex"
        else [exe, "acp", "--sandbox", "--process-per-session"]
    )
    a.proc = await spawn(cmd, cwd, env_for_cli())
    reader = asyncio.create_task(a.stderr())
    try:
        async with asyncio.timeout(20):
            info = {"clientInfo": {"name": "yanxu", "version": "2.3"}}
            if who == "codex":
                await a.request("initialize", info)
                await a.write({"method": "initialized", "params": {}})
                response = await a.request("model/list", {"limit": 100})
                items = [
                    {
                        "id": x["id"],
                        "name": x.get("displayName") or x["id"],
                        "default": bool(x.get("isDefault")),
                        "defaultEffort": str(x.get("defaultReasoningEffort") or ""),
                        "efforts": [
                            {
                                "id": e["reasoningEffort"],
                                "name": e["reasoningEffort"],
                                "description": str(e.get("description") or ""),
                            }
                            for e in (x.get("supportedReasoningEfforts") or [])
                            if isinstance(e, dict) and e.get("reasoningEffort")
                        ],
                    }
                    for x in response.get("data", [])
                    if isinstance(x, dict) and x.get("id")
                ]
                default_model = next(
                    (x["id"] for x in items if x["default"]),
                    items[0]["id"] if items else "",
                )
                quota = None
                try:
                    rl = await a.request("account/rateLimits/read", {})
                    if isinstance(rl, dict):
                        rate = rl.get("rateLimits") or {}
                        primary = rate.get("primary") or {}
                        secondary = rate.get("secondary") or {}
                        credits = rate.get("credits") or {}
                        allowed = bool(rl.get("ordinaryUsageAllowed", True))
                        if primary.get("usedPercent") == 100 and not (
                            credits.get("hasCredits") or credits.get("unlimited")
                        ):
                            allowed = False
                        quota = {
                            "allowed": allowed,
                            "plan": str(rate.get("planType") or ""),
                            "primaryUsed": primary.get("usedPercent"),
                            "primaryWindowMin": primary.get("windowDurationMins"),
                            "primaryResetsAt": primary.get("resetsAt"),
                            "secondaryUsed": secondary.get("usedPercent"),
                            "secondaryWindowMin": secondary.get("windowDurationMins"),
                            "secondaryResetsAt": secondary.get("resetsAt"),
                        }
                except Exception:
                    quota = None
                return {
                    "items": items,
                    "defaultModel": default_model,
                    "quota": quota,
                }
            await a.request(
                "initialize", {**info, "protocolVersion": 1, "clientCapabilities": {}}
            )
            response = await a.request(
                "session/new", {"cwd": str(cwd), "mcpServers": []}
            )
            sid = response.get("sessionId")
            cfg = response.get("configOptions") or []
            options = next(
                (v for v in cfg if isinstance(v, dict) and v.get("id") == "model"), {}
            )
            default_model = str(options.get("currentValue") or "")
            init_effort, init_efforts = _extract_acp_efforts(cfg)
            items = []
            for x in options.get("options", []):
                val = x.get("value")
                if not val:
                    continue
                if val == default_model or not sid:
                    def_eff, effs = init_effort, init_efforts
                else:
                    try:
                        r2 = await a.request(
                            "session/set_config_option",
                            {"sessionId": sid, "configId": "model", "value": val},
                        )
                        def_eff, effs = _extract_acp_efforts(
                            r2.get("configOptions") if isinstance(r2, dict) else []
                        )
                    except Exception:
                        def_eff, effs = init_effort, init_efforts
                items.append(
                    {
                        "id": val,
                        "name": x.get("name") or val,
                        "default": val == default_model,
                        "defaultEffort": def_eff,
                        "efforts": effs,
                    }
                )
            return {
                "items": items,
                "defaultModel": default_model or (items[0]["id"] if items else ""),
                "quota": None,
            }
    except TimeoutError:
        raise ValueError("读取模型列表超时，仍可输入模型 ID")
    finally:
        await kill_tree(a.proc)
        reader.cancel()
        await asyncio.gather(reader, return_exceptions=True)


async def _cli_version(exe: str) -> str:
    try:
        proc = await asyncio.create_subprocess_exec(
            exe,
            "--version",
            stdout=-1,
            stderr=-1,
            env=env_for_cli(),
        )
        out, err = await asyncio.wait_for(proc.communicate(), 5)
        text = (out or err).decode(errors="replace").strip().splitlines()
        return clean(text[0])[:80] if text else ""
    except Exception:
        return ""


async def diagnose_client(who: str, cwd: Path) -> dict:
    """Read-only health check for Codex or Antigravity: installation, version, login, protocol compatibility, quota."""
    exe = binary(who)
    base = {
        "provider": who,
        "installed": bool(exe),
        "path": exe or "",
        "version": "",
        "compatible": False,
        "loggedIn": False,
        "plan": "",
        "modelCount": 0,
        "quota": None,
        "status": "missing" if not exe else "error",
        "detail": "未检测到官方客户端，请先安装" if not exe else "",
    }
    if not exe:
        return base
    base["version"] = await _cli_version(exe)
    if who == "claude":
        try:
            proc = await asyncio.create_subprocess_exec(
                exe, "auth", "status", stdout=-1, stderr=-1, env=env_for_cli()
            )
            out, _ = await asyncio.wait_for(proc.communicate(), 8)
            info_json = json.loads(out.decode(errors="replace") or "{}")
            base["compatible"] = True
            base["loggedIn"] = bool(info_json.get("loggedIn"))
            base["plan"] = str(info_json.get("subscriptionType") or info_json.get("authMethod") or "")
            base["modelCount"] = 5
            if base["loggedIn"]:
                base["status"] = "ok"
                base["detail"] = "已安装、已登录，支持原生 --resume 续聊与 5 档推理"
            else:
                base["status"] = "auth"
                base["detail"] = "已安装 Claude Code，尚未登录（运行 claude auth login 即可启用）"
            return base
        except Exception as exc:
            base["status"] = "error"
            base["detail"] = clean(str(exc))[:260]
            return base
    a = Agent(who, cwd, lambda *_: None, None)
    cmd = (
        [exe, "app-server"]
        if who == "codex"
        else [exe, "acp", "--sandbox", "--process-per-session"]
    )
    a.proc = await spawn(cmd, cwd, env_for_cli())
    reader = asyncio.create_task(a.stderr())
    try:
        async with asyncio.timeout(16):
            info = {"clientInfo": {"name": "yanxu-doctor", "version": "3.0"}}
            if who == "codex":
                await a.request("initialize", info)
                await a.write({"method": "initialized", "params": {}})
                base["compatible"] = True
                try:
                    acc = await a.request("account/read", {"refreshToken": False})
                    acct = (acc or {}).get("account") or {}
                    base["loggedIn"] = bool(acct.get("type"))
                    base["plan"] = str(acct.get("planType") or "")
                except Exception:
                    base["loggedIn"] = False
                try:
                    ml = await a.request("model/list", {"limit": 100})
                    base["modelCount"] = len(ml.get("data", []))
                except Exception:
                    base["modelCount"] = 0
                try:
                    rl = await a.request("account/rateLimits/read", {})
                    if isinstance(rl, dict):
                        rate = rl.get("rateLimits") or {}
                        primary = rate.get("primary") or {}
                        secondary = rate.get("secondary") or {}
                        credits = rate.get("credits") or {}
                        allowed = bool(rl.get("ordinaryUsageAllowed", True))
                        if primary.get("usedPercent") == 100 and not (
                            credits.get("hasCredits") or credits.get("unlimited")
                        ):
                            allowed = False
                        base["quota"] = {
                            "allowed": allowed,
                            "plan": str(rate.get("planType") or base["plan"]),
                            "primaryUsed": primary.get("usedPercent"),
                            "primaryWindowMin": primary.get("windowDurationMins"),
                            "primaryResetsAt": primary.get("resetsAt"),
                            "secondaryUsed": secondary.get("usedPercent"),
                            "secondaryWindowMin": secondary.get("windowDurationMins"),
                            "secondaryResetsAt": secondary.get("resetsAt"),
                        }
                except Exception:
                    base["quota"] = None
                if not base["loggedIn"]:
                    base["status"] = "auth"
                    base["detail"] = "已安装但尚未登录 Codex，请先在官方客户端完成登录"
                elif base["quota"] and base["quota"].get("allowed") is False:
                    base["status"] = "quota"
                    base["detail"] = "已连接并登录，但当前周期额度已用尽"
                else:
                    base["status"] = "ok"
                    base["detail"] = "已安装、已登录且协议兼容"
                return base
            await a.request(
                "initialize", {**info, "protocolVersion": 1, "clientCapabilities": {}}
            )
            base["compatible"] = True
            res = await a.request("session/new", {"cwd": str(cwd), "mcpServers": []})
            cfg = res.get("configOptions") or []
            mopt = next((v for v in cfg if isinstance(v, dict) and v.get("id") == "model"), {})
            opts = [o for o in mopt.get("options", []) if o.get("value")]
            base["modelCount"] = len(opts)
            base["loggedIn"] = len(opts) > 0
            if base["loggedIn"]:
                base["status"] = "ok"
                base["detail"] = "已安装、已登录且 ACP 协议兼容"
            else:
                base["status"] = "auth"
                base["detail"] = "未读取到可用模型，请检查 Antigravity 登录状态"
            return base
    except Failure as exc:
        base["status"] = exc.kind if exc.kind in ("auth", "quota") else "error"
        base["detail"] = clean(str(exc))[:260]
        return base
    except TimeoutError:
        base["status"] = "timeout"
        base["detail"] = "自检超时，请检查本机网络或代理设置"
        return base
    except Exception as exc:
        base["status"] = "error"
        base["detail"] = clean(str(exc))[:260]
        return base
    finally:
        await kill_tree(a.proc)
        reader.cancel()
        await asyncio.gather(reader, return_exceptions=True)


async def diagnose_all(cwd: Path, port: int, home: Path) -> dict:
    codex_res, agy_res, claude_res = await asyncio.gather(
        diagnose_client("codex", cwd),
        diagnose_client("antigravity", cwd),
        diagnose_client("claude", cwd),
    )
    git_ver = await _cli_version(shutil.which("git") or "/usr/bin/git")
    return {
        "server": {
            "status": "ok",
            "host": f"127.0.0.1:{port}",
            "home": str(home),
            "gitVersion": git_ver,
        },
        "clients": {
            "codex": codex_res,
            "antigravity": agy_res,
            "claude": claude_res,
        },
    }
