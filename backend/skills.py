"""Only files discovered locally or by the official client can be selected."""

import asyncio
import difflib
import hashlib
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import yaml

from .agents import Agent, Failure, binary, env_for_cli, kill_tree, spawn
from .storage import ROOT, clean, uid

MAX_SKILLS = 8
MAX_GITHUB_INSTALL = 20

REPO_LICENSES = {
    "Chachamaru127/claude-code-harness": "MIT",
    "anthropics/skills": "Apache-2.0",
    "openai/skills": "Apache-2.0",
    "emilkowalski/skills": "MIT",
    "addyosmani/agent-skills": "MIT",
}

HARNESS_PHASES = {
    "plan": {
        "label": "规划 Plan",
        "skill": "harness-plan",
        "rule": "当前已开启 Harness 规划模式：先调查现状并产出清晰的 spec 范围、拆解步骤、验收标准（DoD）与待确认风险，在用户确认前不要直接修改代码。",
    },
    "work": {
        "label": "执行 Work",
        "skill": "harness-work",
        "rule": "当前已开启 Harness 执行模式：按已确认计划与验收标准小步推进、先运行验证再宣称完成；任何文件修改必须通过工作台差异审批。",
    },
    "review": {
        "label": "独立审查 Review",
        "skill": "harness-review",
        "rule": "当前已开启 Harness 独立审查模式（只读）：严禁改写文件；按「必须改 / 建议改」列出具体位置、根因、验证方法与安全核查结果。",
    },
    "sync": {
        "label": "状态同步 Sync",
        "skill": "harness-sync",
        "rule": "当前已开启 Harness 同步模式：对照计划与当前代码/产物，标出已完成项、偏移项、未完成项与下一步最小动作。",
    },
    "release": {
        "label": "验收发布 Release",
        "skill": "harness-release",
        "rule": "当前已开启 Harness 验收发布模式：仅基于实际运行过的验证证据整理变更说明、回归检查清单与已知限制，绝不编造未运行的测试结果。",
    },
}

ONLINE_SKILL_MANIFEST = (
    # Claude Code Harness v5.16.0
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-plan/SKILL.md", "harness-plan"),
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-work/SKILL.md", "harness-work"),
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-review/SKILL.md", "harness-review"),
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-sync/SKILL.md", "harness-sync"),
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-release/SKILL.md", "harness-release"),
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-accept/SKILL.md", "harness-accept"),
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-loop/SKILL.md", "harness-loop"),
    ("harness", "Chachamaru127/claude-code-harness", "v5.16.0", "skills/harness-plan-brief/SKILL.md", "harness-plan-brief"),
    # Anthropic official skills
    ("curated", "anthropics/skills", "main", "skills/frontend-design/SKILL.md", "frontend-design"),
    ("curated", "anthropics/skills", "main", "skills/doc-coauthoring/SKILL.md", "doc-coauthoring"),
    ("curated", "anthropics/skills", "main", "skills/docx/SKILL.md", "docx"),
    ("curated", "anthropics/skills", "main", "skills/pdf/SKILL.md", "pdf"),
    ("curated", "anthropics/skills", "main", "skills/pptx/SKILL.md", "pptx"),
    ("curated", "anthropics/skills", "main", "skills/xlsx/SKILL.md", "xlsx"),
    ("curated", "anthropics/skills", "main", "skills/internal-comms/SKILL.md", "internal-comms"),
    ("curated", "anthropics/skills", "main", "skills/webapp-testing/SKILL.md", "webapp-testing"),
    ("curated", "anthropics/skills", "main", "skills/mcp-builder/SKILL.md", "mcp-builder"),
    ("curated", "anthropics/skills", "main", "skills/canvas-design/SKILL.md", "canvas-design"),
    ("curated", "anthropics/skills", "main", "skills/theme-factory/SKILL.md", "theme-factory"),
    ("curated", "anthropics/skills", "main", "skills/skill-creator/SKILL.md", "skill-creator"),
    # OpenAI official curated skills
    ("curated", "openai/skills", "main", "skills/.curated/define-goal/SKILL.md", "define-goal"),
    ("curated", "openai/skills", "main", "skills/.curated/jupyter-notebook/SKILL.md", "jupyter-notebook"),
    ("curated", "openai/skills", "main", "skills/.curated/gh-fix-ci/SKILL.md", "gh-fix-ci"),
    ("curated", "openai/skills", "main", "skills/.curated/gh-address-comments/SKILL.md", "gh-address-comments"),
    ("curated", "openai/skills", "main", "skills/.curated/cli-creator/SKILL.md", "cli-creator"),
    # Emil Kowalski design engineering skills
    ("curated", "emilkowalski/skills", "main", "skills/apple-design/SKILL.md", "apple-design"),
    ("curated", "emilkowalski/skills", "main", "skills/emil-design-eng/SKILL.md", "emil-design-eng"),
    ("curated", "emilkowalski/skills", "main", "skills/improve-animations/SKILL.md", "improve-animations"),
    ("curated", "emilkowalski/skills", "main", "skills/prototype/SKILL.md", "prototype"),
    # Addy Osmani engineering skills
    ("curated", "addyosmani/agent-skills", "main", "skills/spec-driven-development/SKILL.md", "spec-driven-development"),
    ("curated", "addyosmani/agent-skills", "main", "skills/planning-and-task-breakdown/SKILL.md", "planning-and-task-breakdown"),
    ("curated", "addyosmani/agent-skills", "main", "skills/code-review-and-quality/SKILL.md", "code-review-and-quality"),
    ("curated", "addyosmani/agent-skills", "main", "skills/debugging-and-error-recovery/SKILL.md", "debugging-and-error-recovery"),
    ("curated", "addyosmani/agent-skills", "main", "skills/context-engineering/SKILL.md", "context-engineering"),
    ("curated", "addyosmani/agent-skills", "main", "skills/idea-refine/SKILL.md", "idea-refine"),
    ("curated", "addyosmani/agent-skills", "main", "skills/security-and-hardening/SKILL.md", "security-and-hardening"),
)


