import React, { useState } from "react";
import {
  Check,
  FileCode2,
  FolderGit2,
  GitBranch,
  GitMerge,
  RotateCcw,
  Trash2,
} from "lucide-react";

function DiffBlock({ diff }: { diff: string }) {
  if (!diff.trim()) {
    return <p className="muted">无文本差异记录。</p>;
  }
  return (
    <pre className="diff">
      {diff.split("\n").map((line, i) => (
        <div
          key={i}
          className={
            line.startsWith("+") && !line.startsWith("+++")
              ? "add"
              : line.startsWith("-") && !line.startsWith("---")
                ? "del"
                : ""
          }
        >
          {line || " "}
        </div>
      ))}
    </pre>
  );
}

export function ChangesModal({
  p,
  api,
  run,
  notify,
  close,
}: {
  p: any;
  api: (action: string, data?: any) => Promise<any>;
  run: (action: string, data?: any, success?: string) => Promise<boolean>;
  notify: (msg: string) => void;
  close: () => void;
}) {
  const [tab, setTab] = useState<"history" | "worktrees">(
    p.shared_is_git && p.worktrees?.length ? "worktrees" : "history",
  );
  const [expanded, setExpanded] = useState<string>("");
  const [wtDiff, setWtDiff] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const active = !!p.active.length;

  const inspectWorktree = async (slot: number) => {
    try {
      const r = await api("worktree_diff", { slot });
      setWtDiff((prev) => ({ ...prev, [slot]: r.text || "暂无未合入改动" }));
    } catch (e: any) {
      notify(e.message);
    }
  };

  return (
    <div className="changesRoot">
      <div className="docTabs" role="group" aria-label="变更类型">
        <button
          type="button"
          aria-pressed={tab === "history"}
          onClick={() => setTab("history")}
        >
          文件变更与回滚 · {(p.file_history || []).length}
        </button>
        <button
          type="button"
          aria-pressed={tab === "worktrees"}
          onClick={() => setTab("worktrees")}
        >
          Git Worktree 隔离 · {(p.worktrees || []).length}
        </button>
      </div>

      {tab === "history" ? (
        <div className="changesList">
          {!(p.file_history || []).length ? (
            <div className="empty">
              <FileCode2 />
              <b>暂无文件写入记录</b>
              <p>
                通过「改前确认」「自动执行」或 Worktree 合入写入的文件，都会在这里保留差异与一键回滚快照。
              </p>
            </div>
          ) : (
            (p.file_history || []).map((ch: any) => {
              const isOpen = expanded === ch.id;
              return (
                <div
                  className={"changeCard " + (ch.rolled_back ? "done" : "")}
                  key={ch.id}
                >
                  <div className="changeRow">
                    <FileCode2 />
                    <div className="changeMeta">
                      <b>{ch.path}</b>
                      <small>
                        窗格 {"ABCD"[ch.pane] || "A"} ·{" "}
                        {ch.scope === "workspace"
                          ? "任务文件"
                          : ch.scope === "worktree"
                            ? `Worktree (${ch.worktree_branch})`
                            : "共享目录"}{" "}
                        ·{" "}
                        {new Date(ch.at * 1000).toLocaleTimeString("zh-CN", {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                          hour12: false,
                        })}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="light"
                      onClick={() => setExpanded(isOpen ? "" : ch.id)}
                    >
                      {isOpen ? "收起差异" : "查看 Diff"}
                    </button>
                    {ch.rolled_back ? (
                      <span className="rolledTag">
                        <Check />
                        已回滚
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="solid"
                        disabled={active || busy}
                        onClick={async () => {
                          setBusy(true);
                          await run(
                            "rollback",
                            { id: ch.id },
                            `已一键回滚 ${ch.path}`,
                          );
                          setBusy(false);
                        }}
                      >
                        <RotateCcw />
                        一键回滚
                      </button>
                    )}
                  </div>
                  {isOpen && (
                    <div className="changeDiffWrap">
                      <DiffBlock diff={ch.diff || ""} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="changesList">
          {p.shared_is_git ? (
            <>
              <div className="wtToggleRow">
                <FolderGit2 />
                <div>
                  <b>共享仓库工作方式（避免覆盖与未提交可见性）</b>
                  <small>
                    自动模式：单助手时直连原目录（能直接看到你未提交的本地代码，改前确认并支持回滚）；多助手同时协作时自动切到各自独立工作副本。
                  </small>
                </div>
                <div className="wtModeSeg" role="group" aria-label="工作副本模式">
                  {(
                    [
                      ["auto", "自动"],
                      ["always", "始终独立副本"],
                      ["off", "共享同目录"],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      disabled={active}
                      aria-pressed={(p.worktree_mode || "auto") === val}
                      onClick={() => run("set_worktree_mode", { mode: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              {!(p.worktrees || []).length ? (
                <div className="empty">
                  <GitBranch />
                  <b>尚未创建窗格 Worktree</b>
                  <p>
                    当你在共享 Git 仓库的任务里向任意窗格发消息时，系统会自动为该窗格创建独立的 Worktree 分支。
                  </p>
                </div>
              ) : (
                p.worktrees.map((wt: any) => (
                  <div className="changeCard" key={wt.slot}>
                    <div className="changeRow">
                      <GitBranch />
                      <div className="changeMeta">
                        <b>
                          窗格 {wt.label} · <code>{wt.branch}</code>
                        </b>
                        <small>
                          {wt.dirty
                            ? `包含 ${wt.changed.length} 个改动文件：${wt.changed.slice(0, 3).join("、")}`
                            : "工作树干净，暂无未合入改动"}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="light"
                        onClick={() => inspectWorktree(wt.slot)}
                      >
                        查看 Diff
                      </button>
                      <button
                        type="button"
                        className="solid"
                        disabled={active || busy || !wt.dirty}
                        onClick={async () => {
                          setBusy(true);
                          await run(
                            "worktree_apply",
                            { slot: wt.slot },
                            `已将窗格 ${wt.label} 的改动合入主共享目录（可一键回滚）`,
                          );
                          setBusy(false);
                        }}
                      >
                        <GitMerge />
                        合入主目录
                      </button>
                      <button
                        type="button"
                        className="icon"
                        title="清理此 Worktree"
                        disabled={active || busy}
                        onClick={async () => {
                          setBusy(true);
                          await run(
                            "worktree_discard",
                            { slot: wt.slot },
                            `已清理窗格 ${wt.label} 的独立 Worktree`,
                          );
                          setBusy(false);
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                    {wtDiff[wt.slot] != null && (
                      <div className="changeDiffWrap">
                        <DiffBlock diff={wtDiff[wt.slot]} />
                      </div>
                    )}
                  </div>
                ))
              )}
            </>
          ) : (
            <div className="empty">
              <FolderGit2 />
              <b>
                {p.shared_path
                  ? "当前共享目录不是 Git 仓库（已自动启用文件锁防覆盖）"
                  : "尚未绑定共享目录"}
              </b>
              <p>
                绑定本地 Git 仓库后，系统会自动为双栏/四栏中的不同助手分配独立的 Git Worktree 分支。
              </p>
            </div>
          )}
        </div>
      )}

      <div className="actions">
        <div className="grow" />
        <button type="button" className="solid" onClick={close}>
          关闭
        </button>
      </div>
    </div>
  );
}
