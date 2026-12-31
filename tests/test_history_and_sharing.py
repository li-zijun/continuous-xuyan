import asyncio
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from backend import agy_history, codex_history, transfer, worktree
from backend.agents import Agent, Failure
from backend.engine import Engine
from backend.server import create_app
from backend.skills import parse_github_url
from backend.storage import (
    Store,
    git,
    read_shared,
    shared_files,
    validate_shared_dir,
    write_shared,
)

URL = "http://127.0.0.1:8765"


def _seed_agy_root(root: Path, project_dir: Path):
    db = root / "conversation_summaries.db"
    conn = sqlite3.connect(db)
    conn.executescript(
        """
        CREATE TABLE conversation_summaries (
            conversation_id TEXT PRIMARY KEY,
            title TEXT NOT NULL DEFAULT '',
            preview TEXT NOT NULL DEFAULT '',
            last_modified_time TEXT NOT NULL DEFAULT '',
            workspace_uris TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT '',
            source TEXT NOT NULL DEFAULT '',
            non_top_level INTEGER NOT NULL DEFAULT 0,
            parent_conversation_id TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE conversations_fts (
            conversation_id TEXT,
            chunk_index INTEGER,
            user_body TEXT,
            agent_body TEXT
        );
        """
    )
    cid1 = "11111111-2222-3333-4444-555555555555"
    cid2 = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    cid_sub = "99999999-2222-3333-4444-555555555555"
    cid_internal = "88888888-2222-3333-4444-555555555555"
    conn.execute(
        "INSERT INTO conversation_summaries VALUES(?,?,?,?,?,?,?,?,?)",
        (
            cid1,
            "优化推理代码",
            "preview text",
            "2026-12-30T10:00:00+00:00",
            json.dumps([f"file://{project_dir}"]),
            "IDLE",
            "APP",
            0,
            "",
        ),
    )
    conn.execute(
        "INSERT INTO conversation_summaries VALUES(?,?,?,?,?,?,?,?,?)",
        (
            cid2,
            "",
            "FTS 回退测试任务",
            "2026-12-29T08:00:00+00:00",
            "",
            "IDLE",
            "APP",
            0,
            "",
        ),
    )
    conn.execute(
        "INSERT INTO conversation_summaries VALUES(?,?,?,?,?,?,?,?,?)",
        (
            cid_sub,
            "子代理噪音",
            "sub",
            "2026-12-30T11:00:00+00:00",
            "",
            "IDLE",
            "APP",
            1,
            cid1,
        ),
    )
    conn.execute(
        "INSERT INTO conversation_summaries VALUES(?,?,?,?,?,?,?,?,?)",
        (
            cid_internal,
            "内部工作树",
            "internal",
            "2026-12-30T12:00:00+00:00",
            json.dumps(["file:///Users/test/AutoResearch/data/abc/trees/xyz"]),
            "IDLE",
            "CLI",
            0,
            "",
        ),
    )
    conn.execute(
        "INSERT INTO conversations_fts VALUES(?,?,?,?)",
        (
            cid2,
            0,
            "<USER_REQUEST>\n分析这份实验结果\n</USER_REQUEST>",
            "实验结果已经汇总完毕。",
        ),
    )
    conn.commit()
    conn.close()

    logs_dir = root / "brain" / cid1 / ".system_generated" / "logs"
    logs_dir.mkdir(parents=True)
    transcript = logs_dir / "transcript.jsonl"
    rows = [
        {
            "type": "USER_INPUT",
            "content": "<USER_REQUEST>\n帮我检查 src/app.py\n</USER_REQUEST>\n<ADDITIONAL_METADATA>time</ADDITIONAL_METADATA>",
        },
        {"type": "SYSTEM_MESSAGE", "content": "hidden system msg"},
        {
            "type": "PLANNER_RESPONSE",
            "thinking": "internal thought should not appear",
            "content": "已检查 src/app.py，发现潜在问题，密钥 sk-abcdefgh9876543210 已处理。",
        },
    ]
    transcript.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows), encoding="utf-8")
    (root / "brain" / cid1 / "summary.md").write_text("# 阶段总结\n包含关键结论。", encoding="utf-8")
    return cid1, cid2


class HistoryAndSharingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.home = self.base / "store_home"
        self.project_dir = self.base / "user_project"
        self.project_dir.mkdir(parents=True)
        (self.project_dir / "src").mkdir()
        (self.project_dir / "src" / "app.py").write_text('print("v1")\n', encoding="utf-8")
        (self.project_dir / "README.md").write_text("# Demo Project\n", encoding="utf-8")
        (self.project_dir / ".git").mkdir()
        (self.project_dir / ".git" / "config").write_text("hidden\n", encoding="utf-8")
        (self.project_dir / "node_modules").mkdir()
        (self.project_dir / "node_modules" / "pkg.js").write_text("skip\n", encoding="utf-8")
        self.agy_root = self.base / "fake_agy"
        self.agy_root.mkdir()
        self.cid1, self.cid2 = _seed_agy_root(self.agy_root, self.project_dir)

    def tearDown(self):
        self.tmp.cleanup()

    async def test_agy_history_listing_search_and_detail(self):
        res = await agy_history.listing(roots=[self.agy_root])
        self.assertEqual([x["id"] for x in res["items"]], [self.cid1, self.cid2])
        self.assertEqual(res["items"][0]["cwd"], str(self.project_dir.resolve()))
        self.assertIsNone(res["cursor"])

        filtered = await agy_history.listing(query="推理", roots=[self.agy_root])
        self.assertEqual([x["id"] for x in filtered["items"]], [self.cid1])

        detail1 = await agy_history.detail(self.cid1, roots=[self.agy_root])
        roles = [m["role"] for m in detail1["messages"]]
        self.assertEqual(roles, ["artifact", "user", "assistant"])
        self.assertIn("阶段总结", detail1["messages"][0]["text"])
        self.assertEqual(detail1["messages"][1]["text"], "帮我检查 src/app.py")
        self.assertNotIn("ADDITIONAL_METADATA", detail1["messages"][1]["text"])
        self.assertNotIn("internal thought", detail1["messages"][2]["text"])
        self.assertNotIn("abcdefgh", detail1["messages"][2]["text"])
        self.assertIn("[已隐藏]", detail1["messages"][2]["text"])

        detail2 = await agy_history.detail(self.cid2, roots=[self.agy_root])
        self.assertEqual([m["role"] for m in detail2["messages"]], ["user", "assistant"])
        self.assertEqual(detail2["messages"][0]["text"], "分析这份实验结果")

    def test_validate_shared_dir_and_file_ops(self):
        resolved = validate_shared_dir(str(self.project_dir), self.home)
        self.assertEqual(resolved, str(self.project_dir.resolve()))

        listed = shared_files(resolved)
        self.assertEqual(listed, ["README.md", "src/app.py"])
        self.assertEqual(read_shared(resolved, "src/app.py"), 'print("v1")\n')
        write_shared(resolved, "src/new.py", "x = 1\n")
        self.assertEqual(read_shared(resolved, "src/new.py"), "x = 1\n")

        self.home.mkdir(parents=True, exist_ok=True)
        for bad in (
            str(self.base / "missing_dir"),
            str(self.project_dir / "README.md"),
            "/etc",
            str(Path.home()),
            str(self.home),
        ):
            with self.assertRaises(ValueError):
                validate_shared_dir(bad, self.home)

        fake_home = self.base / "fake_home"
        hidden_cred = fake_home / ".ssh"
        hidden_cred.mkdir(parents=True)
        with patch("pathlib.Path.home", return_value=fake_home):
            with self.assertRaises(ValueError):
                validate_shared_dir(str(hidden_cred), self.home)

    async def test_agents_pass_shared_path_safely(self):
        shared = self.project_dir.resolve()
        codex_agent = Agent(
            "codex", self.base, lambda *_: None, None, readonly=False, shared_path=shared
        )
        codex_agent.request = AsyncMock(
            side_effect=[{}, {"thread": {"id": "t1"}}, {"turn": {"id": "u1"}}]
        )
        codex_agent.write = AsyncMock()
        codex_agent.read = AsyncMock(
            return_value={
                "method": "turn/completed",
                "params": {"turn": {"status": "completed"}},
            }
        )
        await codex_agent.codex("check files")
        start_params = codex_agent.request.await_args_list[1].args[1]
        self.assertEqual(start_params["cwd"], str(shared))
        self.assertEqual(start_params["sandbox"], "read-only")
        self.assertEqual(start_params["approvalPolicy"], "untrusted")

        agy_agent = Agent(
            "antigravity",
            self.base,
            lambda *_: None,
            None,
            readonly=False,
            shared_path=shared,
        )
        spawned = {}

        class DummyProc:
            returncode = 0
            pid = 999999

            async def wait(self):
                return 0

        async def fake_spawn(cmd, cwd, env=None):
            spawned["cmd"] = cmd
            spawned["cwd"] = cwd
            return DummyProc()

        async def fake_acp(prompt):
            agy_agent.out = "ok"

        with (
            patch("backend.agents.binary", return_value="/usr/local/bin/agy"),
            patch("backend.agents.spawn", fake_spawn),
            patch("backend.agents.kill_tree", AsyncMock()),
            patch.object(agy_agent, "stderr", AsyncMock()),
            patch.object(agy_agent, "acp", fake_acp),
        ):
            out = await agy_agent.run("inspect")
        self.assertEqual(out, "ok")
        self.assertIn("--add-dir", spawned["cmd"])
        self.assertIn(str(shared), spawned["cmd"])
        self.assertIn("--sandbox", spawned["cmd"])
        self.assertEqual(spawned["cwd"], shared)

    async def test_engine_shared_write_requires_approval(self):
        store = Store(self.home)
        try:
            engine = Engine(store)
            p = transfer.create(
                store,
                {
                    "source": "codex",
                    "provider": "antigravity",
                    "name": "跨端共享测试",
                    "brief": "请检查并优化 src/app.py",
                    "share_path": True,
                    "cwd": str(self.project_dir),
                },
            )
            self.assertEqual(p["shared_path"], str(self.project_dir.resolve()))
            self.assertEqual(p["panes"][0]["provider"], "antigravity")

            seen_prompts = []

            async def mock_run(agent, prompt):
                seen_prompts.append((agent.shared_path, prompt))
                return '建议更新：\n```shared:src/app.py\nprint("v2")\n```'

            async def wait_approval():
                for _ in range(100):
                    if p["pending"]:
                        return p["pending"][0]["id"]
                    await asyncio.sleep(0.02)
                self.fail("Expected shared file approval request")

            with patch.object(Agent, "run", mock_run):
                # 1. Deny write -> original file untouched
                engine.chat(p, 0, "请修改 app.py")
                key = await wait_approval()
                self.assertIn("src/app.py", p["pending"][0]["title"])
                engine.answer(p, key, False)
                await asyncio.gather(*list(engine.jobs.values()))
                self.assertEqual(
                    (self.project_dir / "src" / "app.py").read_text(encoding="utf-8"),
                    'print("v1")\n',
                )
                self.assertEqual(seen_prompts[-1][0], self.project_dir.resolve())
                self.assertIn("src/app.py", seen_prompts[-1][1])

                # 2. Approve write -> original file updated atomically
                engine.chat(p, 0, "再次修改 app.py")
                key = await wait_approval()
                engine.answer(p, key, True)
                await asyncio.gather(*list(engine.jobs.values()))
                self.assertEqual(
                    (self.project_dir / "src" / "app.py").read_text(encoding="utf-8"),
                    'print("v2")\n',
                )
        finally:
            store.db.close()

    def test_http_endpoints_history_handoff_and_shared_read(self):
        connect = sqlite3.connect
        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        with (
            patch(
                "backend.storage.sqlite3.connect",
                lambda *args: connect(*args, check_same_thread=False),
            ),
            TestClient(create_app(self.home), base_url=URL) as client,
        ):
            r = client.post(
                "/session", headers={**headers, "X-Research-Client": "1"}
            )
            self.assertEqual(r.status_code, 200)

            # Create dual-pane shared handoff task
            res = client.post(
                "/api/handoff_create",
                headers=headers,
                json={
                    "source": "codex",
                    "provider": "dual",
                    "name": "双栏同目录协作",
                    "brief": "来自 Codex 的任务上下文",
                    "share_path": True,
                    "cwd": str(self.project_dir),
                },
            )
            self.assertEqual(res.status_code, 200, res.text)
            body = res.json()
            pid = body["id"]
            self.assertEqual(body["shared_path"], str(self.project_dir.resolve()))
            self.assertTrue(body["shared_exists"])
            self.assertEqual(body["shared_files"], ["README.md", "src/app.py"])
            self.assertTrue(body["transfer"]["dual"])
            self.assertEqual(
                [body["panes"][0]["provider"], body["panes"][1]["provider"]],
                ["codex", "antigravity"],
            )

            # Read file in shared directory
            rd = client.post(
                "/api/shared_read",
                headers=headers,
                json={"pid": pid, "path": "README.md"},
            )
            self.assertEqual(rd.status_code, 200)
            self.assertIn("Demo Project", rd.json()["text"])

            # Reject path traversal on shared_read
            bad_rd = client.post(
                "/api/shared_read",
                headers=headers,
                json={"pid": pid, "path": "../outside.txt"},
            )
            self.assertEqual(bad_rd.status_code, 400)

            # Unbind shared path
            unbind = client.post(
                "/api/set_shared_path",
                headers=headers,
                json={"pid": pid, "path": ""},
            )
            self.assertEqual(unbind.status_code, 200)
            self.assertEqual(unbind.json()["shared_path"], "")
            self.assertEqual(unbind.json()["shared_files"], [])

            # List & read yanxu local history
            hl = client.post(
                "/api/history_list",
                headers=headers,
                json={"source": "yanxu", "query": "双栏"},
            )
            self.assertEqual(hl.status_code, 200)
            self.assertTrue(any(x["id"] == pid for x in hl.json()["items"]))
            hd = client.post(
                "/api/history_detail",
                headers=headers,
                json={"source": "yanxu", "id": pid},
            )
            self.assertEqual(hd.status_code, 200)
            self.assertEqual(hd.json()["id"], pid)

            # Harness mode switch & validation
            hm = client.post(
                "/api/set_harness",
                headers=headers,
                json={"pid": pid, "mode": "plan"},
            )
            self.assertEqual(hm.status_code, 200)
            self.assertEqual(hm.json()["harness"], "plan")
            bad_hm = client.post(
                "/api/set_harness",
                headers=headers,
                json={"pid": pid, "mode": "invalid_phase"},
            )
            self.assertEqual(bad_hm.status_code, 400)
            clear_hm = client.post(
                "/api/set_harness",
                headers=headers,
                json={"pid": pid, "mode": ""},
            )
            self.assertEqual(clear_hm.status_code, 200)
            self.assertEqual(clear_hm.json()["harness"], "")

    async def test_harness_mode_and_bundled_skill_pack(self):
        store = Store(self.home)
        try:
            engine = Engine(store)
            p = store.create("Harness 测试", "功能需求", kind="general")
            p["harness"] = "review"
            with patch("backend.skills.native", new=AsyncMock(return_value=[])):
                loaded = await engine.catalog.load(True)
            names = {x["name"] for x in loaded["items"]}
            self.assertIn("harness-plan", names)
            self.assertIn("harness-review", names)
            self.assertIn("apple-design", names)
            self.assertIn("frontend-design", names)

            captured = []

            async def mock_run(agent, prompt):
                captured.append((agent.ro, prompt))
                return "独立审查通过，无必改项。"

            with (
                patch("backend.skills.native", new=AsyncMock(return_value=[])),
                patch.object(Agent, "run", mock_run),
            ):
                engine.chat(p, 0, "请审查当前方案")
                await asyncio.gather(*list(engine.jobs.values()))
            self.assertEqual(len(captured), 1)
            # Harness review mode must enforce read-only execution and load harness-review instructions
            self.assertTrue(captured[0][0])
            self.assertIn("Harness 独立审查模式", captured[0][1])
            self.assertIn("harness-review", captured[0][1])
        finally:
            store.db.close()

    async def test_codex_effort_and_stale_session_recovery(self):
        # 1. Fresh thread passes model & effort in turn/start (exact 3 RPCs)
        a = Agent(
            "codex",
            self.base,
            lambda *_: None,
            None,
            readonly=False,
            model="gpt-6.3-astra",
            effort="ultra",
        )
        a.request = AsyncMock(
            side_effect=[{}, {"thread": {"id": "t-ultra"}}, {"turn": {"id": "u1"}}]
        )
        a.write = AsyncMock()
        a.read = AsyncMock(
            return_value={
                "method": "turn/completed",
                "params": {"turn": {"status": "completed"}},
            }
        )
        await a.codex("deep task")
        self.assertEqual(a.request.await_count, 3)
        turn_params = a.request.await_args_list[2].args[1]
        self.assertEqual(turn_params["effort"], "ultra")
        self.assertEqual(turn_params["model"], "gpt-6.3-astra")

        # 2. Stale / locked session on thread/resume MUST fail closed (never silently start a blank thread!)
        b = Agent(
            "codex",
            self.base,
            lambda *_: None,
            None,
            readonly=False,
            session="stale-tid",
            effort="xhigh",
        )
        b.request = AsyncMock(
            side_effect=[
                {},
                Failure("thread not found", "crash"),
            ]
        )
        b.write = AsyncMock()
        with self.assertRaises(Failure) as cm_lost:
            await b.codex("recover")
        self.assertEqual(cm_lost.exception.kind, "session_lost")
        self.assertEqual(b.sid, "stale-tid")
        self.assertEqual(b.request.await_count, 2)

        c = Agent(
            "codex",
            self.base,
            lambda *_: None,
            None,
            readonly=False,
            session="locked-tid",
        )
        c.request = AsyncMock(
            side_effect=[
                {},
                Failure("thread locked-tid already has an active writer", "crash"),
            ]
        )
        c.write = AsyncMock()
        with self.assertRaises(Failure) as cm_lock:
            await c.codex("locked")
        self.assertEqual(cm_lock.exception.kind, "session_locked")
        self.assertEqual(c.sid, "locked-tid")
        self.assertEqual(c.request.await_count, 2)

    async def test_acp_thought_level_and_fallback(self):
        # 1. Exact xhigh supported by gemini-helium
        a = Agent(
            "antigravity",
            self.base,
            lambda *_: None,
            None,
            readonly=False,
            model="gemini-helium",
            effort="xhigh",
        )
        a.request = AsyncMock(
            side_effect=[
                {},
                {"sessionId": "s1", "configOptions": []},
                {
                    "configOptions": [
                        {
                            "id": "thought_level",
                            "options": [
                                {"value": "low"},
                                {"value": "medium"},
                                {"value": "high"},
                                {"value": "xhigh"},
                            ],
                        }
                    ]
                },
                {},
                {"stopReason": "end_turn"},
            ]
        )
        await a.acp("hi")
        self.assertEqual(
            a.request.await_args_list[3].args[1],
            {"sessionId": "s1", "configId": "thought_level", "value": "xhigh"},
        )

        # 2. Downgrade xhigh -> high when model only supports up to high (gemini-4-carbon)
        b = Agent(
            "antigravity",
            self.base,
            lambda *_: None,
            None,
            readonly=False,
            model="gemini-4-carbon",
            effort="xhigh",
        )
        b.request = AsyncMock(
            side_effect=[
                {},
                {"sessionId": "s2", "configOptions": []},
                {
                    "configOptions": [
                        {
                            "id": "thought_level",
                            "options": [
                                {"value": "low"},
                                {"value": "medium"},
                                {"value": "high"},
                            ],
                        }
                    ]
                },
                {},
                {"stopReason": "end_turn"},
            ]
        )
        await b.acp("hi")
        self.assertEqual(
            b.request.await_args_list[3].args[1],
            {"sessionId": "s2", "configId": "thought_level", "value": "high"},
        )

        # 3. Skip thought_level cleanly when model (Orchestrator) does not expose it
        c = Agent(
            "antigravity",
            self.base,
            lambda *_: None,
            None,
            readonly=False,
            model="gemini-pro-orchestrator",
            effort="high",
        )
        c.request = AsyncMock(
            side_effect=[
                {},
                {"sessionId": "s3", "configOptions": [{"id": "model", "options": []}]},
                {"configOptions": [{"id": "model", "options": []}]},
                {"stopReason": "end_turn"},
            ]
        )
        await c.acp("hi")
        methods = [call.args[0] for call in c.request.await_args_list]
        self.assertEqual(
            methods,
            ["initialize", "session/new", "session/set_config_option", "session/prompt"],
        )

    async def test_codex_quota_error_formatting(self):
        a = Agent("codex", self.base, lambda *_: None, None)
        a.enabled = True
        with self.assertRaises(Failure) as ctx:
            await a.event(
                {
                    "method": "error",
                    "params": {
                        "willRetry": False,
                        "error": {
                            "message": "You’ve hit your usage limit. Upgrade to Pro or try again at 6:41 PM.",
                            "codexErrorInfo": "usageLimitExceeded",
                        },
                    },
                }
            )
        self.assertEqual(ctx.exception.kind, "quota")
        self.assertIn("Codex 账户额度已用尽", str(ctx.exception))
        self.assertIn("6:41 PM", str(ctx.exception))

    async def test_http_pane_effort_preserves_session_and_clear_error(self):
        connect = sqlite3.connect
        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        with patch(
            "backend.storage.sqlite3.connect",
            lambda *args: connect(*args, check_same_thread=False),
        ):
            app = create_app(self.home)
            with TestClient(app, base_url=URL) as client:
                self.assertEqual(
                    client.post(
                        "/session", headers={**headers, "X-Research-Client": "1"}
                    ).status_code,
                    200,
                )
                st = client.post("/api/state", headers=headers, json={}).json()
                pid = st["id"]
                proj = app.state.engine.store.projects[pid]
                proj["sessions"][0] = "keep-session-id"
                proj["error"] = "旧限额提示"

                # Changing only effort keeps existing session alive
                r1 = client.post(
                    "/api/pane",
                    headers=headers,
                    json={"pid": pid, "slot": 0, "effort": "ultra"},
                )
                self.assertEqual(r1.status_code, 200, r1.text)
                self.assertEqual(r1.json()["panes"][0]["effort"], "ultra")
                self.assertTrue(r1.json()["sessions"][0])

                # Invalid effort rejected
                bad = client.post(
                    "/api/pane",
                    headers=headers,
                    json={"pid": pid, "slot": 0, "effort": "bad!effort"},
                )
                self.assertEqual(bad.status_code, 400)

                # Clear error endpoint wipes error cleanly
                cl = client.post("/api/clear_error", headers=headers, json={"pid": pid})
                self.assertEqual(cl.status_code, 200)
                self.assertEqual(cl.json()["error"], "")

                # Changing model/role/skills PRESERVES existing session (non-destructive!)
                r2 = client.post(
                    "/api/pane",
                    headers=headers,
                    json={"pid": pid, "slot": 0, "model": "gpt-6.3-astra", "effort": "ultra"},
                )
                self.assertEqual(r2.status_code, 200)
                self.assertTrue(r2.json()["sessions"][0])

                # Only changing provider resets underlying session (and carries context when messages exist)
                proj["logs"][0].append(
                    {"id": "m1", "at": 1.0, "kind": "user", "text": "前序问题", "provider": "codex"}
                )
                r3 = client.post(
                    "/api/pane",
                    headers=headers,
                    json={"pid": pid, "slot": 0, "provider": "antigravity", "carry_context": True},
                )
                self.assertEqual(r3.status_code, 200)
                self.assertFalse(r3.json()["sessions"][0])
                self.assertTrue(r3.json()["pane_meta"][0]["has_pending_context"])

                # Research project settings persist codex_effort and antigravity_effort
                research = next(
                    x for x in st["projects"] if x["kind"] == "research" and not x["demo"]
                )
                rs = client.post(
                    "/api/state", headers=headers, json={"pid": research["id"]}
                ).json()
                new_settings = {
                    **rs["settings"],
                    "codex_effort": "max",
                    "antigravity_effort": "xhigh",
                }
                saved = client.post(
                    "/api/settings",
                    headers=headers,
                    json={"pid": research["id"], "settings": new_settings},
                )
                self.assertEqual(saved.status_code, 200, saved.text)
                self.assertEqual(saved.json()["settings"]["codex_effort"], "max")
                self.assertEqual(saved.json()["settings"]["antigravity_effort"], "xhigh")

        # Engine.chat forwards pane effort to Agent.effort
        store = Store(self.home)
        try:
            engine = Engine(store)
            p = store.create("Effort 透传", "", kind="general")
            p["panes"][0]["effort"] = "persistent"
            seen = []

            async def mock_run(agent, prompt):
                seen.append(agent.effort)
                return "ok"

            with patch.object(Agent, "run", mock_run):
                engine.chat(p, 0, "测试推理等级")
                await asyncio.gather(*list(engine.jobs.values()))
            self.assertEqual(seen, ["persistent"])
        finally:
            store.db.close()

    def test_clean_history_titles_strip_markdown_and_pasted_headers(self):
        raw_pasted = (
            "# Files pasted by the user:\n"
            "## src/app.py\n```python\nprint(1)\n```\n\n"
            "## My request:\n# 请帮我排查这个接口为什么超时\n更多细节…"
        )
        t1 = codex_history._clean_title("", raw_pasted)
        self.assertEqual(t1, "请帮我排查这个接口为什么超时")
        t2 = codex_history._clean_title("# Files pasted by the user:\n\n修复构建错误", "")
        self.assertEqual(t2, "修复构建错误")
        t3 = agy_history._clean_title("", raw_pasted)
        self.assertEqual(t3, "请帮我排查这个接口为什么超时")

    async def test_permissions_readonly_auto_and_one_click_rollback(self):
        store = Store(self.home)
        try:
            engine = Engine(store)
            p = store.create("权限与回滚", "", kind="general")
            store.put(p, "notes/doc.md", "v1\n")

            async def mock_propose(agent, prompt):
                return "建议修改：\n```file:notes/doc.md\nv2\n```\n```file:notes/brand_new.md\nhello\n```"

            # 1. readonly blocks all writes
            p["permission"] = "readonly"
            with patch.object(Agent, "run", mock_propose):
                engine.chat(p, 0, "改文件")
                await asyncio.gather(*list(engine.jobs.values()))
            self.assertEqual(store.read(p, "notes/doc.md"), "v1\n")
            self.assertEqual(store.read(p, "notes/brand_new.md"), "")

            # 2. auto applies writes and records reversible snapshots
            p["permission"] = "auto"
            with patch.object(Agent, "run", mock_propose):
                engine.chat(p, 0, "自动改文件")
                await asyncio.gather(*list(engine.jobs.values()))
            self.assertEqual(store.read(p, "notes/doc.md"), "v2\n")
            self.assertEqual(store.read(p, "notes/brand_new.md"), "hello\n")
            self.assertEqual(len(p["file_history"]), 2)

            # 3. 1-click rollback restores existing file & removes newly created file
            doc_id = next(x["id"] for x in p["file_history"] if x["path"] == "notes/doc.md")
            new_id = next(x["id"] for x in p["file_history"] if x["path"] == "notes/brand_new.md")
            engine.rollback_change(p, doc_id)
            engine.rollback_change(p, new_id)
            self.assertEqual(store.read(p, "notes/doc.md"), "v1\n")
            self.assertEqual(store.read(p, "notes/brand_new.md"), "")
            self.assertTrue(all(x["rolled_back"] for x in p["file_history"]))
        finally:
            store.db.close()

    def test_git_worktree_isolation_diff_apply_and_discard(self):
        repo_dir = self.base / "shared_git_repo"
        repo_dir.mkdir(parents=True)
        git(repo_dir, "init", "-q")
        (repo_dir / "app.py").write_text("x = 1\n", encoding="utf-8")
        git(repo_dir, "add", "app.py")
        git(repo_dir, "commit", "-qm", "init")
        self.assertTrue(worktree.is_git_repo(repo_dir))

        wt0 = worktree.ensure_pane_worktree(self.home, "pid1", 0, repo_dir)
        wt1 = worktree.ensure_pane_worktree(self.home, "pid1", 1, repo_dir)
        self.assertIsNotNone(wt0)
        self.assertIsNotNone(wt1)
        self.assertNotEqual(wt0["path"], wt1["path"])

        # Pane 0 and Pane 1 write different content without overwriting each other or main repo
        write_shared(wt0["path"], "app.py", "x = 100\n")
        write_shared(wt1["path"], "app.py", "x = 200\n")
        self.assertEqual((repo_dir / "app.py").read_text(encoding="utf-8"), "x = 1\n")
        self.assertIn("x = 100", worktree.worktree_diff(self.home, "pid1", 0))

        listed = worktree.list_pane_worktrees(self.home, "pid1", repo_dir)
        self.assertEqual(len(listed), 2)
        self.assertTrue(all(x["dirty"] for x in listed))

        applied = worktree.apply_worktree_to_shared(self.home, "pid1", 0, repo_dir)
        self.assertEqual(len(applied), 1)
        self.assertEqual((repo_dir / "app.py").read_text(encoding="utf-8"), "x = 100\n")
        self.assertEqual(read_shared(wt1["path"], "app.py"), "x = 200\n")

        worktree.remove_pane_worktree(self.home, "pid1", 0, repo_dir)
        worktree.remove_pane_worktree(self.home, "pid1", 1, repo_dir)
        self.assertEqual(worktree.list_pane_worktrees(self.home, "pid1", repo_dir), [])

    async def test_github_skill_url_parser_and_preview_apply_flow(self):
        self.assertEqual(
            parse_github_url("https://github.com/anthropics/skills"),
            {"kind": "tree", "owner": "anthropics", "repo": "skills", "ref": "", "path": ""},
        )
        self.assertEqual(
            parse_github_url("emilkowalski/skills/skills/apple-design"),
            {"kind": "tree", "owner": "emilkowalski", "repo": "skills", "ref": "", "path": "skills/apple-design"},
        )
        self.assertEqual(
            parse_github_url("https://raw.githubusercontent.com/a/b/main/skills/demo/SKILL.md"),
            {"kind": "file", "owner": "a", "repo": "b", "ref": "main", "path": "skills/demo/SKILL.md"},
        )
        with self.assertRaises(ValueError):
            parse_github_url("https://evil.example.com/foo/SKILL.md")

        store = Store(self.home)
        try:
            engine = Engine(store)
            fake_skill_md = "---\nname: demo-gh-skill\ndescription: A test skill\n---\n# Follow steps\n1. Check everything.\n"

            class FakeResp:
                def __init__(self, body: bytes):
                    self.body = body
                def read(self, n=-1):
                    return self.body[:n] if n > 0 else self.body
                def __enter__(self):
                    return self
                def __exit__(self, *a):
                    return False

            def fake_urlopen(req, timeout=14):
                url = req.full_url
                if url.endswith("/repos/acme/my-skills"):
                    return FakeResp(json.dumps({"default_branch": "main", "license": {"spdx_id": "MIT"}}).encode())
                if "git/trees/" in url:
                    return FakeResp(json.dumps({"tree": [{"type": "blob", "path": "skills/demo-gh-skill/SKILL.md"}]}).encode())
                return FakeResp(fake_skill_md.encode())

            with (
                patch("urllib.request.urlopen", fake_urlopen),
                patch("backend.skills.native", new=AsyncMock(return_value=[])),
            ):
                preview = await engine.catalog.install_github_preview("https://github.com/acme/my-skills")
                self.assertEqual(preview["repo"], "acme/my-skills")
                self.assertEqual(preview["license"], "MIT")
                self.assertEqual(len(preview["items"]), 1)
                self.assertEqual(preview["items"][0]["status"], "new")
                self.assertIn("+1. Check everything.", preview["items"][0]["diff"])
                # Nothing written before apply
                self.assertFalse((self.home / "skills_github").exists())

                applied = await engine.catalog.install_github_apply(preview["token"], ["demo-gh-skill"])
                self.assertEqual(applied["installed"], ["demo-gh-skill"])
                installed_item = next(x for x in applied["items"] if x["name"] == "demo-gh-skill")
                self.assertEqual(installed_item["repo"], "acme/my-skills")
                self.assertEqual(installed_item["license"], "MIT")
                self.assertEqual(installed_item["version"], "main")
        finally:
            store.db.close()

    async def test_split_skill_once_vs_fresh_context_and_align_retry_doctor(self):
        connect = sqlite3.connect
        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        with patch(
            "backend.storage.sqlite3.connect",
            lambda *args: connect(*args, check_same_thread=False),
        ):
            app = create_app(self.home)
            with TestClient(app, base_url=URL) as client:
                client.post("/session", headers={**headers, "X-Research-Client": "1"})
                st = client.post("/api/state", headers=headers, json={}).json()
                pid = st["id"]

                # Align effort across panes 0 & 1 without wiping sessions
                proj = app.state.engine.store.projects[pid]
                proj["sessions"][0] = "s0"
                proj["sessions"][1] = "s1"
                al = client.post(
                    "/api/align_effort",
                    headers=headers,
                    json={"pid": pid, "slots": [0, 1], "effort": "high"},
                )
                self.assertEqual(al.status_code, 200)
                self.assertEqual(al.json()["panes"][0]["effort"], "high")
                self.assertEqual(al.json()["panes"][1]["effort"], "high")
                self.assertEqual(al.json()["sessions"][:2], [True, True])

                # Permission switch
                pm = client.post(
                    "/api/set_permission",
                    headers=headers,
                    json={"pid": pid, "permission": "readonly"},
                )
                self.assertEqual(pm.status_code, 200)
                self.assertEqual(pm.json()["permission"], "readonly")

                # Doctor endpoint (mocked)
                fake_doc = {
                    "server": {"status": "ok", "host": "127.0.0.1:8765", "home": str(self.home), "gitVersion": "git 2.40"},
                    "clients": {
                        "codex": {"provider": "codex", "status": "ok"},
                        "antigravity": {"provider": "antigravity", "status": "ok"},
                    },
                }
                with patch("backend.server.diagnose_all", new=AsyncMock(return_value=fake_doc)):
                    doc = client.post("/api/doctor", headers=headers, json={"pid": pid, "refresh": True})
                    self.assertEqual(doc.status_code, 200)
                    self.assertEqual(doc.json()["clients"]["codex"]["status"], "ok")

        # Separate skill-once from fresh_context
        store = Store(self.home)
        try:
            engine = Engine(store)
            p = store.create("拆分语境", "", kind="general")
            p["sessions"][0] = "existing-sid"
            seen_sids = []

            async def mock_run(agent, prompt):
                seen_sids.append(agent.sid)
                agent.sid = "updated-sid"
                return "ok"

            with patch.object(Agent, "run", mock_run):
                # once=[] with fresh_context=False MUST keep existing session
                engine.chat(p, 0, "保留上下文", once=[], fresh_context=False)
                await asyncio.gather(*list(engine.jobs.values()))
                self.assertEqual(seen_sids[-1], "existing-sid")
                self.assertEqual(p["sessions"][0], "updated-sid")

                # fresh_context=True MUST isolate context without overwriting saved session
                engine.chat(p, 0, "独立语境", once=[], fresh_context=True)
                await asyncio.gather(*list(engine.jobs.values()))
                self.assertIsNone(seen_sids[-1])
                self.assertEqual(p["sessions"][0], "updated-sid")

                # retry replays last turn cleanly
                engine.retry(p, 0)
                await asyncio.gather(*list(engine.jobs.values()))
                self.assertIsNone(seen_sids[-1])
        finally:
            store.db.close()

    async def test_direct_resume_open_and_inject_into_existing_chat(self):
        connect = sqlite3.connect
        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        fake_repo = self.home.parent / "paper-repo"
        fake_repo.mkdir(exist_ok=True)
        (fake_repo / "paper.tex").write_text("draft v1\n", encoding="utf-8")

        fake_codex_detail = {
            "id": "11111111-1111-1111-1111-111111111111",
            "title": "论文分析",
            "cwd": str(fake_repo),
            "updated": 1798600000,
            "source": "codex",
            "model": "gpt-6.3-astra",
            "native_resumable": True,
            "messages": [
                {"role": "user", "text": "帮我分析这篇论文的核心方法"},
                {"role": "assistant", "text": "核心方法是对比蒸馏与熵正则。"},
            ],
            "truncated": False,
        }
        with patch(
            "backend.storage.sqlite3.connect",
            lambda *args: connect(*args, check_same_thread=False),
        ):
            app = create_app(self.home)
            with TestClient(app, base_url=URL) as client:
                client.post("/session", headers={**headers, "X-Research-Client": "1"})
                with patch(
                    "backend.codex_history.detail",
                    new=AsyncMock(return_value=fake_codex_detail),
                ):
                    # 1. Open directly -> binds REAL Codex threadId, loads messages, reuses on 2nd open
                    r1 = client.post(
                        "/api/history_open",
                        headers=headers,
                        json={"source": "codex", "id": fake_codex_detail["id"], "share_path": True},
                    )
                    self.assertEqual(r1.status_code, 200, r1.text)
                    d1 = r1.json()
                    self.assertEqual(d1["name"], "论文分析")
                    self.assertTrue(d1["sessions"][0])
                    self.assertEqual(d1["pane_meta"][0]["native_mode"], "native")
                    self.assertEqual(d1["pane_meta"][0]["native_id"], fake_codex_detail["id"])
                    self.assertEqual(len(d1["logs"][0]), 2)
                    self.assertEqual(
                        app.state.engine.store.projects[d1["id"]]["sessions"][0],
                        fake_codex_detail["id"],
                    )

                    # Re-opening same Codex session reuses existing task without duplicating
                    r2 = client.post(
                        "/api/history_open",
                        headers=headers,
                        json={"source": "codex", "id": fake_codex_detail["id"], "share_path": True},
                    )
                    self.assertEqual(r2.status_code, 200)
                    self.assertEqual(r2.json()["id"], d1["id"])

                    # 2. Inject context from another conversation A into EXISTING conversation B (preserves B's session!)
                    r_inj = client.post(
                        "/api/history_inject",
                        headers=headers,
                        json={
                            "source": "antigravity",
                            "sourceId": "22222222-2222-2222-2222-222222222222",
                            "source_title": "实验方案",
                            "target_type": "existing_yanxu",
                            "target_pid": d1["id"],
                            "target_slot": 0,
                            "brief": "【助手】\n建议补充消融实验表 2。",
                            "share_path": False,
                        },
                    )
                    self.assertEqual(r_inj.status_code, 200, r_inj.text)
                    d_inj = r_inj.json()
                    self.assertEqual(d_inj["id"], d1["id"])
                    self.assertTrue(d_inj["pane_meta"][0]["has_pending_context"])
                    self.assertEqual(
                        app.state.engine.store.projects[d1["id"]]["sessions"][0],
                        fake_codex_detail["id"],
                    )

                    # 3. Verify sending consumes pending_context and calls Agent with exact native threadId
                    seen = []

                    async def mock_run(agent, prompt):
                        seen.append((agent.sid, prompt))
                        return "已结合消融建议继续分析。"

                    with patch.object(Agent, "run", mock_run):
                        p_obj = app.state.engine.store.projects[d1["id"]]
                        app.state.engine.chat(p_obj, 0, "请更新第 3 节")
                        await asyncio.gather(*list(app.state.engine.jobs.values()))
                    self.assertEqual(seen[0][0], fake_codex_detail["id"])
                    self.assertIn("建议补充消融实验表 2", seen[0][1])
                    self.assertEqual(p_obj["pane_meta"][0]["pending_context"], "")

    async def test_audit_safety_fixes_review_readonly_forward_session_reset_and_worktree_guards(self):
        # 1. Review mode + permission="auto" MUST NOT write files to disk!
        store = Store(self.home)
        try:
            engine = Engine(store)
            shared = self.home.parent / "review-guard-dir"
            shared.mkdir(exist_ok=True)
            (shared / "target.py").write_text("orig = 1\n", encoding="utf-8")
            p = store.create("审查安全", "", kind="general", shared_path=str(shared))
            p["permission"] = "auto"
            p["harness"] = "review"

            async def mock_try_write(agent, prompt):
                return "审查意见\n```shared:target.py\norig = 999\n```\n```file:notes/bad.md\nshould not write\n```"

            with patch.object(Agent, "run", mock_try_write):
                engine.chat(p, 0, "审查 target.py")
                await asyncio.gather(*list(engine.jobs.values()))
            self.assertEqual((shared / "target.py").read_text(encoding="utf-8"), "orig = 1\n")
            self.assertFalse((store.base(p) / "notes/bad.md").exists())

            # 2. Forward with keep_context=True MUST enter target's real session and persist sessions[target]
            p2 = store.create("转发入会话", "", kind="general")
            p2["sessions"][1] = "target-real-sid"
            seen_fwd = []

            async def mock_fwd(agent, prompt):
                seen_fwd.append((agent.sid, agent.ro))
                agent.sid = "target-real-sid-v2"
                return "已接手并写入记忆"

            with patch.object(Agent, "run", mock_fwd):
                engine.chat(p2, 1, "继续写", source="A 的方案", keep_context=True, readonly_override=False)
                await asyncio.gather(*list(engine.jobs.values()))
            self.assertEqual(seen_fwd, [("target-real-sid", False)])
            self.assertEqual(p2["sessions"][1], "target-real-sid-v2")
            self.assertEqual(p2["last_turns"][1]["text"], "继续写")
            self.assertEqual(p2["last_turns"][1]["source"], "A 的方案")

            # 3. Rollback MUST refuse to overwrite newer manual edits made after AI write
            p3 = store.create("回滚冲突保护", "", kind="general", shared_path=str(shared))
            p3["permission"] = "auto"
            cid = engine.record_file_change(
                p3, 0, "shared", "target.py", "orig = 1\n", "orig = 2\n", True, target_dir=str(shared)
            )
            (shared / "target.py").write_text("orig = 3  # manual user edit\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                engine.rollback_change(p3, cid)
            self.assertEqual(
                (shared / "target.py").read_text(encoding="utf-8"),
                "orig = 3  # manual user edit\n",
            )
        finally:
            store.db.close()

        # 4. Worktree switching across Git repos MUST NEVER reuse old repo's worktree,
        #    and apply_worktree_to_shared MUST refuse to overwrite newer user edits in main dir!
        import subprocess
        repo_a = self.home.parent / "wt-repo-a"
        repo_b = self.home.parent / "wt-repo-b"
        for repo, fname, content in [
            (repo_a, "a.py", "x = 1\n"),
            (repo_b, "b.py", "y = 1\n"),
        ]:
            repo.mkdir(exist_ok=True)
            subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
            subprocess.run(["git", "config", "user.email", "t@local"], cwd=repo, check=True)
            subprocess.run(["git", "config", "user.name", "t"], cwd=repo, check=True)
            (repo / fname).write_text(content, encoding="utf-8")
            subprocess.run(["git", "add", fname], cwd=repo, check=True)
            subprocess.run(["git", "commit", "-qm", "init"], cwd=repo, check=True)

        wt_a = worktree.ensure_pane_worktree(self.home, "pid-switch", 0, repo_a)
        self.assertIsNotNone(wt_a)
        self.assertTrue((Path(wt_a["path"]) / "a.py").is_file())
        # Switching to repo_b must detach repo_a worktree and create a fresh repo_b worktree
        wt_b = worktree.ensure_pane_worktree(self.home, "pid-switch", 0, repo_b)
        self.assertIsNotNone(wt_b)
        self.assertTrue((Path(wt_b["path"]) / "b.py").is_file())
        self.assertFalse((Path(wt_b["path"]) / "a.py").exists())
        # Modify b.py in worktree AND independently modify b.py in main repo_b -> apply MUST refuse!
        (Path(wt_b["path"]) / "b.py").write_text("y = 2  # ai\n", encoding="utf-8")
        (repo_b / "b.py").write_text("y = 99  # user later edit\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            worktree.apply_worktree_to_shared(self.home, "pid-switch", 0, repo_b)
        self.assertEqual((repo_b / "b.py").read_text(encoding="utf-8"), "y = 99  # user later edit\n")
        worktree.remove_all_worktrees(self.home, "pid-switch", repo_b)

    def test_new_session_clears_last_turns_and_delete_project(self):
        connect = sqlite3.connect
        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        with patch(
            "backend.storage.sqlite3.connect",
            lambda *args: connect(*args, check_same_thread=False),
        ):
            app = create_app(self.home)
            with TestClient(app, base_url=URL) as client:
                client.post("/session", headers={**headers, "X-Research-Client": "1"})
                st1 = client.post("/api/state", headers=headers, json={}).json()
                pid1 = st1["id"]
                proj1 = app.state.engine.store.projects[pid1]
                proj1["last_turns"][0] = {"text": "旧任务", "at": 1.0}
                ns = client.post("/api/new_session", headers=headers, json={"pid": pid1, "slot": 0})
                self.assertEqual(ns.status_code, 200)
                self.assertFalse(ns.json()["last_turns"][0])

                # Cannot delete the last remaining general project
                d_fail = client.post("/api/delete_project", headers=headers, json={"pid": pid1, "target_pid": pid1})
                self.assertEqual(d_fail.status_code, 400)

                # Create second task then delete it cleanly
                st2 = client.post(
                    "/api/create",
                    headers=headers,
                    json={"kind": "general", "name": "临时对话", "brief": ""},
                ).json()
                d_ok = client.post(
                    "/api/delete_project",
                    headers=headers,
                    json={"pid": st2["id"], "target_pid": st2["id"]},
                )
                self.assertEqual(d_ok.status_code, 200)
                self.assertEqual(d_ok.json()["id"], pid1)

    async def test_claude_history_listing_detail_and_stream_resume_fail_closed(self):
        from backend import claude_history
        from backend.agents import models

        c_root = self.home.parent / "fake-claude-projects"
        proj_dir = c_root / "-tmp-demo"
        proj_dir.mkdir(parents=True, exist_ok=True)
        cwd_dir = self.home.parent / "claude-cwd"
        cwd_dir.mkdir(exist_ok=True)
        sid = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        (proj_dir / f"{sid}.jsonl").write_text(
            "\n".join(
                [
                    json.dumps(
                        {
                            "type": "user",
                            "sessionId": sid,
                            "cwd": str(cwd_dir),
                            "timestamp": "2026-12-30T10:00:00Z",
                            "message": {"role": "user", "content": "# Refactor auth\nPlease inspect login.py"},
                        }
                    ),
                    json.dumps(
                        {
                            "type": "assistant",
                            "sessionId": sid,
                            "cwd": str(cwd_dir),
                            "timestamp": "2026-12-30T10:01:00Z",
                            "message": {
                                "role": "assistant",
                                "model": "claude-sonnet-4-6",
                                "content": [{"type": "text", "text": "Found two token refresh edge cases."}],
                            },
                        }
                    ),
                ]
            ),
            encoding="utf-8",
        )
        listed = await claude_history.listing(root=c_root)
        self.assertEqual(len(listed["items"]), 1)
        self.assertEqual(listed["items"][0]["id"], sid)
        self.assertEqual(listed["items"][0]["title"], "Refactor auth")
        self.assertTrue(listed["items"][0]["native_resumable"])
        det = await claude_history.detail(sid, root=c_root)
        self.assertEqual(len(det["messages"]), 2)
        self.assertEqual(det["model"], "claude-sonnet-4-6")

        # Claude models catalog returns 5-tier effort options
        m = await models("claude", self.base)
        self.assertGreaterEqual(len(m["items"]), 3)
        self.assertEqual([e["id"] for e in m["items"][0]["efforts"]], ["low", "medium", "high", "xhigh", "max"])

    async def test_multipane_live_shared_context_delta_and_one_click_handoff(self):
        connect = sqlite3.connect
        captured: list[tuple[int, str]] = []

        async def fake_run(agent_self, prompt):
            captured.append((0 if agent_self.who == "codex" else 1, prompt))
            reply = f"reply-from-{agent_self.who}-#{len(captured)}"
            agent_self.sid = f"sid-{agent_self.who}"
            return reply

        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        with (
            patch(
                "backend.storage.sqlite3.connect",
                lambda *args: connect(*args, check_same_thread=False),
            ),
            patch("backend.engine.Agent.run", new=fake_run),
        ):
            app = create_app(self.home)
            with TestClient(app, base_url=URL) as client:
                self.assertEqual(
                    client.post(
                        "/session", headers={**headers, "X-Research-Client": "1"}
                    ).status_code,
                    200,
                )
                st = client.post(
                    "/api/create",
                    headers=headers,
                    json={"kind": "general", "name": "Live Shared Multi-Pane"},
                ).json()
                pid = st["id"]
                self.assertTrue(st["shared_context"])

                def wait_idle():
                    for _ in range(80):
                        cur = client.post("/api/state", headers=headers, json={"pid": pid}).json()
                        if not cur["active"]:
                            return cur
                        time.sleep(0.05)
                    self.fail("Task did not become idle")

                # 1. Chat in Pane A (Codex) while dual pane is open
                client.post(
                    "/api/chat",
                    headers=headers,
                    json={"pid": pid, "slots": [0], "visible_slots": [0, 1], "text": "FIRST_PANE_A_FACT"},
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 1)
                self.assertNotIn("多栏实时共享上下文", captured[0][1])

                # 2. Switch to Pane B (Antigravity) in composer and send — Pane B AUTOMATICALLY gets Pane A's turns!
                client.post(
                    "/api/chat",
                    headers=headers,
                    json={"pid": pid, "slots": [1], "visible_slots": [0, 1], "text": "FOLLOWUP_ON_B"},
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 2)
                self.assertIn("多栏实时共享上下文", captured[1][1])
                self.assertIn("FIRST_PANE_A_FACT", captured[1][1])
                self.assertIn("reply-from-codex-#1", captured[1][1])

                # 3. Switch back to Pane A — Pane A AUTOMATICALLY gets Pane B's latest turn ONLY (no duplicates!)
                client.post(
                    "/api/chat",
                    headers=headers,
                    json={"pid": pid, "slots": [0], "visible_slots": [0, 1], "text": "BACK_TO_A"},
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 3)
                self.assertIn("FOLLOWUP_ON_B", captured[2][1])
                self.assertIn("reply-from-antigravity-#2", captured[2][1])
                self.assertNotIn("FIRST_PANE_A_FACT", captured[2][1])

                # 4. Toggle blind isolation mode (shared_context = False) — sibling turns are NOT shared!
                st_off = client.post(
                    "/api/set_shared_context",
                    headers=headers,
                    json={"pid": pid, "shared_context": False},
                ).json()
                self.assertFalse(st_off["shared_context"])
                client.post(
                    "/api/chat",
                    headers=headers,
                    json={"pid": pid, "slots": [1], "visible_slots": [0, 1], "text": "BLIND_TURN_ON_B"},
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 4)
                self.assertNotIn("BACK_TO_A", captured[3][1])
                self.assertNotIn("多栏实时共享上下文", captured[3][1])

                # 5. Re-enable live shared context and verify 1-click instant handoff enters target session cleanly
                client.post(
                    "/api/set_shared_context",
                    headers=headers,
                    json={"pid": pid, "shared_context": True},
                )
                a_assist = [m for m in cur["logs"][0] if m["kind"] == "assistant"][-1]
                client.post(
                    "/api/review",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slot": 0,
                        "target": 1,
                        "message": a_assist["id"],
                        "text": "请基于以上内容直接继续分析、补充或优化。",
                        "keep_context": True,
                        "readonly": False,
                    },
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 5)
                self.assertIn("reply-from-codex-#3", captured[4][1])

    async def test_research_unified_backbone_capabilities(self):
        import time as _time

        connect = sqlite3.connect
        captured: list[tuple[str, str, str, str]] = []

        async def fake_run(agent_self, prompt):
            captured.append(
                (agent_self.who, agent_self.model, agent_self.effort, prompt)
            )
            reply = f"reply-from-{agent_self.who}-#{len(captured)}"
            agent_self.sid = f"sid-{agent_self.who}-{len(captured)}"
            return reply

        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        with (
            tempfile.TemporaryDirectory() as ext_dir,
            patch(
                "backend.storage.sqlite3.connect",
                lambda *args: connect(*args, check_same_thread=False),
            ),
            patch("backend.skills.native", new=AsyncMock(return_value=[])),
            patch("backend.engine.Agent.run", new=fake_run),
        ):
            ext_path = Path(ext_dir)
            (ext_path / "notes.txt").write_text("shared-research-corpus", encoding="utf-8")

            app = create_app(self.home)
            with TestClient(app, base_url=URL) as client:
                self.assertEqual(
                    client.post(
                        "/session", headers={**headers, "X-Research-Client": "1"}
                    ).status_code,
                    200,
                )
                st = client.post(
                    "/api/create",
                    headers=headers,
                    json={
                        "kind": "research",
                        "demo": False,
                        "name": "Unified Research Backbone",
                        "brief": "Evaluate selective abstention calibration across seeds.",
                    },
                ).json()
                pid = st["id"]
                self.assertEqual(st["kind"], "research")
                self.assertTrue(st["shared_context"])

                def wait_idle():
                    for _ in range(80):
                        cur = client.post(
                            "/api/state", headers=headers, json={"pid": pid}
                        ).json()
                        if not cur["active"]:
                            return cur
                        _time.sleep(0.05)
                    self.fail("Research task did not become idle")

                # 1. Discover a bundled skill and configure slot 0 -> Claude Code + model + effort + skill
                sk = client.post("/api/skills", headers=headers, json={"pid": pid}).json()
                plan_skill = next(
                    x["id"] for x in sk["items"] if x["name"] == "harness-plan"
                )
                r0 = client.post(
                    "/api/pane",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slot": 0,
                        "provider": "claude",
                        "model": "claude-sonnet-4-6",
                        "effort": "high",
                        "skills": [plan_skill],
                    },
                )
                self.assertEqual(r0.status_code, 200)
                st0 = r0.json()
                self.assertEqual(st0["panes"][0]["provider"], "claude")
                self.assertEqual(st0["panes"][0]["model"], "claude-sonnet-4-6")
                self.assertEqual(st0["panes"][0]["effort"], "high")
                self.assertEqual(st0["panes"][0]["skills"], [plan_skill])

                # Configure slot 1 -> Antigravity custom model & effort; verify bidirectional settings sync
                r1 = client.post(
                    "/api/pane",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slot": 1,
                        "provider": "antigravity",
                        "model": "gemini-helium",
                        "effort": "xhigh",
                    },
                )
                self.assertEqual(r1.status_code, 200)
                st1 = r1.json()
                self.assertEqual(st1["panes"][1]["model"], "gemini-helium")
                self.assertEqual(st1["panes"][1]["effort"], "xhigh")
                self.assertEqual(st1["settings"]["antigravity"], "gemini-helium")
                self.assertEqual(st1["settings"]["antigravity_effort"], "xhigh")

                # 2. Shared directory bind & read on research project
                sp = client.post(
                    "/api/set_shared_path",
                    headers=headers,
                    json={"pid": pid, "path": str(ext_path)},
                )
                self.assertEqual(sp.status_code, 200)
                self.assertTrue(sp.json()["shared_exists"])
                self.assertIn("notes.txt", sp.json()["shared_files"])
                sr = client.post(
                    "/api/shared_read",
                    headers=headers,
                    json={"pid": pid, "path": "notes.txt"},
                )
                self.assertEqual(sr.status_code, 200)
                self.assertEqual(sr.json()["text"], "shared-research-corpus")

                # 3. Permission, Worktree mode, Harness, Align Effort, Shared Context all work on research
                for action, payload, key, expect in [
                    ("set_permission", {"permission": "readonly"}, "permission", "readonly"),
                    ("set_permission", {"permission": "confirm"}, "permission", "confirm"),
                    ("set_worktree_mode", {"mode": "always"}, "worktree_mode", "always"),
                    ("set_worktree_mode", {"mode": "auto"}, "worktree_mode", "auto"),
                    ("set_harness", {"mode": "plan"}, "harness", "plan"),
                    ("set_harness", {"mode": ""}, "harness", ""),
                ]:
                    res = client.post(
                        f"/api/{action}",
                        headers=headers,
                        json={"pid": pid, **payload},
                    )
                    self.assertEqual(res.status_code, 200, action)
                    self.assertEqual(res.json()[key], expect)

                al = client.post(
                    "/api/align_effort",
                    headers=headers,
                    json={"pid": pid, "slots": [0, 1], "effort": "high"},
                )
                self.assertEqual(al.status_code, 200)
                self.assertEqual(al.json()["panes"][0]["effort"], "high")
                self.assertEqual(al.json()["panes"][1]["effort"], "high")
                self.assertEqual(al.json()["settings"]["antigravity_effort"], "high")

                # 4. Live multi-pane shared context in direct chat on research (slot 0 runs Claude!)
                client.post(
                    "/api/chat",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slots": [0],
                        "visible_slots": [0, 1],
                        "text": "RESEARCH_CLAUDE_TURN_1",
                    },
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 1)
                self.assertEqual(captured[0][:3], ("claude", "claude-sonnet-4-6", "high"))

                client.post(
                    "/api/chat",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slots": [1],
                        "visible_slots": [0, 1],
                        "text": "RESEARCH_AGY_FOLLOWUP",
                    },
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 2)
                self.assertEqual(captured[1][0], "antigravity")
                self.assertIn("多栏实时共享上下文", captured[1][3])
                self.assertIn("RESEARCH_CLAUDE_TURN_1", captured[1][3])
                self.assertIn("reply-from-claude-#1", captured[1][3])

                # Blind isolation toggle stops cross-pane sharing
                off = client.post(
                    "/api/set_shared_context",
                    headers=headers,
                    json={"pid": pid, "shared_context": False},
                )
                self.assertEqual(off.status_code, 200)
                self.assertFalse(off.json()["shared_context"])
                client.post(
                    "/api/chat",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slots": [0],
                        "visible_slots": [0, 1],
                        "text": "RESEARCH_BLIND_TURN",
                    },
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 3)
                self.assertNotIn("多栏实时共享上下文", captured[2][3])
                self.assertNotIn("RESEARCH_AGY_FOLLOWUP", captured[2][3])

                # 5. Review: keep_context=True (1-click handoff) vs keep_context=False (independent review file)
                client.post(
                    "/api/set_shared_context",
                    headers=headers,
                    json={"pid": pid, "shared_context": True},
                )
                slot0_assist = [m for m in cur["logs"][0] if m["kind"] == "assistant"][-1]
                client.post(
                    "/api/review",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slot": 0,
                        "target": 1,
                        "message": slot0_assist["id"],
                        "text": "直接接着分析",
                        "keep_context": True,
                        "readonly": False,
                    },
                )
                cur = wait_idle()
                self.assertEqual(len(captured), 4)
                self.assertIn("reply-from-claude-#3", captured[3][3])
                self.assertFalse(any(f.startswith("reviews/") for f in cur["files"]))

                client.post(
                    "/api/review",
                    headers=headers,
                    json={
                        "pid": pid,
                        "slot": 0,
                        "target": 1,
                        "message": slot0_assist["id"],
                        "text": "独立只读审查",
                        "keep_context": False,
                        "readonly": True,
                    },
                )
                cur = wait_idle()
                self.assertEqual(cur["error"], "")
                self.assertEqual(len(captured), 5)
                self.assertTrue(any(f.startswith("reviews/") for f in cur["files"]))
                self.assertGreaterEqual(len(cur["run_ledger"]), 5)

                # 6. Research-only invariants remain protected
                wf_bad = client.post(
                    "/api/workflow",
                    headers=headers,
                    json={"pid": pid, "steps": []},
                )
                self.assertEqual(wf_bad.status_code, 400)
                claims_bad = client.post(
                    "/api/write",
                    headers=headers,
                    json={"pid": pid, "path": "claims.md", "text": "tampered", "old": ""},
                )
                self.assertEqual(claims_bad.status_code, 400)

    async def test_media_serving_upload_security_and_native_cli_image_harvesting(self):
        import base64
        from backend.agents import _extract_media_items

        connect = sqlite3.connect
        headers = {"Host": "127.0.0.1:8765", "Origin": URL}
        img_headers = {"Host": "127.0.0.1:8765", "Sec-Fetch-Site": "same-origin"}
        # Minimal valid 1x1 PNG bytes
        png_bytes = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
        )
        svg_text = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#142D28"/></svg>'

        shared = self.home.parent / "shared-media-dir"
        shared.mkdir(exist_ok=True)
        (shared / "chart.png").write_bytes(png_bytes)
        (shared / "secret.py").write_text("print('no')\n", encoding="utf-8")

        with patch(
            "backend.storage.sqlite3.connect",
            lambda *args: connect(*args, check_same_thread=False),
        ):
            app = create_app(self.home)
            with TestClient(app, base_url=URL) as client:
                client.post("/session", headers={**headers, "X-Research-Client": "1"})
                created = client.post(
                    "/api/create",
                    headers=headers,
                    json={"name": "图片展示测试", "kind": "general"},
                ).json()
                pid = created["id"]
                sp = client.post(
                    "/api/set_shared_path",
                    headers=headers,
                    json={"pid": pid, "path": str(shared)},
                )
                self.assertEqual(sp.status_code, 200, sp.text)

                # 1. Write an SVG via workspace write and serve via GET /api/media without Origin header (like <img>)
                w = client.post(
                    "/api/write",
                    headers=headers,
                    json={"pid": pid, "path": "notes/cover.svg", "text": svg_text, "old": ""},
                )
                self.assertEqual(w.status_code, 200, w.text)

                m_svg = client.get(
                    f"/api/media?pid={pid}&path=notes/cover.svg&scope=auto",
                    headers=img_headers,
                )
                self.assertEqual(m_svg.status_code, 200)
                self.assertEqual(m_svg.headers["content-type"], "image/svg+xml")
                self.assertIn("sandbox", m_svg.headers.get("content-security-policy", ""))
                self.assertIn("default-src 'none'", m_svg.headers.get("content-security-policy", ""))
                self.assertIn(b"<svg", m_svg.content)

                # 2. Serve shared directory PNG via /api/media
                m_shared = client.get(
                    f"/api/media?pid={pid}&path=chart.png&scope=shared",
                    headers=img_headers,
                )
                self.assertEqual(m_shared.status_code, 200)
                self.assertEqual(m_shared.headers["content-type"], "image/png")
                self.assertEqual(m_shared.content, png_bytes)

                # 3. Security blocks: cross-site Sec-Fetch-Site, traversal, non-image extension, missing cookie
                self.assertEqual(
                    client.get(
                        f"/api/media?pid={pid}&path=notes/cover.svg",
                        headers={"Host": "127.0.0.1:8765", "Sec-Fetch-Site": "cross-site"},
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    client.get(
                        f"/api/media?pid={pid}&path=../secret.py",
                        headers=img_headers,
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    client.get(
                        f"/api/media?pid={pid}&path=secret.py&scope=shared",
                        headers=img_headers,
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    TestClient(app, base_url=URL)
                    .get(
                        f"/api/media?pid={pid}&path=notes/cover.svg",
                        headers=img_headers,
                    )
                    .status_code,
                    403,
                )

                # 4. Upload binary PNG via /api/upload_media (and verify auto-dedup on second upload)
                b64_png = base64.b64encode(png_bytes).decode()
                u1 = client.post(
                    "/api/upload_media",
                    headers=headers,
                    json={"pid": pid, "name": "shot.png", "mime": "image/png", "data_base64": "data:image/png;base64," + b64_png},
                )
                self.assertEqual(u1.status_code, 200, u1.text)
                self.assertEqual(u1.json()["uploaded_path"], "inputs/shot.png")

                u2 = client.post(
                    "/api/upload_media",
                    headers=headers,
                    json={"pid": pid, "name": "shot.png", "mime": "image/png", "data_base64": b64_png},
                )
                self.assertEqual(u2.status_code, 200, u2.text)
                self.assertEqual(u2.json()["uploaded_path"], "inputs/shot-2.png")

                # 5. /api/read and /api/shared_read recognize binary PNG cleanly without UTF-8 failure
                r_bin = client.post(
                    "/api/read",
                    headers=headers,
                    json={"pid": pid, "path": "inputs/shot.png"},
                ).json()
                self.assertTrue(r_bin["is_image"])
                self.assertTrue(r_bin["binary"])

                r_sh = client.post(
                    "/api/shared_read",
                    headers=headers,
                    json={"pid": pid, "path": "chart.png"},
                ).json()
                self.assertTrue(r_sh["is_image"])
                self.assertTrue(r_sh["binary"])

                # 6. Verify large binary PNG (>300 KB) does NOT trip direct_mode text limit AND native media_items harvest into notes/
                big_png = png_bytes + (b"\x00" * 350_000)
                app.state.engine.store.put_bytes(app.state.engine.store.projects[pid], "inputs/large.png", big_png)
                captured_prompts = []

                async def fake_run(agent_self, prompt_text):
                    captured_prompts.append(prompt_text)
                    agent_self.sid = "img-session-1"
                    agent_self._record_media(
                        {"type": "image", "mimeType": "image/png", "data": b64_png, "name": "generated-plot.png"}
                    )
                    return "已为你绘制封面与示例图。"

                with patch("backend.engine.Agent.run", new=fake_run):
                    c = client.post(
                        "/api/chat",
                        headers=headers,
                        json={"pid": pid, "slots": [0], "text": "帮我画张图"},
                    )
                    self.assertEqual(c.status_code, 200, c.text)
                    for _ in range(80):
                        st_now = client.post("/api/state", headers=headers, json={"pid": pid}).json()
                        if not st_now["active"]:
                            break
                        await asyncio.sleep(0.05)

                self.assertEqual(st_now["error"], "")
                self.assertTrue(captured_prompts and "[本地图片附件]" in captured_prompts[0])
                self.assertIn("notes/generated-plot.png", st_now["files"])
                assist_logs = [m for m in st_now["logs"][0] if m["kind"] == "assistant"]
                self.assertTrue(assist_logs and "![generated-plot.png](notes/generated-plot.png)" in assist_logs[-1]["text"])

                # 7. Verify protocol extractor covers ACP resource_link, Codex imageGeneration, and Claude base64 image blocks
                extracted = []
                _extract_media_items(
                    [
                        {"type": "resource_link", "uri": "file:///tmp/demo.png", "mimeType": "image/png", "name": "demo.png"},
                        {"type": "image", "source": {"type": "base64", "media_type": "image/webp", "data": b64_png}},
                        {"type": "imageGeneration", "result": {"image_path": "/tmp/codex-gen.png"}},
                    ],
                    extracted,
                )
                self.assertEqual(len(extracted), 3)


if __name__ == "__main__":
    unittest.main()