async def native():
    exe = binary("codex")
    if not exe:
        raise Failure("未找到 Codex")
    agent = Agent("codex", ROOT, lambda *_: None, None)
    agent.proc = await spawn([exe, "app-server"], ROOT, env_for_cli())
    reader = asyncio.create_task(agent.stderr())
    try:
        await agent.request(
            "initialize", {"clientInfo": {"name": "yanxu", "version": "2.0"}}
        )
        await agent.write({"method": "initialized", "params": {}})
        result = await agent.request(
            "skills/list", {"cwds": [str(ROOT)], "forceReload": True}
        )
        return result["data"][0]["skills"]
    finally:
        await kill_tree(agent.proc)
        reader.cancel()
        await asyncio.gather(reader, return_exceptions=True)


def read_skill(path):
    if path.name != "SKILL.md" or not path.is_file() or path.stat().st_size > 1_000_000:
        raise ValueError("Skill 文件已移除或过大，请刷新技能库")
    raw = path.read_text(encoding="utf-8-sig")
    match = re.match(r"\A---[ \t]*\n(.*?)\n---[ \t]*(?:\n|$)", raw, re.DOTALL)
    meta = {}
    if match:
        try:
            data = yaml.safe_load(match[1])
            if isinstance(data, dict):
                meta = data
        except yaml.YAMLError:
            pass
    return meta, clean(raw[match.end() :] if match else raw).strip()


def local_paths(home):
    user = Path.home()
    for folder, source in (
        (home / "skills", "自建"),
        (home / "skills_github" / "harness", "Harness"),
        (home / "skills_github" / "installed", "GitHub"),
        (home / "skills_online" / "harness", "Harness"),
        (home / "skills_online" / "curated", "官方精选"),
        (ROOT / "skills_pack" / "harness", "Harness"),
        (ROOT / "skills_pack" / "curated", "官方精选"),
        (user / ".agents/skills", "共享"),
        (user / ".codex/skills", "本机"),
        (user / ".claude/skills", "Claude"),
        (user / ".gemini/config/skills", "Antigravity"),
    ):
        if folder.is_dir():
            for file in folder.glob("*/SKILL.md"):
                yield file, source


_MANIFEST_BY_SLUG = {
    slug.lower(): {
        "repo": repo,
        "version": ref,
        "license": REPO_LICENSES.get(repo, ""),
        "url": f"https://github.com/{repo}/blob/{ref}/{rel}",
    }
    for _grp, repo, ref, rel, slug in ONLINE_SKILL_MANIFEST
}


