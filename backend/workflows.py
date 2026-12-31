"""Editable, optional sequences, independent of the research pipeline."""

import asyncio

from .agents import normalize_effort
from .storage import clean, commit, uid


async def validate(catalog, steps):
    if not isinstance(steps, list) or len(steps) > 32:
        raise ValueError("单个工作流最多 32 步")
    result = []
    for step in steps:
        if not isinstance(step, dict):
            raise ValueError("步骤格式不正确")
        title = clean(step["title"]).strip()
        instruction = clean(step["instruction"]).strip()
        slot = int(step["slot"])
        if (
            not 1 <= len(title) <= 100
            or not 1 <= len(instruction) <= 24000
            or slot not in range(4)
        ):
            raise ValueError("请填写每一步的标题、执行窗格和任务，任务最多 24000 字")
        chosen = step.get("skills")
        if chosen is not None:
            chosen = [x["id"] for x in await catalog.resolve(chosen)]
        result.append(
            dict(
                id=uid(),
                title=title,
                instruction=instruction,
                slot=slot,
                model=clean(step.get("model", "")).strip()[:120],
                effort=normalize_effort(step.get("effort", "")),
                skills=chosen,
                gate=step.get("gate") is True,
                status="pending",
            )
        )
    return result


def replace(p, steps):
    # Reuse only an identical, accepted prefix. Older files remain available.
    idx = 0
    for old, new in zip(p["stages"], steps):
        if old["status"] not in ("done", "gate") or any(
            old.get(k, "") != new.get(k, "")
            for k in (
                "title",
                "instruction",
                "slot",
                "model",
                "effort",
                "skills",
                "gate",
            )
        ):
            break
        steps[idx] = old
        if old["status"] == "gate":
            break
        idx += 1
    status = "idle"
    if steps and idx == len(steps):
        status = "completed"
    elif idx < len(steps) and steps[idx]["status"] == "gate":
        status = "gate"
    p.update(stages=steps, idx=idx, status=status, error="")


def reset(p, idx):
    for step in p["stages"][idx:]:
        step.update(status="pending")
        step.pop("output", None)
    p.update(idx=idx, status="idle", error="")


async def run(engine, p, one):
    while p["idx"] < len(p["stages"]):
        idx = p["idx"]
        step = p["stages"][idx]
        slot = step["slot"]
        step["status"] = "running"
        engine.emit(
            p, slot, "user", f"步骤 {idx + 1} · {step['title']}\n{step['instruction']}"
        )
        previous = "\n".join(f"{x['title']} → {x['output']}" for x in p["stages"][:idx])
        prompt = f"之前已完成的步骤及其文件：\n{previous or '无'}\n本步任务：\n{step['instruction']}\n直接返回本步交付内容，系统会保存为 Markdown。"
        async with asyncio.timeout(p["settings"]["stage_timeout_min"] * 60):
            reply = await engine.agent(
                p,
                slot,
                prompt,
                review=True,
                skill_ids=step["skills"],
                model=step["model"],
                effort=step.get("effort", ""),
            )
        if not reply.strip():
            raise ValueError("没有可保存的结果")
        title = (
            step["title"][:32].translate(str.maketrans("/:\\\n\r", ".··  ")).strip(". ")
        )
        path = f"outputs/{idx + 1:02}-{title}-{uid()[:8]}.md"
        engine.store.put(p, path, reply)
        commit(engine.store.repo(p), "Save step " + str(idx + 1))
        step["output"] = path
        if step["gate"]:
            p.update(status="gate", one=one)
            step["status"] = "gate"
            engine.save(p, "human_gate")
            return
        step["status"] = "done"
        p["idx"] += 1
        engine.save(p, "step_done")
        if one:
            break
    p["status"] = "completed" if p["idx"] == len(p["stages"]) else "idle"
