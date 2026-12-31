import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  GitBranch,
  Lightbulb,
  ListChecks,
  Loader2,
  LockKeyhole,
  PenLine,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import { who } from "./Skills";
import { effortShort } from "./effort";

export const RESEARCH_STAGES: Record<string, string> = {
  literature: "文献调研",
  ideas: "选题构思",
  plan: "实验方案",
  experiment: "迭代实验",
  audit: "证据审计",
  writing: "论文写作",
  final: "独立终审",
};

export const RESEARCH_STAGE_SHORT: Record<string, string> = {
  literature: "文献",
  ideas: "选题",
  plan: "方案",
  experiment: "实验",
  audit: "审计",
  writing: "写作",
  final: "终审",
};

export const RESEARCH_MODE: Record<string, string> = {
  cross_review: "交叉审查",
  solo: "单独执行",
  race: "并行竞赛",
  ratchet: "实验棘轮",
};

export const RESEARCH_OUTPUT: Record<string, string> = {
  literature: "literature/survey.md",
  ideas: "ideas.md",
  plan: "plan.md",
  experiment: "candidate.py",
  audit: "claims.md",
  writing: "paper/draft.md",
  final: "reviews/final.md",
};

export const RESEARCH_STATUS: Record<string, string> = {
  running: "运行中",
  idle: "就绪",
  gate: "待确认",
  stopped: "已停止",
  paused: "已暂停",
  failed: "运行失败",
  completed: "已完成",
  pending: "未开始",
  done: "已完成",
  blocked: "待处理",
};

export const RESEARCH_HINTS: Record<string, string> = {
  ideas: "确定研究方向后，下一步将生成实验方案。",
  plan: "请检查下方两个文件。确认将冻结评分脚本和输入，并授权执行基线。",
  final: "核对证据和终审意见。通过后可手动合入 main。",
};

export const RESEARCH_STAGE_ICONS: Record<string, React.ComponentType<any>> = {
  literature: BookOpen,
  ideas: Lightbulb,
  plan: ListChecks,
  experiment: FlaskConical,
  audit: ShieldCheck,
  writing: PenLine,
  final: ClipboardCheck,
};

export function fmtDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  return [
    Math.floor(safe / 3600),
    Math.floor(safe / 60) % 60,
    safe % 60,
  ]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}

const fmtTime = (at: number) =>
  new Date(at * 1000).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