def _read_provenance(skill_path: Path, slug: str, meta: dict) -> dict:
    prov_file = skill_path.parent / "provenance.json"
    prov = {}
    if prov_file.is_file():
        try:
            data = json.loads(prov_file.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                prov = data
        except (OSError, ValueError):
            pass
    if not prov and slug.lower() in _MANIFEST_BY_SLUG:
        prov = dict(_MANIFEST_BY_SLUG[slug.lower()])
    return {
        "repo": clean(str(prov.get("repo") or meta.get("repository") or ""))[:140],
        "version": clean(str(prov.get("version") or meta.get("version") or ""))[:48],
        "license": clean(str(prov.get("license") or meta.get("license") or ""))[:48],
        "url": clean(str(prov.get("url") or meta.get("homepage") or ""))[:300],
    }


def _unified_diff(old_text: str, new_text: str, name: str) -> str:
    return "".join(
        difflib.unified_diff(
            old_text.splitlines(True),
            new_text.splitlines(True),
            fromfile=f"a/{name}",
            tofile=f"b/{name}",
        )
    )[:40000]


def parse_github_url(raw_url: str) -> dict:
    """Parse any GitHub repo/tree/blob/raw URL or owner/repo shorthand safely (HTTPS GitHub only)."""
    text = str(raw_url or "").strip()
    if not text or len(text) > 600:
        raise ValueError("请输入有效的 GitHub 链接或 owner/repo")
    if not text.startswith(("http://", "https://")):
        if re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(?:/[^\s]+)?", text):
            parts = text.split("/")
            owner, repo = parts[0], parts[1].removesuffix(".git")
            sub = "/".join(parts[2:]).strip("/")
            return {
                "kind": "file" if sub.endswith("SKILL.md") else "tree",
                "owner": owner,
                "repo": repo,
                "ref": "",
                "path": sub,
            }
        raise ValueError("仅支持 github.com / raw.githubusercontent.com 链接或 owner/repo 格式")
    parsed = urllib.parse.urlsplit(text)
    if parsed.scheme != "https" or parsed.hostname not in (
        "github.com",
        "www.github.com",
        "raw.githubusercontent.com",
    ):
        raise ValueError("出于安全限制，仅允许从 https://github.com 或 raw.githubusercontent.com 安装技能")
    parts = [p for p in parsed.path.split("/") if p]
    if parsed.hostname == "raw.githubusercontent.com":
        if len(parts) < 4:
            raise ValueError("raw.githubusercontent.com 链接不完整")
        owner, repo, ref = parts[0], parts[1], parts[2]
        sub = "/".join(parts[3:])
        return {"kind": "file", "owner": owner, "repo": repo, "ref": ref, "path": sub}
    if len(parts) < 2:
        raise ValueError("GitHub 仓库链接缺少 owner/repo")
    owner, repo = parts[0], parts[1].removesuffix(".git")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", owner) or not re.fullmatch(r"[A-Za-z0-9_.-]+", repo):
        raise ValueError("GitHub 仓库名称格式无效")
    if len(parts) >= 4 and parts[2] in ("blob", "tree"):
        kind = "file" if parts[2] == "blob" else "tree"
        ref = parts[3]
        sub = "/".join(parts[4:]).strip("/")
        return {"kind": kind, "owner": owner, "repo": repo, "ref": ref, "path": sub}
    return {"kind": "tree", "owner": owner, "repo": repo, "ref": "", "path": ""}


def _slug_from_skill(rel_path: str, meta: dict, repo: str) -> str:
    parent = Path(rel_path).parent.name if Path(rel_path).parent.name else ""
    raw = str(meta.get("name") or parent or repo).strip().lower()
    slug = re.sub(r"[^a-z0-9_-]+", "-", raw).strip("-")[:60]
    return slug or "skill-" + uid()[:6]


def discover(home, listed):
    entries = {}
    excluded = set()
    for info in listed:
        path = Path(info["path"])
        if not info["enabled"]:
            excluded.add(path.resolve())
            continue
        if not path.is_file() or path.name != "SKILL.md":
            continue
        raw_name = str(info.get("name") or path.parent.name).lower()
        src = (
            "Harness"
            if raw_name.startswith("harness-")
            else (
                "插件"
                if info.get("pluginId")
                else ("共享" if ".agents" in path.parts else "本机")
            )
        )
        entries[path.resolve()] = (path, src, info)
    for path, src in local_paths(home):
        if path.resolve() not in excluded:
            entries.setdefault(path.resolve(), (path, src, {}))
    items = {}
    seen_pack_names = {}
    for canonical, (path, src, info) in entries.items():
        try:
            meta = {} if info else read_skill(path)[0]
            name = str(info.get("name") or meta.get("name") or path.parent.name)
            lname = name.lower()
            if lname.startswith("harness-"):
                src = "Harness"
            # Avoid showing duplicate copies of Harness / curated skills from both pack and home.
            is_pack = (
                "skills_pack" in path.parts
                or "skills_online" in path.parts
                or "skills_github" in path.parts
            )
            if is_pack and lname in seen_pack_names:
                continue
            if lname.startswith("harness-") and lname in seen_pack_names:
                prev_key, prev_native = seen_pack_names[lname]
                if prev_native and not info:
                    continue
                if info and not prev_native:
                    items.pop(prev_key, None)
            desc = (
                (info.get("interface") or {}).get("shortDescription")
                or info.get("description")
                or meta.get("description")
                or ""
            )
            prov = _read_provenance(path, name, meta)
            key = hashlib.sha256(str(canonical).encode()).hexdigest()[:20]
            items[key] = dict(
                id=key,
                name=clean(name),
                description=" ".join(clean(desc).split())[:650],
                source=src,
                path=str(path),
                native=bool(info),
                repo=prov["repo"],
                version=prov["version"],
                license=prov["license"],
                url=prov["url"],
            )
            if is_pack or lname.startswith("harness-"):
                seen_pack_names[lname] = (key, bool(info))
        except (OSError, ValueError):
            continue
    order = {
        "自建": 0,
        "Harness": 1,
        "GitHub": 2,
        "官方精选": 3,
        "本机": 4,
        "共享": 5,
        "Antigravity": 6,
        "插件": 7,
    }
    return dict(
        sorted(
            items.items(),
            key=lambda i: (
                order.get(i[1]["source"], 9),
                i[1]["name"].lower(),
            ),
        )
    )


class Catalog:
    def __init__(self, home):
        self.home = home
        self.items = None
        self.notice = ""
        self.lock = asyncio.Lock()
        self._previews = {}

    async def load(self, refresh=False):
        async with self.lock:
            if self.items is None or refresh:
                self.notice = ""
                try:
                    listed = await asyncio.wait_for(native(), 10)
                except (
                    Failure,
                    TimeoutError,
                    ValueError,
                    KeyError,
                    IndexError,
                    OSError,
                ):
                    listed = []
                    self.notice = "Codex 技能列表暂不可用，仅显示本机可读取的指令。"
                self.items = await asyncio.to_thread(discover, self.home, listed)
            return {"items": list(self.items.values()), "notice": self.notice}

    async def create(self, name, description, body):
        name = name.strip()
        if (
            not 1 <= len(name) <= 60
            or not re.fullmatch(r"[\w .-]+", name)
            or not 1 <= len(body.strip()) <= 40000
        ):
            raise ValueError(
                "名称可用中英文、数字、空格、点、短横线或下划线，指令需要 1 至 40000 字"
            )
        folder = self.home / "skills" / uid()
        folder.mkdir(mode=0o700, parents=True)
        meta = yaml.safe_dump(
            {"name": clean(name), "description": clean(description.strip())[:500]},
            allow_unicode=True,
        )
        path = folder / "SKILL.md"
        path.write_text(
            "---\n" + meta + "---\n\n" + clean(body.strip()) + "\n", encoding="utf-8"
        )
        result = await self.load(True)
        result["created"] = next(
            x["id"] for x in result["items"] if x["path"] == str(path)
        )
        return result

    async def find_by_name(self, skill_name: str):
        await self.load()
        target = skill_name.lower()
        # Prefer native Codex skill when available, otherwise bundled/online pack.
        matches = [
            item
            for item in self.items.values()
            if item["name"].lower() == target
        ]
        if not matches:
            return None
        matches.sort(key=lambda x: (not x["native"], x["source"] != "Harness"))
        return matches[0]["id"]

    def _prune_previews(self):
        now = time.monotonic()
        for k in [k for k, v in self._previews.items() if now - v["at"] > 900]:
            self._previews.pop(k, None)

    async def sync_online_preview(self):
        """Fetch latest official SKILL.md files into memory and return diff preview before applying."""
        self._prune_previews()
        base_online = self.home / "skills_online"
        base_pack = ROOT / "skills_pack"
        headers = {
            "User-Agent": "Continuous-Yanxu-Skill-Sync/3.0",
            "Accept": "application/vnd.github.raw",
        }

        def fetch_one(entry):
            group, repo, ref, rel, slug = entry
            url = f"https://raw.githubusercontent.com/{repo}/{ref}/{rel}"
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=12) as resp:
                raw = resp.read(300_000)
            text = clean(raw.decode("utf-8"))
            if "\0" in text or len(text.strip()) < 20:
                raise ValueError("技能文件无效")
            cur_file = base_online / group / slug / "SKILL.md"
            if not cur_file.is_file():
                cur_file = base_pack / group / slug / "SKILL.md"
            old_text = (
                clean(cur_file.read_text(encoding="utf-8-sig"))
                if cur_file.is_file()
                else ""
            )
            status = (
                "new"
                if not old_text
                else ("unchanged" if old_text.strip() == text.strip() else "updated")
            )
            return {
                "group": group,
                "slug": slug,
                "name": slug,
                "repo": repo,
                "version": ref,
                "license": REPO_LICENSES.get(repo, ""),
                "url": f"https://github.com/{repo}/blob/{ref}/{rel}",
                "status": status,
                "diff": _unified_diff(old_text, text, f"{slug}/SKILL.md")
                if status != "unchanged"
                else "",
                "body": text,
            }

        sem = asyncio.Semaphore(6)

        async def run_one(entry):
            async with sem:
                return await asyncio.to_thread(fetch_one, entry)

        results = await asyncio.gather(
            *(run_one(e) for e in ONLINE_SKILL_MANIFEST), return_exceptions=True
        )
        ok_items = [r for r in results if isinstance(r, dict)]
        failed = len(results) - len(ok_items)
        if not ok_items:
            raise ValueError(
                "暂时无法连接 GitHub 技能源，请检查网络后重试（已内置 36 个官方技能可直接使用）。"
            )
        token = uid()
        self._previews[token] = {"at": time.monotonic(), "kind": "official", "items": ok_items}
        return {
            "token": token,
            "failed": failed,
            "summary": {
                "new": sum(1 for x in ok_items if x["status"] == "new"),
                "updated": sum(1 for x in ok_items if x["status"] == "updated"),
                "unchanged": sum(1 for x in ok_items if x["status"] == "unchanged"),
            },
            "items": [
                {k: v for k, v in x.items() if k != "body"}
                for x in ok_items
            ],
        }

    async def sync_online_apply(self, token: str, slugs=None):
        self._prune_previews()
        staged = self._previews.get(token)
        if not staged or staged.get("kind") != "official":
            raise ValueError("更新预览已过期，请重新检查官方技能更新")
        wanted = set(slugs) if isinstance(slugs, list) and slugs else None
        base = self.home / "skills_online"
        written = []
        for item in staged["items"]:
            if wanted is not None and item["slug"] not in wanted:
                continue
            if wanted is None and item["status"] == "unchanged":
                continue
            dest = base / item["group"] / item["slug"] / "SKILL.md"
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_name(".tmp-" + uid())
            tmp.write_text(item["body"], encoding="utf-8")
            tmp.replace(dest)
            (dest.parent / "provenance.json").write_text(
                json.dumps(
                    {
                        "repo": item["repo"],
                        "version": item["version"],
                        "license": item["license"],
                        "url": item["url"],
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
                encoding="utf-8",
            )
            written.append(item["slug"])
        self._previews.pop(token, None)
        data = await self.load(True)
        return {**data, "synced": len(written), "failed": 0}

    async def sync_online(self):
        preview = await self.sync_online_preview()
        all_slugs = [x["slug"] for x in preview["items"]]
        res = await self.sync_online_apply(preview["token"], all_slugs)
        res["failed"] = preview["failed"]
        return res

    async def install_github_preview(self, raw_url: str):
        """Inspect a GitHub URL (repo, directory, or SKILL.md), compute diffs & provenance without writing disk."""
        self._prune_previews()
        spec = parse_github_url(raw_url)
        owner, repo, ref, sub = spec["owner"], spec["repo"], spec["ref"], spec["path"]
        api_headers = {
            "User-Agent": "Continuous-Yanxu-Skill-Installer/3.0",
            "Accept": "application/vnd.github+json",
        }
        raw_headers = {
            "User-Agent": "Continuous-Yanxu-Skill-Installer/3.0",
            "Accept": "application/vnd.github.raw",
        }

        def _get_json(url: str) -> dict:
            req = urllib.request.Request(url, headers=api_headers)
            with urllib.request.urlopen(req, timeout=14) as resp:
                return json.loads(resp.read(1_200_000).decode("utf-8"))

        def _get_text(url: str) -> str:
            req = urllib.request.Request(url, headers=raw_headers)
            with urllib.request.urlopen(req, timeout=14) as resp:
                raw = resp.read(300_000)
            text = clean(raw.decode("utf-8"))
            if "\0" in text or len(text.strip()) < 10:
                raise ValueError("技能文件不是有效的纯文本 Markdown")
            return text

        def discover_and_fetch():
            license_id = REPO_LICENSES.get(f"{owner}/{repo}", "")
            resolved_ref = ref
            try:
                repo_meta = _get_json(f"https://api.github.com/repos/{owner}/{repo}")
                if not resolved_ref:
                    resolved_ref = str(repo_meta.get("default_branch") or "main")
                lic = (repo_meta.get("license") or {}).get("spdx_id")
                if lic and lic != "NOASSERTION":
                    license_id = str(lic)
            except urllib.error.HTTPError as exc:
                if exc.code == 404:
                    raise ValueError(f"未找到公开 GitHub 仓库 {owner}/{repo}（私有仓库无法直接免登抓取）") from exc
                if not resolved_ref:
                    resolved_ref = "main"
            except Exception:
                if not resolved_ref:
                    resolved_ref = "main"

            candidates = []
            if spec["kind"] == "file" and sub.endswith(".md"):
                candidates = [sub]
            else:
                try:
                    tree = _get_json(
                        f"https://api.github.com/repos/{owner}/{repo}/git/trees/{urllib.parse.quote(resolved_ref, safe='')}?recursive=1"
                    )
                    prefix = (sub.strip("/") + "/") if sub.strip("/") else ""
                    for node in tree.get("tree", []):
                        if node.get("type") != "blob":
                            continue
                        p = str(node.get("path") or "")
                        if prefix and not p.startswith(prefix):
                            continue
                        if Path(p).name == "SKILL.md":
                            candidates.append(p)
                except Exception as exc:
                    if sub:
                        candidates = [sub.strip("/") + "/SKILL.md"]
                    else:
                        raise ValueError("读取仓库目录结构失败，请检查链接或网络：" + clean(str(exc))[:160]) from exc

            if not candidates:
                raise ValueError(
                    f"在 {owner}/{repo} 中未找到 SKILL.md 技能文件。请提供包含 SKILL.md 的仓库或具体子目录链接。"
                )
            truncated = len(candidates) > MAX_GITHUB_INSTALL
            candidates = candidates[:MAX_GITHUB_INSTALL]

            base_gh = self.home / "skills_github"
            staged_items = []
            for rel_path in candidates:
                raw_u = f"https://raw.githubusercontent.com/{owner}/{repo}/{urllib.parse.quote(resolved_ref, safe='')}/{urllib.parse.quote(rel_path, safe='/')}"
                text = _get_text(raw_u)
                meta = {}
                match = re.match(r"\A---[ \t]*\n(.*?)\n---[ \t]*(?:\n|$)", text, re.DOTALL)
                if match:
                    try:
                        parsed_meta = yaml.safe_load(match[1])
                        if isinstance(parsed_meta, dict):
                            meta = parsed_meta
                    except yaml.YAMLError:
                        pass
                slug = _slug_from_skill(rel_path, meta, repo)
                name = clean(str(meta.get("name") or slug))[:64]
                desc = clean(str(meta.get("description") or ""))[:400]
                is_harness = slug.startswith("harness-") or "harness" in repo.lower()
                group = "harness" if is_harness else "installed"
                dest = base_gh / group / slug / "SKILL.md"
                old_text = (
                    clean(dest.read_text(encoding="utf-8-sig"))
                    if dest.is_file()
                    else ""
                )
                status = (
                    "new"
                    if not old_text
                    else ("unchanged" if old_text.strip() == text.strip() else "updated")
                )
                item_license = str(meta.get("license") or license_id or "未声明")
                staged_items.append(
                    {
                        "slug": slug,
                        "name": name,
                        "description": " ".join(desc.split()),
                        "group": group,
                        "repo": f"{owner}/{repo}",
                        "version": resolved_ref,
                        "license": item_license,
                        "relPath": rel_path,
                        "url": f"https://github.com/{owner}/{repo}/blob/{resolved_ref}/{rel_path}",
                        "status": status,
                        "diff": _unified_diff(old_text, text, f"{slug}/SKILL.md")
                        if status != "unchanged"
                        else "",
                        "bodyPreview": text[:2000],
                        "body": text,
                    }
                )
            return {
                "repo": f"{owner}/{repo}",
                "version": resolved_ref,
                "license": license_id or "未声明",
                "truncated": truncated,
                "items": staged_items,
            }

        fetched = await asyncio.to_thread(discover_and_fetch)
        token = uid()
        self._previews[token] = {
            "at": time.monotonic(),
            "kind": "github",
            "items": fetched["items"],
        }
        return {
            "token": token,
            "repo": fetched["repo"],
            "version": fetched["version"],
            "license": fetched["license"],
            "truncated": fetched["truncated"],
            "items": [
                {k: v for k, v in x.items() if k != "body"}
                for x in fetched["items"]
            ],
        }

    async def install_github_apply(self, token: str, slugs=None):
        self._prune_previews()
        staged = self._previews.get(token)
        if not staged or staged.get("kind") != "github":
            raise ValueError("安装预览已过期，请重新解析 GitHub 链接")
        wanted = set(slugs) if isinstance(slugs, list) and slugs else None
        base = self.home / "skills_github"
        paths = []
        installed_names = []
        for item in staged["items"]:
            if wanted is not None and item["slug"] not in wanted:
                continue
            dest = base / item["group"] / item["slug"] / "SKILL.md"
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_name(".tmp-" + uid())
            tmp.write_text(item["body"], encoding="utf-8")
            tmp.replace(dest)
            (dest.parent / "provenance.json").write_text(
                json.dumps(
                    {
                        "repo": item["repo"],
                        "version": item["version"],
                        "license": item["license"],
                        "url": item["url"],
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
                encoding="utf-8",
            )
            paths.append(str(dest.resolve()))
            installed_names.append(item["name"])
        if not paths:
            raise ValueError("请至少勾选一项要安装的技能")
        self._previews.pop(token, None)
        data = await self.load(True)
        installed_ids = [
            x["id"] for x in data["items"] if str(Path(x["path"]).resolve()) in paths
        ]
        return {
            **data,
            "installed": installed_names,
            "installedIds": installed_ids,
        }

    async def resolve(self, ids):
        if (
            not isinstance(ids, list)
            or len(ids) > MAX_SKILLS
            or any(not isinstance(k, str) for k in ids)
        ):
            raise ValueError(f"每次最多选择 {MAX_SKILLS} 个 Skill")
        if not ids:
            return []
        await self.load()
        if any(k not in self.items for k in ids):
            raise ValueError("有 Skill 已不可用，请重新选择")
        return [self.items[k] for k in dict.fromkeys(ids)]

    async def prepare(self, who, ids):
        native_input, blocks, labels = [], [], []
        for item in await self.resolve(ids):
            name = item["name"]
            path = Path(item["path"])
            if not path.is_file():
                raise ValueError(f"{name} 已移动，请刷新技能库")
            if who == "codex" and item["native"]:
                native_input.append({"type": "skill", "name": name, "path": str(path)})
                blocks.append("$" + name)
                labels.append(name + "（原生）")
            else:
                body = read_skill(path)[1]
                if not body:
                    raise ValueError(name + " 没有可读取的指令")
                blocks.append(f"【{name}】\n{body}")
                labels.append(name + "（指令）")
        context = "\n\n".join(blocks)
        if len(context) > 80000:
            raise ValueError("所选 Skill 指令超过 8 万字，请减少选择或拆成多个步骤")
        if context:
            context = (
                "用户选用的 Skill 如下。遵循本次任务的读写与权限限制，不得自行安装依赖或改变权限。缺少所需工具时请明确说明。\n"
                + context
                + "\n\n以下为本次工作要求：\n"
            )
        return native_input, context, labels
