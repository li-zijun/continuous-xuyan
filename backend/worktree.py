"""Git worktree isolation and per-path file locks for multi-agent shared directories."""

import asyncio
import os
import shutil
import subprocess
from pathlib import Path

from .storage import GIT, clean, read_shared, safe, write_shared

_PATH_LOCKS: dict[str, asyncio.Lock] = {}


def path_lock(target_dir: str | Path, rel_path: str) -> asyncio.Lock:
    key = str((Path(target_dir).resolve() / rel_path))
    lock = _PATH_LOCKS.get(key)
    if lock is None:
        lock = asyncio.Lock()
        _PATH_LOCKS[key] = lock
    return lock


def _run_git(cwd: Path, *args: str, timeout: int = 20) -> tuple[int, str, str]:
    proc = subprocess.run(
        [
            GIT,
            "-c",
            "core.hooksPath=" + os.devnull,
            "-c",
            "commit.gpgSign=false",
            "-c",
            "user.name=Continuous Yanxu",
            "-c",
            "user.email=local@localhost",
            *args,
        ],
        cwd=cwd,
        capture_output=True,
        timeout=timeout,
    )
    return (
        proc.returncode,
        proc.stdout.decode(errors="replace").rstrip("\r\n"),
        proc.stderr.decode(errors="replace").strip(),
    )


def git_root(folder: str | Path) -> Path | None:
    if not folder:
        return None
    p = Path(folder)
    if not p.is_dir():
        return None
    try:
        rc, out, _ = _run_git(p, "rev-parse", "--show-toplevel")
        if rc == 0 and out:
            return Path(out).resolve()
    except (OSError, subprocess.SubprocessError):
        pass
    return None


def _git_common_dir(folder: Path) -> Path | None:
    if not folder.is_dir():
        return None
    try:
        rc, out, _ = _run_git(folder, "rev-parse", "--git-common-dir")
        if rc == 0 and out:
            cand = Path(out)
            if not cand.is_absolute():
                cand = (folder / cand).resolve()
            else:
                cand = cand.resolve()
            return cand
    except (OSError, subprocess.SubprocessError):
        pass
    return None


def _worktree_belongs_to(wt_dir: Path, repo_root: Path) -> bool:
    """Strictly verify a pane worktree directory belongs to repo_root (prevents cross-repo reuse)."""
    if not (wt_dir / ".git").exists():
        return False
    wt_common = _git_common_dir(wt_dir)
    repo_common = _git_common_dir(repo_root)
    return wt_common is not None and repo_common is not None and wt_common == repo_common


def _detach_foreign_worktree(wt_dir: Path, pid: str, slot: int):
    """Safely detach a stale worktree that belonged to an older repository before creating a new one."""
    if not wt_dir.exists():
        return
    old_common = _git_common_dir(wt_dir)
    if old_common is not None and old_common.parent.is_dir():
        old_root = old_common.parent
        _run_git(old_root, "worktree", "remove", "--force", str(wt_dir))
        _run_git(old_root, "worktree", "prune")
        branch = f"yanxu/{pid}/pane-{'abcd'[slot]}"
        _run_git(old_root, "branch", "-D", branch)
    if wt_dir.exists():
        shutil.rmtree(wt_dir, ignore_errors=True)


def is_git_repo(folder: str | Path) -> bool:
    return git_root(folder) is not None


def _slot_dir(store_home: Path, pid: str, slot: int) -> Path:
    letter = "abcd"[slot]
    return store_home / pid / "shared_worktrees" / f"pane-{letter}"


