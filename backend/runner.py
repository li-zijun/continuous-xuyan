import asyncio
import difflib
import json
import math
import os
import shutil
import statistics
import sys
import tempfile
import time
from pathlib import Path

from . import lab
from .agents import Failure, kill_tree, spawn
from .storage import clean, commit, encode, files, freeze, git, safe, uid


def difference(before, after, name):
    return (
        "".join(
            difflib.unified_diff(
                before.splitlines(True),
                after.splitlines(True),
                fromfile="a/" + name,
                tofile="b/" + name,
            )
        )
        or "内容无变化"
    )


async def evaluate(work, seed, custom, limit=30):
    cmd = [sys.executable, "-I", "-B", "score.py", str(seed)]
    if custom:
        cmd = [
            sys.executable,
            "-I",
            "-B",
            str(Path(__file__).with_name("guest.py")),
            str(seed),
        ]
    proc = await spawn(
        cmd,
        work,
        {
            "PATH": os.defpath,
            "HOME": str(work),
            "TMPDIR": str(work),
            "LANG": "en_US.UTF-8",
        },
    )
    try:

        async def collect(stream):
            result = bytearray()
            while chunk := await stream.read(8192):
                result.extend(chunk)
                if len(result) > 200_000:
                    raise Failure("评测输出超过 200 KB")
            return bytes(result)

        async with asyncio.timeout(limit):
            out, err = await asyncio.gather(collect(proc.stdout), collect(proc.stderr))
            await proc.wait()
        if proc.returncode:
            raise Failure("评测未完成 " + clean(err.decode(errors="replace")[-480:]))
        value = json.loads(out.decode().strip().splitlines()[-1])["score"]
        if type(value) not in (int, float) or not math.isfinite(value):
            raise Failure("score 无效")
        return value, clean((out + err).decode(errors="replace"))[:5000]
    finally:
        await kill_tree(proc)


async def trial(engine, p, code, baseline=False):
    store = engine.store
    base = store.base(p)
    repo = store.repo(p)
    rid = uid()
    key = "runs/" + rid + "/"
    before = git(repo, "rev-parse", "HEAD")
    rec = dict(
        id=rid,
        n=len(p["trials"]),
        scores=[],
        mean=None,
        kept=False,
        baseline=baseline,
        commit=before,
        hash=p["frozen"],
        seeds=lab.SEEDS,
        status="running",
        at=time.time(),
    )
    p["trials"].append(rec)
    built_in = None
    log = []
    tree = store.tree(p, "trial-" + rid)

    def check():
        if (
            not p["frozen"]
            or freeze(base) != p["frozen"]
            or freeze(tree / "research") != p["frozen"]
        ):
            raise Failure(
                "评测文件与冻结版本不符，本次作废。请退回实验方案重新确认。", "denied"
            )

    try:
        check()
        safe(tree / "research", "candidate.py").write_text(code)
        source = tree / "research"
        built_in = (
            p["demo"]
            and (source / "eval/score.py").read_text() == lab.EVAL
            and code in [lab.policy(n) for n in [0, *lab.VALUES]]
        )
        rec["runtime"] = "cpython-wasi" if not built_in else "python-builtin"
        for seed in lab.SEEDS:
            check()
            with tempfile.TemporaryDirectory(dir=repo.parent) as folder:
                work = Path(folder)
                for f in files(source / "eval"):
                    dst = safe(work, f)
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(safe(source / "eval", f), dst)
                if (source / "inputs").exists():
                    shutil.copytree(source / "inputs", work / "inputs")
                (work / "candidate.py").write_text(code)
                score, output = await evaluate(work, seed, not built_in)
                check()
                rec["scores"].append(score)
                log.append(f"seed={seed}\n{output}")
                engine.emit(p, 0, "tool", f"seed {seed}   ·   score {score:.4f}")
        check()
        rec["mean"] = statistics.mean(rec["scores"])
        rec["kept"] = lab.improves(
            p["best"]["scores"] if p["best"] else [], rec["scores"]
        )
        rec["status"] = "kept" if rec["kept"] else "discarded"
        if rec["kept"]:
            store.put(p, "candidate.py", code)
            rec["commit"] = commit(repo, "Keep candidate " + rid)
            p["best"] = rec.copy()
    except BaseException as e:
        rec["status"] = "invalid"
        rec["reason"] = clean(str(e)) or "已中断"
        log.append(rec["reason"])
        raise
    finally:
        store.release(p, tree)
        for f, t in [
            ("metrics.json", json.dumps(rec, indent=2, ensure_ascii=False)),
            ("candidate.py", code),
            ("run.log", "\n".join(log)),
            (
                "command.txt",
                "Not executed"
                if built_in is None
                else "\n".join(
                    (
                        "python -I -B score.py "
                        if built_in
                        else "python -I -B <console>/backend/guest.py "
                    )
                    + str(n)
                    for n in lab.SEEDS
                ),
            ),
            (
                "config.json",
                encode(
                    {
                        "eval_and_inputs_sha256": p["frozen"],
                        "base_commit": before,
                        "seeds": lab.SEEDS,
                    }
                ),
            ),
        ]:
            store.put(p, key + f, t)
        commit(repo, "Record trial " + rid)
        engine.save(p, "trial", rec)
    engine.emit(
        p,
        0,
        "assistant",
        f"{'基线' if baseline else '候选 ' + str(rec['n'])} 平均得分 **{rec['mean']:.4f}** · "
        + ("已保留" if rec["kept"] else "未超过配对波动，保留原版本"),
    )
