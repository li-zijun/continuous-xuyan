import asyncio
import io
import os
import sqlite3
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend import lab
from backend.agents import Agent, Failure, check_result, kill_tree, spawn
from backend.engine import Engine, check_review
from backend.runner import evaluate, trial
from backend.server import create_app
from backend.storage import Store, clean, commit, freeze, safe

URL = "http://127.0.0.1:8765"


class Logic(unittest.TestCase):
    def test_denied_even_on_zero(self):
        for x in [
            dict(status="SUCCESS", denied_actions=["write"]),
            dict(status="ERROR"),
            dict(status="SUCCESS", stop_reason="timeout"),
            {},
        ]:
            with self.assertRaises(Failure):
                check_result(x)
        self.assertEqual("yes", check_result(dict(status="SUCCESS", response="yes")))

    def test_limits(self):
        self.assertFalse(lab.improves([1, 1, 1], [1, 1, 1.2]))
        self.assertTrue(lab.improves([1] * 3, [1.1] * 3))
        with self.assertRaises(ValueError):
            lab.improves([], [1, float("nan"), 0])
        with self.assertRaises(Failure):
            check_review('{"score": 10}')

    def test_mask(self):
        for x in [
            "sk-abcdefgh9876543210",
            "Bearer sampleSecret",
            "API_KEY=sampleSecret",
            "access_token: sampleSecret",
            "https://sampleSecret@proxy",
        ]:
            self.assertNotIn("sampleSecret", clean(x))
            self.assertNotIn("abcdefgh", clean(x))

    def test_paths(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "alias").symlink_to(Path(d).parent)
            for x in ("/etc/file", "a/../b", ".git/config", "alias/notes", "a\\b"):
                with self.assertRaises(ValueError):
                    safe(d, x)