def ensure_pane_worktree(
    store_home: Path, pid: str, slot: int, shared_dir: str | Path
) -> dict | None:
    """Create or reuse an isolated git worktree strictly belonging to shared_dir's repo."""
    root = git_root(shared_dir)
    if root is None:
        return None
    rc_head, head_sha, _ = _run_git(root, "rev-parse", "--verify", "HEAD")
    if rc_head != 0 or not head_sha:
        return None
    wt_dir = _slot_dir(store_home, pid, slot)
    letter = "abcd"[slot]
    branch = f"yanxu/{pid}/pane-{letter}"
    rel_sub = Path(shared_dir).resolve().relative_to(root)
    if (wt_dir / ".git").exists():
        if _worktree_belongs_to(wt_dir, root):
            eff = (wt_dir / rel_sub) if str(rel_sub) != "." else wt_dir
            if eff.is_dir():
                return {
                    "slot": slot,
                    "branch": branch,
                    "root": str(wt_dir),
                    "path": str(eff),
                    "base_repo": str(root),
                }
        else:
            # Stale worktree belonged to a different repo — detach cleanly and never reuse it!
            _detach_foreign_worktree(wt_dir, pid, slot)
    wt_dir.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if wt_dir.exists():
        _run_git(root, "worktree", "remove", "--force", str(wt_dir))
        shutil.rmtree(wt_dir, ignore_errors=True)
    _run_git(root, "worktree", "prune")
    rc_br, _, _ = _run_git(root, "show-ref", "--verify", f"refs/heads/{branch}")
    if rc_br == 0:
        rc, _, err = _run_git(root, "worktree", "add", "-q", str(wt_dir), branch)
    else:
        rc, _, err = _run_git(
            root, "worktree", "add", "-q", "-b", branch, str(wt_dir), "HEAD"
        )
    if rc != 0:
        raise ValueError("创建独立 Git Worktree 失败：" + clean(err)[:260])
    eff = (wt_dir / rel_sub) if str(rel_sub) != "." else wt_dir
    return {
        "slot": slot,
        "branch": branch,
        "root": str(wt_dir),
        "path": str(eff),
        "base_repo": str(root),
    }


def list_pane_worktrees(store_home: Path, pid: str, shared_dir: str | Path) -> list[dict]:
    root = git_root(shared_dir)
    if root is None:
        return []
    rel_sub = Path(shared_dir).resolve().relative_to(root)
    out = []
    for slot in range(4):
        wt_dir = _slot_dir(store_home, pid, slot)
        if not _worktree_belongs_to(wt_dir, root):
            continue
        rc, status_out, _ = _run_git(wt_dir, "status", "--porcelain")
        changed = (
            [line[3:].strip() for line in status_out.splitlines() if len(line) > 3]
            if rc == 0
            else []
        )
        eff = (wt_dir / rel_sub) if str(rel_sub) != "." else wt_dir
        out.append(
            {
                "slot": slot,
                "label": "ABCD"[slot],
                "branch": f"yanxu/{pid}/pane-{'abcd'[slot]}",
                "path": str(eff),
                "changed": changed,
                "dirty": len(changed) > 0,
            }
        )
    return out


def worktree_diff(
    store_home: Path, pid: str, slot: int, shared_dir: str | Path | None = None
) -> str:
    wt_dir = _slot_dir(store_home, pid, slot)
    if not (wt_dir / ".git").exists():
        return ""
    if shared_dir:
        root = git_root(shared_dir)
        if root is None or not _worktree_belongs_to(wt_dir, root):
            return ""
    _, diff_tracked, _ = _run_git(wt_dir, "diff", "--no-ext-diff", "HEAD")
    _, untracked, _ = _run_git(wt_dir, "ls-files", "--others", "--exclude-standard")
    parts = [diff_tracked] if diff_tracked else []
    for rel in untracked.splitlines():
        rel = rel.strip()
        if not rel:
            continue
        try:
            body = read_shared(str(wt_dir), rel)
            lines = "\n".join("+" + ln for ln in body.splitlines()[:200])
            parts.append(f"--- /dev/null\n+++ b/{rel}\n{lines}")
        except ValueError:
            continue
    return clean("\n\n".join(parts))[:120000]


