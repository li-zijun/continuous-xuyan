"""Opt-in CLI integration test. Never invoked by test discovery. Uses 6 real turns."""

import asyncio
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.engine import Engine
from backend.storage import Store


async def run():
    with tempfile.TemporaryDirectory() as folder:
        s = Store(folder)
        engine = Engine(s)
        p = s.create(
            "Local smoke", "Only answer the current test question. Do not use tools."
        )

        async def jobs():
            async with asyncio.timeout(120):
                while engine.active(p):
                    if p["pending"]:
                        raise AssertionError("Unexpected permission request")
                    await asyncio.sleep(0.1)
            assert not p["error"], p["error"]

        for msg in [
            "只输出 TEST-47，不调用工具。",
            "在上轮字符串后面加 OK，禁止调用工具。",
        ]:
            for i in [0, 1]:
                engine.chat(p, i, msg)
            await jobs()
            for i in [0, 1]:
                answer = p["logs"][i][-1]["text"]
                assert "TEST-47" in answer and ("OK" not in msg or "OK" in answer), i
                print(i, "resumed" if "OK" in msg else "connected", flush=True)
            s.db.close()
            s = Store(folder)
            engine = Engine(s)
            p = s.projects[p["id"]]

        async def approve(i):
            path = "notes/check" + str(i) + ".md"
            engine.chat(
                p,
                i,
                "不要调用工具。严格用 file:"
                + path
                + " 围栏代码块提议创建一个内容只有 LOCAL_OK 的文本文件，不要附加解释。",
            )
            async with asyncio.timeout(120):
                while engine.active(p):
                    for q in list(p["pending"]):
                        if q["pane"] != i:
                            continue
                        if (
                            q["title"] != "写入 research/" + path
                            or "+LOCAL_OK" not in q["detail"]
                        ):
                            raise AssertionError("Unexpected request")
                        engine.answer(p, q["id"], i == 1)
                    await asyncio.sleep(0.1)
            assert s.read(p, path).strip() == ("LOCAL_OK" if i == 1 else "")
            assert bool(p["error"]) == (i == 0)
            print(
                i,
                "approved write verified" if i else "rejected write verified",
                flush=True,
            )

        await approve(0)
        await approve(1)
        s.db.close()


if __name__ == "__main__":
    asyncio.run(run())