class Cases(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.st = Store(self.tmp.name)
        self.e = Engine(self.st)
        self.p = self.st.create("example", lab.BRIEF, True)

    def tearDown(self):
        self.st.db.close()
        self.tmp.cleanup()

    async def join(self):
        await asyncio.wait_for(asyncio.gather(*list(self.e.jobs.values())), 35)

    async def wait_request(self):
        for i in range(120):
            if self.p["pending"]:
                return self.p["pending"][0]["id"]
            await asyncio.sleep(0.025)
        self.fail("Approval request missing")

    async def test_two_simultaneous_and_interrupt(self):
        for i in range(2):
            self.e.chat(self.p, i, "hi")
        await asyncio.sleep(0.07)
        self.assertEqual(2, len(self.e.active(self.p)))
        self.assertTrue(all(x[-1]["kind"] == "stream" for x in self.p["logs"][:2]))
        await self.e.stop(self.p, False)
        self.assertFalse(self.e.active(self.p))
        self.assertEqual(self.p["status"], "stopped")

    async def test_edit_deny_approve(self):
        for yes in (False, True):
            self.e.chat(self.p, 0, "新建文件 hello")
            key = await self.wait_request()
            self.e.answer(self.p, key, yes)
            await self.join()
            self.assertEqual(bool(self.st.read(self.p, "notes/example.md")), yes)
            with self.assertRaises(ValueError):
                self.e.answer(self.p, key, True)

    async def test_gate_restart_full_pipeline_tampered_paper(self):
        p = self.p
        e = self.e
        e.start(p)
        await self.join()
        self.assertEqual((p["status"], p["idx"]), ("gate", 1))
        reopened = Store(self.tmp.name)
        self.assertEqual(reopened.projects[p["id"]]["status"], "gate")
        reopened.db.close()
        e.gate(p, True)
        await self.join()
        self.assertEqual(p["idx"], 2)
        e.gate(p, True)
        await self.join()
        self.assertEqual((p["status"], p["idx"]), ("gate", 6), p["error"])
        self.assertEqual(len(p["trials"]), 5)
        self.assertEqual(
            [x["kept"] for x in p["trials"]], [True, True, True, False, False]
        )
        self.assertAlmostEqual(p["best"]["mean"], 0.18166666666666667)
        self.assertEqual(e.evidence(p), [])
        original = self.st.read(p, "paper/draft.md")
        self.st.put(p, "paper/draft.md", original.replace("0.1817", "0.1917", 1))
        self.assertTrue(e.evidence(p))
        with self.assertRaises(ValueError):
            e.gate(p, True)
        self.st.put(p, "paper/draft.md", original)
        e.gate(p, True)
        self.assertEqual(p["status"], "completed")
        self.assertEqual(len(list((self.st.repo(p).parent / "trees").iterdir())), 0)

    async def test_hash_guard(self):
        self.p["frozen"] = freeze(self.st.base(self.p))
        self.st.put(self.p, "eval/score.py", "print(123)")
        commit(self.st.repo(self.p), "Change eval")
        with self.assertRaises(Failure):
            await trial(self.e, self.p, lab.policy(0.5))
        self.assertEqual(self.p["trials"][0]["status"], "invalid")
        self.assertFalse(self.p["best"])

    async def test_quota_halts(self):
        async def fail():
            raise Failure("rate limit")

        self.e.spawn(self.p, 0, fail)
        await self.join()
        self.assertEqual(self.p["status"], "paused")
        self.assertEqual(
            self.st.db.execute(
                "SELECT count(*) FROM events WHERE kind='error'"
            ).fetchone()[0],
            1,
        )

    @unittest.skipUnless(
        (Path(__file__).resolve().parents[1] / "bin" / "python-wasi" / "python.wasm").exists(),
        "Optional WASI Python runtime not installed in bin/python-wasi/",
    )
    async def test_wasi_is_read_only(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d)
            (f / "score.py").write_text("""import json,sys
for name,mode in [('escape','w'),('../outside','w'),('/etc/passwd','r')]:
    try: open(name,mode)
    except OSError: continue
    raise RuntimeError('unexpected access')
print(json.dumps({'score': int(sys.argv[1])}))
""")
            r, _ = await evaluate(f, 11, True)
            self.assertEqual(r, 11)
            self.assertFalse((f / "escape").exists())

    async def test_refuse_readonly_callback(self):
        async def deny(*a):
            self.fail("Should not prompt on read-only role")

        for w in ("codex", "antigravity"):
            a = Agent(w, Path.cwd(), print, deny)
            results = []

            async def track(v):
                results.append(v)

            a.write = track
            await a.respond(
                {
                    "method": "session/request_permission"
                    if a.agy
                    else "item/fileChange/requestApproval",
                    "id": 1,
                    "params": {
                        "options": [
                            {"kind": "allow_once", "optionId": "a"},
                            {"kind": "reject_once", "optionId": "r"},
                        ]
                    },
                }
            )
            self.assertTrue(a.denied)
            self.assertNotIn("accept", str(results))

    @unittest.skipIf(os.name == "nt", "POSIX process groups")
    async def test_stop_grandchild(self):
        prog = "import sys,subprocess,time;p=subprocess.Popen([sys.executable,'-c','import time;time.sleep(60)']);print(p.pid,flush=True);time.sleep(60)"
        proc = await spawn([sys.executable, "-c", prog], self.tmp.name)
        pid = int(await proc.stdout.readline())
        await kill_tree(proc)
        await asyncio.sleep(0.2)
        with self.assertRaises(ProcessLookupError):
            os.kill(pid, 0)


class Web(unittest.TestCase):
    def test_http_ws_origin_and_export(self):
        connect = sqlite3.connect
        with (
            patch(
                "backend.storage.sqlite3.connect",
                lambda *args: connect(*args, check_same_thread=False),
            ),
            tempfile.TemporaryDirectory() as d,
            TestClient(create_app(d), base_url=URL) as c,
        ):
            headers = {"origin": URL, "X-Research-Client": "1"}
            self.assertEqual(
                c.post("/api/state", json={}, headers=headers).status_code, 403
            )
            self.assertEqual(c.post("/session", headers=headers).status_code, 200)
            self.assertEqual(
                c.post(
                    "/api/state", json={}, headers={"origin": "http://other"}
                ).status_code,
                403,
            )
            self.assertEqual(c.post("/api/state", json={}, headers={}).status_code, 403)
            self.assertEqual(
                c.post("/api/state", json={}, headers=headers).status_code, 200
            )
            with self.assertRaises(WebSocketDisconnect):
                with c.websocket_connect(
                    "ws://127.0.0.1:8765/events", headers={"origin": "http://external"}
                ):
                    pass
            r = c.post("/api/export", json={}, headers=headers)
            with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                self.assertIn("files/brief.md", z.namelist())
                self.assertIn("workflow.json", z.namelist())
            state = c.post("/api/state", json={}, headers=headers).json()
            self.assertEqual(state["kind"], "general")
            demo = next(x for x in state["projects"] if x["demo"])
            r = c.post("/api/export", json={"pid": demo["id"]}, headers=headers)
            with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                self.assertIsNone(z.testzip())
                self.assertIn("research/brief.md", z.namelist())
            self.assertEqual(
                c.post(
                    "/api/write", headers=headers, json=dict(path="../test", text="x")
                ).status_code,
                400,
            )


class Literature(unittest.TestCase):
    def test_metadata_dedup(self):
        from backend.literature import records

        hit = {
            "DOI": "10.1000/demo",
            "author": [{"given": "A", "family": "B"}],
            "published": {"date-parts": [[2020]]},
            "title": ["Test article"],
        }
        rows = records([hit, hit, {"DOI": "javascript:foo", "title": ["wrong"]}])
        self.assertEqual(len(rows), 1)
        self.assertIn("https://doi.org/10.1000/demo", rows[0]["text"])
        self.assertIn("2020", rows[0]["text"])