def _worktree_base_content(wt_dir: Path, rel_repo: str) -> tuple[bool, str]:
    """Return (existed_in_head, exact_content) for rel_repo at the worktree's HEAD commit."""
    proc = subprocess.run(
        [GIT, "-c", "core.hooksPath=" + os.devnull, "show", f"HEAD:{rel_repo}"],
        cwd=wt_dir,
        capture_output=True,
        timeout=20,
    )
    if proc.returncode != 0:
        return False, ""
    return True, clean(proc.stdout.decode(errors="replace"))


def apply_worktree_to_shared(
    store_home: Path,
    pid: str,
    slot: int,
    shared_dir: str | Path,
    force: bool = False,
) -> list[dict]:
    """Copy modified/new files from an isolated pane worktree back into shared_dir.

    Performs atomic conflict detection against the worktree's base HEAD before writing ANY file,
    refusing to overwrite newer manual changes in shared_dir unless force=True.
    """
    root = git_root(shared_dir)
    wt_dir = _slot_dir(store_home, pid, slot)
    if root is None or not _worktree_belongs_to(wt_dir, root):
        raise ValueError("该窗格尚未在当前仓库建立独立的工作副本")
    rel_sub = Path(shared_dir).resolve().relative_to(root)
    src_base = (wt_dir / rel_sub) if str(rel_sub) != "." else wt_dir
    rc, status_out, _ = _run_git(wt_dir, "status", "--porcelain")
    if rc != 0:
        raise ValueError("读取工作副本变更状态失败")

    # Preflight pass: validate paths & detect conflicts before touching disk
    staged = []
    conflicts = []
    for line in status_out.splitlines():
        if len(line) < 4:
            continue
        code = line[:2]
        rel_repo = line[3:].strip()
        if " -> " in rel_repo:
            rel_repo = rel_repo.split(" -> ", 1)[1].strip()
        src_file = wt_dir / rel_repo
        try:
            rel_shared = src_file.resolve().relative_to(src_base.resolve()).as_posix()
        except ValueError:
            continue
        if "D" in code:
            continue
        target_file = safe(shared_dir, rel_shared)
        body = read_shared(str(src_base), rel_shared)
        existed_now = target_file.is_file()
        before = read_shared(str(shared_dir), rel_shared) if existed_now else ""
        if before == body and existed_now:
            continue
        if not force:
            existed_base, base_text = _worktree_base_content(wt_dir, rel_repo)
            if existed_base:
                # Tracked file: check if main working directory drifted since worktree branched
                if not existed_now or before != base_text:
                    conflicts.append(rel_shared)
            else:
                # New untracked file in worktree: conflict if main dir already created a different file
                if existed_now and before != body:
                    conflicts.append(rel_shared)
        staged.append(
            {
                "path": rel_shared,
                "before": before,
                "after": body,
                "existed": existed_now,
            }
        )

    if conflicts:
        raise ValueError(
            "检测到主目录文件自建立副本后已被修改，为防覆盖你的最新内容已阻止合入："
            + "、".join(conflicts[:6])
        )

    applied = []
    for item in staged:
        write_shared(str(shared_dir), item["path"], item["after"])
        applied.append(item)
    return applied


def remove_pane_worktree(
    store_home: Path, pid: str, slot: int, shared_dir: str | Path | None = None
):
    wt_dir = _slot_dir(store_home, pid, slot)
    root = git_root(shared_dir) if shared_dir else None
    if root is not None and _worktree_belongs_to(wt_dir, root):
        _run_git(root, "worktree", "remove", "--force", str(wt_dir))
        _run_git(root, "worktree", "prune")
        branch = f"yanxu/{pid}/pane-{'abcd'[slot]}"
        _run_git(root, "branch", "-D", branch)
    elif wt_dir.exists():
        _detach_foreign_worktree(wt_dir, pid, slot)
    if wt_dir.exists():
        shutil.rmtree(wt_dir, ignore_errors=True)


def remove_all_worktrees(
    store_home: Path, pid: str, shared_dir: str | Path | None = None
):
    for slot in range(4):
        remove_pane_worktree(store_home, pid, slot, shared_dir)
