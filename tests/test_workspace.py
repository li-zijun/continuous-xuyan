import asyncio
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from backend import workflows
from backend.agents import Agent
from backend.engine import Engine
from backend.skills import Catalog, discover
from backend.storage import Store, files


class Workspace(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.store = Store(self.home)
        self.p = self.store.create("周报", "本周完成上线", kind="general")
        self.engine = Engine(self.store)
        self.skill = self.home / "my-skill" / "SKILL.md"
        self.skill.parent.mkdir()
        self.skill.write_text(
            "---\nname: outline\ndescription: >\n  First line\n  next line.\n---\nRETURN A SHORT LIST."
        )
        self.item = dict(
            path=str(self.skill), name="outline", description="help", enabled=True
        )
        self.engine.catalog.items = discover(self.home, [self.item])
        self.key = next(
            v["id"]
            for v in self.engine.catalog.items.values()
            if v["name"] == "outline" and v["path"] == str(self.skill)
        )

    def tearDown(self):
        self.store.db.close()
        self.tmp.cleanup()

    async def join(self):
        await asyncio.wait_for(asyncio.gather(*list(self.engine.jobs.values())), 10)
        self.assertFalse(self.engine.active(self.p))

    def test_project_types_and_legacy(self):
        self.assertEqual(self.p["stages"], [])
        self.assertEqual(files(self.store.base(self.p)), ["brief.md"])
        legacy = self.store.create("旧项目", "研究问题")
        del legacy["kind"], legacy["panes"]
        self.store.save(legacy)
        second = Store(self.home)
        try:
            old = second.projects[legacy["id"]]
            self.assertEqual(old["kind"], "research")
            self.assertEqual(len(old["stages"]), 7)
            self.assertEqual(old["panes"][1]["skills"], [])
            self.assertEqual(second.read(old, "brief.md"), "研究问题")
        finally:
            second.db.close()

    async def test_discovery_and_instruction_mode(self):
        catalog = self.engine.catalog
        typed, context, labels = await catalog.prepare("codex", [self.key, self.key])
        self.assertEqual(
            typed, [{"type": "skill", "name": "outline", "path": str(self.skill)}]
        )
        self.assertIn("$outline", context)
        self.assertNotIn("RETURN A SHORT LIST", context)
        self.assertEqual(len(labels), 1)
        typed, context, _ = await catalog.prepare("antigravity", [self.key])
        self.assertFalse(typed)
        self.assertIn("RETURN A SHORT LIST", context)
        with self.assertRaises(ValueError):
            await catalog.prepare("codex", [str(self.skill)])
        with self.assertRaises(ValueError):
            await catalog.resolve([self.key] * 9)
        self.skill.unlink()
        with self.assertRaises(ValueError):
            await catalog.prepare("codex", [self.key])

    async def test_custom_skill_saved_without_touching_client(self):
        c = Catalog(self.home)
        with patch("backend.skills.native", new=AsyncMock(return_value=[])):
            x = await c.create("提取事项", "例会", "逐项保留负责人")
            k = x["created"]
            typed, content, _ = await Catalog(self.home).prepare("codex", [k])
            self.assertEqual(typed, [])
            self.assertIn("逐项保留负责人", content)
            self.assertTrue(
                Path(c.items[k]["path"]).is_relative_to(self.home / "skills")
            )
            with self.assertRaises(ValueError):
                await c.create("../bad", "bad", "oops")

    async def test_chat_and_one_off_do_not_replace_session(self):
        p = self.p
        p["panes"][0].update(
            provider="antigravity", model="example", role="项目经理", skills=[self.key]
        )
        p["sessions"][0] = "existing"
        calls = []

        async def echo(agent, prompt):
            calls.append((agent.who, agent.model, agent.sid, prompt))
            agent.sid = "new"
            return "简报"

        with patch.object(Agent, "run", echo):
            self.engine.chat(p, 0, "按原始格式整理", once=[])
            await self.join()
            self.assertEqual(p["sessions"][0], "existing")
            self.assertEqual(calls[-1][:3], ("antigravity", "example", None))
            self.assertNotIn("RETURN A SHORT LIST", calls[-1][-1])
            self.engine.chat(p, 0, "继续")
            await self.join()
            self.assertEqual(calls[-1][2], "existing")
            self.assertEqual(p["sessions"][0], "new")
            self.assertIn("RETURN A SHORT LIST", calls[-1][-1])
            self.assertIn("项目经理", calls[-1][-1])
            self.assertNotIn("研究背景", calls[-1][-1])
            self.assertEqual(p["status"], "idle")
            self.engine.chat(p, 2, "转写为客户邮件", "简报")
            await self.join()
            self.assertIn("简报", calls[-1][-1])
            self.assertIn("转写为客户邮件", calls[-1][-1])
            self.assertNotIn("必须改", calls[-1][-1])
        self.assertFalse(p["error"])

    async def test_workflow_gate_reorder_and_rerun(self):
        steps = [
            dict(
                title="提炼",
                instruction="组织要点",
                slot=0,
                gate=True,
                skills=[self.key],
                model="specific",
            ),
            dict(title="复核", instruction="核对事实", slot=3, skills=[]),
        ]
        p, e = self.p, self.engine
        p["panes"][3]["skills"] = [self.key]
        p["stages"] = await workflows.validate(e.catalog, steps)
        called = []

        async def answer(a, prompt):
            called.append((a.model, len(a.skills), prompt))
            return "上一步交付-" + str(len(called))

        with patch.object(Agent, "run", answer):
            e.start(p)
            await self.join()
            self.assertEqual(p["status"], "gate")
            self.assertEqual(called[0][:2], ("specific", 1))
            original = p["stages"][0]["output"]
            self.assertEqual(self.store.read(p, original), "上一步交付-1")
            with self.assertRaises(ValueError):
                e.start(p)
            e.gate(p, True)
            await self.join()
            self.assertEqual(p["status"], "completed")
            self.assertIn("上一步交付-1", called[1][-1])
            self.assertNotIn("RETURN A SHORT LIST", called[1][-1])
            steps[1]["instruction"] = "换个格式"
            workflows.replace(p, await workflows.validate(e.catalog, steps))
            self.assertEqual(p["idx"], 1)
            self.assertEqual(p["stages"][0]["output"], original)
            e.start(p, True)
            await self.join()
            self.assertNotIn("上一步交付-2", called[2][-1])
            workflows.replace(
                p, await workflows.validate(e.catalog, list(reversed(steps)))
            )
            self.assertEqual(p["idx"], 0)
            e.start(p, True)
            await self.join()
            self.assertNotIn("上一步交付-1", called[3][-1])
            self.assertEqual(self.store.read(p, original), "上一步交付-1")
            self.assertEqual(p["idx"], 1)
            e.reset(p, 0)
            self.assertFalse(p["stages"][0].get("output"))
            workflows.replace(p, [])
            self.assertEqual(p["stages"], [])
            self.assertEqual(p["status"], "idle")

    async def test_codex_turn_includes_structured_selection(self):
        a = Agent("codex", self.home, lambda *_: None, None)
        a.skills, _, _ = await self.engine.catalog.prepare("codex", [self.key])
        a.request = AsyncMock(
            side_effect=[{}, {"thread": {"id": "thread"}}, {"turn": {"id": "turn"}}]
        )
        a.write = AsyncMock()
        a.read = AsyncMock(
            return_value={
                "method": "turn/completed",
                "params": {"turn": {"status": "completed"}},
            }
        )
        await a.codex("selected")
        items = a.request.await_args.args[1]["input"]
        self.assertEqual([x["type"] for x in items], ["text", "skill"])
        self.assertEqual(items[1]["path"], str(self.skill))

    async def test_stopped_workflow_resumes(self):
        p, e = self.p, self.engine
        p["stages"] = await workflows.validate(
            e.catalog, [dict(title="文案", slot=1, instruction="撰写摘要")]
        )
        started = asyncio.Event()

        async def pending(*args, **kwargs):
            started.set()
            await asyncio.sleep(60)

        with patch.object(e, "agent", pending):
            e.start(p)
            await asyncio.wait_for(started.wait(), 2)
            await e.stop(p, True)
        self.assertEqual(p["status"], "paused")
        self.assertEqual(p["stages"][0]["status"], "pending")
        with patch.object(e, "agent", AsyncMock(return_value="done")):
            e.start(p)
            await self.join()
        self.assertEqual(p["status"], "completed")