export function ResearchPipelineBar({
  p,
  selectedStageIdx,
  setSelectedStageIdx,
  active,
  read,
  run,
  M,
  configureSettings,
}: {
  p: any;
  selectedStageIdx: number;
  setSelectedStageIdx: (idx: number) => void;
  active: boolean;
  read: (path: string) => void;
  run: (action: string, body?: any, success?: string) => Promise<boolean>;
  M: (modal: any) => void;
  configureSettings: () => void;
}) {
  const sel = selectedStageIdx >= 0 ? p.stages[selectedStageIdx] : null;
  const selOut = sel ? RESEARCH_OUTPUT[sel.id] : "";
  return (
    <div className="researchPipeWrap" role="region" aria-label="Auto-Research 阶段进度条">
      <div className="researchPipeBar">
        <div className="researchPipeSteps" role="tablist" aria-label="研究阶段">
          {p.stages.map((s: any, i: number) => {
            const isSelected = i === selectedStageIdx;
            const isCurrent = i === p.idx && selectedStageIdx < 0;
            const fullName = RESEARCH_STAGES[s.id] || s.id;
            const shortName = RESEARCH_STAGE_SHORT[s.id] || fullName;
            const roleLabel =
              s.mode === "race"
                ? "双模型盲评"
                : s.executor === "codex"
                  ? "Codex"
                  : "Antigravity";
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                title={`${i + 1}. ${fullName} · ${RESEARCH_MODE[s.mode] || s.mode} · ${roleLabel}`}
                className={
                  "researchStagePill " +
                  s.status +
                  (isSelected ? " selected" : isCurrent ? " current" : "")
                }
                onClick={() => setSelectedStageIdx(isSelected ? -1 : i)}
              >
                <span className="pipeStepIdx">
                  {s.status === "done" ? (
                    <Check />
                  ) : s.status === "running" ? (
                    <Loader2 className="spin" />
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="pipeStepName">{shortName}</span>
                {s.human_gate && <LockKeyhole className="pipeLock" />}
                {s.status === "gate" && <i className="dot amber" />}
              </button>
            );
          })}
        </div>
        <div className="researchPipeQuick">
          <button
            type="button"
            title="查看或编辑研究任务书（brief.md）"
            onClick={() => read("brief.md")}
          >
            <FileText />
            <span>任务书</span>
          </button>
          <button
            type="button"
            title="检索 Crossref 书目并存入 literature/"
            onClick={() => M({ type: "lookup", query: "", results: null })}
          >
            <BookOpen />
            <span>检索文献</span>
          </button>
          <button
            type="button"
            title="配置研究预算、审查轮数与默认模型"
            onClick={configureSettings}
          >
            <Settings2 />
            <span>预算</span>
          </button>
          <button
            type="button"
            title="切换研究项目或新建离线示例 / 真实研究"
            onClick={() =>
              M({ type: "researchList", title: "Auto-Research · 自动研究" })
            }
          >
            <FlaskConical />
            <span>切换/新建</span>
          </button>
        </div>
      </div>

      {sel && (
        <div className="researchStageActions">
          <div className="stageActMeta">
            <b>
              {selectedStageIdx + 1}. {RESEARCH_STAGES[sel.id] || sel.id}
            </b>
            <span className={"state " + sel.status}>
              {RESEARCH_STATUS[sel.status] || sel.status}
            </span>
            <span className="muted">
              {RESEARCH_MODE[sel.mode] || sel.mode} ·{" "}
              {sel.mode === "race"
                ? "双路盲评"
                : sel.executor + (sel.reviewer ? " → " + sel.reviewer : "")}
            </span>
          </div>
          <div className="stageActBtns">
            {selOut && p.files.includes(selOut) && (
              <button
                type="button"
                className="light"
                onClick={() => read(selOut)}
              >
                查看产物
              </button>
            )}
            <button
              type="button"
              className="light"
              disabled={active || selectedStageIdx > p.idx}
              onClick={() =>
                M({
                  type: "confirm",
                  title: "回到" + (RESEARCH_STAGES[sel.id] || sel.id),
                  body: "保留历史文件并取消后续阶段的通过状态。之后可编辑输入，重新运行。",
                  yes: () => {
                    setSelectedStageIdx(-1);
                    void run("reset", { idx: selectedStageIdx });
                  },
                })
              }
            >
              重置至此
            </button>
            <button
              type="button"
              className="light"
              disabled={active || selectedStageIdx > p.idx}
              onClick={() =>
                M({
                  type: "confirm",
                  title: "只运行此阶段",
                  body: "保留历史记录，本阶段及下游将重新验收。",
                  yes: () => {
                    setSelectedStageIdx(-1);
                    void run("rerun", { idx: selectedStageIdx, one: true });
                  },
                })
              }
            >
              单步运行
            </button>
            <button
              type="button"
              className="icon"
              aria-label="收起阶段操作栏"
              onClick={() => setSelectedStageIdx(-1)}
            >
              <X />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ResearchBanners({
  p,
  api,
  active,
  loading,
  read,
  M,
  changeProject,
  onGate,
}: {
  p: any;
  api: (action: string, body?: any) => Promise<any>;
  active: boolean;
  loading: boolean;
  read: (path: string) => void;
  M: (modal: any) => void;
  changeProject: (id: string) => void;
  onGate: (ok: boolean) => void;
}) {
  const demoProject = p.projects.find((x: any) => x.demo);
  const liveProject = p.projects.find(
    (x: any) => !x.demo && x.kind === "research",
  );
  const stage = p.stages[p.idx];
  const gate = stage?.status === "gate";
  const showWelcome =
    !p.idx && !active && !p.logs.some((x: any[]) => x.length > 0);

  return (
    <>
      {showWelcome && (
        <div className="notice welcome">
          <div className="nicon">
            <BookOpen />
          </div>
          <div>
            <b>
              {p.demo
                ? "用合成数据跑一次完整流程"
                : p.brief.startsWith("请在这里")
                  ? "直接对话，或先写一份研究任务书"
                  : "研究任务书已准备好"}
            </b>
            <p>
              {p.demo
                ? "示例使用预置对话和实际 Python 计算。"
                : "使用官方客户端并消耗模型额度。提交前请检查研究材料。"}
            </p>
          </div>
          <div className="grow" />
          {p.demo && liveProject ? (
            <button
              type="button"
              className="light"
              onClick={() => changeProject(liveProject.id)}
            >
              切到真实项目
            </button>
          ) : (
            <>
              {demoProject && (
                <button
                  type="button"
                  className="light"
                  onClick={() => changeProject(demoProject.id)}
                >
                  离线示例
                </button>
              )}
              <button
                type="button"
                className="solid"
                onClick={async () => {
                  const r = await api("read", { path: "brief.md" });
                  M({
                    type: "file",
                    path: "brief.md",
                    old: r.text,
                    text: r.text.startsWith("请在这里") ? "" : r.text,
                    edit: true,
                  });
                }}
              >
                编辑任务书
              </button>
            </>
          )}
        </div>
      )}

      {gate && stage && (
        <div className="notice gateBox">
          <div className="nicon">
            <ClipboardCheck />
          </div>
          <div>
            <b>请确认{RESEARCH_STAGES[stage.id] || stage.id}</b>
            <p>{RESEARCH_HINTS[stage.id] || "请核对当前阶段产物后再决定是否继续。"}</p>
            {stage.id === "plan" && (
              <div className="row">
                <button
                  type="button"
                  className="link"
                  onClick={() => read("eval/score.py")}
                >
                  查看评分脚本
                </button>
                <button
                  type="button"
                  className="link"
                  onClick={() => read("candidate.py")}
                >
                  查看基线
                </button>
              </div>
            )}
          </div>
          <div className="grow" />
          <button
            type="button"
            className="light"
            disabled={active}
            onClick={() => onGate(false)}
          >
            退回
          </button>
          <button
            type="button"
            className="solid"
            disabled={loading || active}
            onClick={() => onGate(true)}
          >
            {stage.id === "plan"
              ? "确认并冻结"
              : stage.id === "final"
                ? "确认完成"
                : "确认继续"}
            <ArrowRight />
          </button>
        </div>
      )}
    </>
  );
}

function Metrics({ p, read }: { p: any; read: (path: string) => void }) {
  const rows = (p.trials || []).filter((r: any) => r.mean != null);
  const ys = rows.map((r: any) => r.mean);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const x = (i: number) => 20 + (i * 236) / Math.max(rows.length - 1, 1);
  const y = (n: number) => 107 - ((n - lo) / (hi - lo || 1)) * 83;

  if (!rows.length) {
    return (
      <div className="empty">
        <ChartNoAxesCombined />
        <b>暂无实验数据</b>
        <p>运行迭代实验后，可在此比较每次尝试与基线。</p>
      </div>
    );
  }
  return (
    <div className="metrics">
      <small>当前保留版本 · 平均得分 ↑</small>
      <h1>{p.best?.mean.toFixed(4) ?? "—"}</h1>
      <svg viewBox="0 0 276 140" className="chart">
        {[24, 66, 107].map((v) => (
          <line
            key={v}
            x1="15"
            y1={v}
            x2="261"
            y2={v}
            stroke="var(--line)"
            strokeDasharray="3 3"
          />
        ))}
        <polyline
          points={rows.map((r: any, i: number) => x(i) + "," + y(r.mean)).join(" ")}
          stroke="var(--accent)"
          strokeWidth="2"
          fill="none"
        />
        {rows.map((r: any, i: number) => (
          <g key={r.id}>
            <circle
              cx={x(i)}
              cy={y(r.mean)}
              r="4.5"
              stroke="var(--panel)"
              strokeWidth="1.5"
              fill={r.kept ? "var(--accent)" : "var(--muted)"}
            />
            <text
              x={x(i)}
              y="128"
              fontSize="10"
              textAnchor="middle"
              fill="var(--muted)"
            >
              {i}
            </text>
          </g>
        ))}
      </svg>
      <p>按相同种子配对比较。平均增益超过差值的样本标准差才保留。</p>
      {(p.trials || []).map((r: any) => (
        <button
          type="button"
          className="trial"
          key={r.id}
          onClick={() => read("runs/" + r.id + "/metrics.json")}
        >
          <span>{r.baseline ? "基线" : "候选 " + r.n}</span>
          <code>{r.mean?.toFixed(4) || "—"}</code>
          <small className={r.kept ? "good" : ""}>
            {
              (
                {
                  invalid: "无效",
                  running: "运行中",
                  kept: "保留",
                  discarded: "回退",
                } as Record<string, string>
              )[r.status]
            }
          </small>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}

export function ResearchInspector({
  p,
  api,
  read,
  open,
  notify,
}: {
  p: any;
  api: (action: string, body?: any) => Promise<any>;
  read: (path: string) => void;
  open: (modal: any) => void;
  notify: (msg: string) => void;
}) {
  const [tab, setTab] = useState("产物");
  const [dirs, setDirs] = useState(["literature", "eval", "paper", "reviews"]);
  const [diff, setDiff] = useState("");

  useEffect(() => {
    if (tab === "变更") {
      api("diff")
        .then((r) => setDiff(r.text))
        .catch((e) => notify(e.message));
    }
  }, [tab, p.logs[0].length, p.status, p.id, p.files.length, p.merged]);

  const tree = (prefix = ""): React.ReactNode => {
    const nodes = Array.from(
      new Set<string>(
        p.files
          .filter((f: string) => f.startsWith(prefix))
          .map((f: string) => f.slice(prefix.length).split("/")[0]),
      ),
    );
    return nodes
      .sort((a, b) => Number(b === "brief.md") - Number(a === "brief.md"))
      .map((name) => {
        const path = prefix + name;
        const folder = !p.files.includes(path);
        const expanded = dirs.includes(path);
        return (
          <React.Fragment key={path}>
            <button
              type="button"
              className="file"
              style={{ paddingLeft: 10 + 14 * prefix.split("/").length }}
              title={path}
              onClick={() =>
                folder
                  ? setDirs(
                      expanded
                        ? dirs.filter((x) => x !== path)
                        : [...dirs, path],
                    )
                  : read(path)
              }
            >
              {folder ? (
                <>
                  {expanded ? <ChevronDown /> : <ChevronRight />}
                  {expanded ? (
                    <FolderOpen className="fold" />
                  ) : (
                    <Folder className="fold" />
                  )}
                </>
              ) : name.endsWith("py") ? (
                <FileCode2 className="script" />
              ) : (
                <FileText />
              )}
              <span>{name}</span>
              {name === "eval" && p.frozen && <LockKeyhole />}
            </button>
            {folder && expanded && tree(path + "/")}
          </React.Fragment>
        );
      });
  };

  return (
    <aside className="files" aria-label="研究产物与证据审查抽屉">
      <div className="tabs">
        {["产物", "变更", "指标", "结论", "记录"].map((t) => (
          <button
            type="button"
            key={t}
            onClick={() => setTab(t)}
            className={tab === t ? "chosen" : ""}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "产物" ? (
        <>
          <div className="fhead">
            <FolderOpen />
            <b>research</b>
            <span className="count">{p.files.length}</span>
            <div className="grow" />
            <button
              type="button"
              className="icon"
              title="新增文本文件"
              onClick={() =>
                open({
                  type: "file",
                  path: "notes/",
                  text: "",
                  old: "",
                  edit: true,
                  new: true,
                })
              }
            >
              <FilePlus2 />
            </button>
            <button
              type="button"
              className="icon"
              title="导出研究目录"
              onClick={() => api("export").catch((e) => notify(e.message))}
            >
              <Download />
            </button>
          </div>
          <div className="scroll">{tree()}</div>
          <div className="branch">
            <GitBranch />
            draft <ArrowRight />
            main
            <div className="grow" />
            <button
              type="button"
              className="light"
              onClick={() => setTab("变更")}
            >
              查看变更
            </button>
          </div>
        </>
      ) : tab === "变更" ? (
        <div className="scroll padded">
          <b>draft 与 main 的差异</b>
          <pre className="diff">
            {diff
              ? diff.split("\n").map((l, i) => (
                  <div
                    key={i}
                    className={l[0] === "+" ? "add" : l[0] === "-" ? "del" : ""}
                  >
                    {l || " "}
                  </div>
                ))
              : "没有待合并的变更"}
          </pre>
        </div>
      ) : tab === "指标" ? (
        <div className="scroll">
          <Metrics p={p} read={read} />
        </div>
      ) : tab === "结论" ? (
        <div className="scroll padded">
          {(p.checks || []).map((x: string) => (
            <p key={x} className="error">
              {x}
            </p>
          ))}
          {p.best ? (
            <>
              <b>结论与数字溯源</b>
              <div className="claim">
                保留版本的平均得分为{" "}
                <button
                  type="button"
                  className="citationChip"
                  title="点击跳回原始指标文件"
                  onClick={() => read("runs/" + p.best.id + "/metrics.json")}
                >
                  {p.best.mean.toFixed(4)} ↗
                </button>
                。{p.demo ? "仅限合成数据。" : ""}
                <p>
                  种子结果（点击核查原记录）
                  <br />
                  {(p.best.scores || []).map((sc: any, idx: number) => (
                    <button
                      type="button"
                      key={idx}
                      className="citationChip"
                      onClick={() => read("runs/" + p.best.id + "/metrics.json")}
                    >
                      #{idx + 1}: {sc}
                    </button>
                  ))}
                </p>
                <button
                  type="button"
                  className="light"
                  onClick={() => read("runs/" + p.best.id + "/metrics.json")}
                >
                  原始指标 runs/{p.best.id}/metrics.json <ArrowUpRight />
                </button>
              </div>
              <small>点击以下证据文件即可直接核对原文与引用：</small>
              {[
                "claims.md",
                "literature/survey.md",
                "reviews/audit.md",
                "reviews/final.md",
                "paper/draft.md",
              ]
                .filter((f) => p.files.includes(f))
                .map((f) => (
                  <button
                    type="button"
                    className="file"
                    key={f}
                    onClick={() => read(f)}
                  >
                    <FileText />
                    {f}
                  </button>
                ))}
            </>
          ) : (
            <div className="empty">
              <ShieldCheck />
              <b>尚未生成结论</b>
              <p>审计后可从这里将每条结论与数字点回原始记录。</p>
            </div>
          )}
        </div>
      ) : (
        <div className="scroll padded">
          <b>运行账本（提示词 · 模型 · 输出）</b>
          {!(p.run_ledger || []).length ? (
            <div className="empty">
              <FileCode2 />
              <b>暂无运行账本记录</b>
              <p>
                启动自动研究后，每次模型调用的提示词、模型、推理档位与输出产物都会留痕于此。
              </p>
            </div>
          ) : (
            (p.run_ledger || []).map((entry: any) => (
              <div className="ledgerCard" key={entry.id}>
                <div className="ledgerHead">
                  <b>{RESEARCH_STAGES[entry.stage] || entry.stage}</b>
                  <span className="badge">{who(entry.role)}</span>
                  <small>{entry.model}</small>
                  {entry.effort && entry.effort !== "default" && (
                    <span className="effortBadge custom">
                      {effortShort(entry.effort)}
                    </span>
                  )}
                  <div className="grow" />
                  <small>{fmtTime(entry.at)}</small>
                </div>
                {entry.output_path && p.files.includes(entry.output_path) && (
                  <button
                    type="button"
                    className="citationChip"
                    onClick={() => read(entry.output_path)}
                  >
                    查看产物：{entry.output_path} ↗
                  </button>
                )}
                <details className="rawError">
                  <summary>
                    查看提示词与输出摘要
                    {entry.tokens ? `（${entry.tokens} tokens）` : ""}
                  </summary>
                  <pre>
                    {"【提示词】\n" +
                      entry.prompt +
                      "\n\n【输出摘要】\n" +
                      entry.output_excerpt}
                  </pre>
                </details>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
}
