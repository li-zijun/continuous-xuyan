import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  Columns2,
  FlaskConical,
  FolderGit2,
  GitBranch,
  History,
  Lock,
  MessageSquare,
  Puzzle,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "./i18n";

type FlowNode = {
  id: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  tone: "blue" | "mint" | "indigo" | "amber";
  what: string;
  when: string;
  tip: string;
  action?: string;
  actionLabel?: string;
  next: string[];
};

const NODES_ZH: FlowNode[] = [
  {
    id: "doctor",
    icon: Activity,
    title: "1. 启动自检与语言",
    subtitle: "查客户端 · 查额度 · 十语切换",
    tone: "mint",
    what: "自动检测本机 Codex、Antigravity 与 Claude Code 是否安装、已登录、协议兼容以及当前周期配额状态。",
    when: "首次打开、切换账号或遇到连接/额度提示时，点左下角「本地已连接」随时打开。",
    tip: "额度用尽会直接标出预计恢复时间，不是软件故障；点状态栏即可核实哪一端通、哪一端不通。",
    action: "doctor",
    actionLabel: "打开系统自检",
    next: ["chat", "compare"],
  },
  {
    id: "chat",
    icon: MessageSquare,
    title: "2. 单栏专注对话",
    subtitle: "自然聊天 · 后台续跑 · 重试",
    tone: "blue",
    what: "像日常聊天一样直接描述任务，支持附件导入、停止、重试、关闭窗口后台续跑与完成后提醒。",
    when: "写作、整理纪要、单助手排错或快速验证想法时直接开聊。",
    tip: "若仅想某条消息不带历史聊天记录，可在技能弹窗勾选「不带历史上下文」，不会影响原对话。",
    action: "close",
    actionLabel: "返回输入框",
    next: ["effort", "skills"],
  },
  {
    id: "effort",
    icon: SlidersHorizontal,
    title: "3. 推理档位（Effort）",
    subtitle: "低 / 中 / 高 / 极高 / Ultra",
    tone: "blue",
    what: "按模型真实能力动态提供思考深度档位，明确标注各档位区别与消耗额度快慢。",
    when: "简单问答用「低/中」省额度；复杂重构用「高/极高」；跨模块大难题再开「Ultra/持久」。",
    tip: "只调推理档位不会重置对话上下文；双栏对比时若两端档位不一致，记得点「对齐档位」。",
    action: "configure",
    actionLabel: "配置助手与档位",
    next: ["compare"],
  },
  {
    id: "skills",
    icon: Puzzle,
    title: "4. 技能库 / GitHub",
    subtitle: "贴链接 · 先看差异再安装",
    tone: "indigo",
    what: "把可复用的做事方法装进助手：支持内置精选技能、自建技能，以及直接粘贴任意 GitHub 技能/Harness URL 自动扫描安装。",
    when: "看到好用的 GitHub Skill 或 Harness 仓库时，直接贴 URL，先审阅差异、来源、版本与许可证再确认安装。",
    tip: "「仅本条使用」默认保留聊天上下文；若要独立新语境请单独勾选「不带历史上下文」。",
    action: "skills",
    actionLabel: "打开技能库 / GitHub 安装",
    next: ["harness", "workflow"],
  },
  {
    id: "harness",
    icon: ShieldCheck,
    title: "5. Harness 工程闭环",
    subtitle: "Plan → Work → Review → Release",
    tone: "indigo",
    what: "一键进入结构化工程纪律：先规划确认范围、再小步执行、切独立只读审查、核对进度偏差，最后基于实测证据验收。",
    when: "做中大型功能开发或重构，不想让 AI 还没想清楚就乱改代码时开启。",
    tip: "「审查 Review」阶段会自动强制只读权限，杜绝边审边改。",
    action: "harness",
    actionLabel: "开启 Harness 模式",
    next: ["workflow", "rollback"],
  },
  {
    id: "workflow",
    icon: Workflow,
    title: "6. 自定义多步工作流",
    subtitle: "串联步骤 · 关键节点确认",
    tone: "indigo",
    what: "把重复流程（周报、方案评审、Harness 闭环）编排为顺序步骤，每步可单独指定窗格、模型、推理档位与技能。",
    when: "每周例行整理或需要按固定步骤把前一步输出交给后一步复核时使用。",
    tip: "给关键步骤勾选「完成后等我确认」，就会在关键节点停下等你把关。",
    action: "workflow",
    actionLabel: "编辑工作流",
    next: ["rollback"],
  },
  {
    id: "compare",
    icon: Columns2,
    title: "7. 双栏 / 四栏严谨对比",
    subtitle: "默认同时全发 · 对齐档位互审",
    tone: "blue",
    what: "切换到双栏或四栏时自动选中「同时发给全部」，用完全一致的措辞并行获取多模型回答，并可一键对齐推理档位。",
    when: "拿不准方案优劣、想让 Codex、Antigravity 与 Claude Code 同题竞技或交叉复核时使用。",
    tip: "对比结束后，可以点任意一条回答下方的「转交另一助手」把结论带入目标原会话继续讨论。",
    action: "compare",
    actionLabel: "切到双栏对比",
    next: ["history", "worktree"],
  },
  {
    id: "history",
    icon: History,
    title: "8. 历史对话直连与带入",
    subtitle: "点开即续聊 · A→B 注入已有对话",
    tone: "mint",
    what: "统一读取本机 Codex、Antigravity、Claude Code 与研序记录。默认直接恢复原会话接着聊，也可将 A 对话片段直接注入已有的 B 对话。",
    when: "想在研序里继续原来的 Codex/Claude 会话，或把 A 的结论带进已有 B 会话而不新建多余任务时使用。",
    tip: "原会话恢复失败时绝不静默新建空白对话，而是明确提示并由你决定是否新建分支。",
    action: "history",
    actionLabel: "打开历史对话",
    next: ["worktree"],
  },
  {
    id: "worktree",
    icon: FolderGit2,
    title: "9. 共享与 Worktree",
    subtitle: "多助手分支隔离 · 防覆盖",
    tone: "mint",
    what: "绑定本地 Git 仓库后，单助手可直读你当前的未提交改动，多助手并行则自动按窗格分配独立 Git Worktree 防互相覆盖。",
    when: "需要多位助手同时阅读或修改同一个本地代码仓库时强烈推荐开启。",
    tip: "合入主目录前自动比对文件哈希，绝不静默覆盖你后来手动编辑的内容。",
    action: "files",
    actionLabel: "管理共享目录",
    next: ["rollback"],
  },
  {
    id: "perm",
    icon: Lock,
    title: "10. 权限分级控制",
    subtitle: "只读 / 改前确认 / 自动执行",
    tone: "amber",
    what: "给当前任务设定文件权限级别：只读绝不落盘、改前确认先看差异再批准、自动执行写完自动留快照。",
    when: "看敏感代码选「只读」；日常改代码选「改前确认」；配合独立 Git Worktree 时可放心选「自动执行」。",
    tip: "只要通过工作台写入，无论哪种模式都保留历史快照，支持随时一键回滚。",
    action: "changes",
    actionLabel: "查看变更与回滚",
    next: ["rollback"],
  },
  {
    id: "rollback",
    icon: RotateCcw,
    title: "11. 差异预览与回滚",
    subtitle: "安全落盘 · 随时撤销改动",
    tone: "mint",
    what: "每次批准写入、自动执行或 Worktree 合入都会自动保存修改前后的完整快照与统一 Diff。",
    when: "想复查助手改了哪些行，或某次修改不符合预期需要瞬间恢复原状时点击查看。",
    tip: "点「一键回滚」前会先核对当前文件内容是否被你手动改过，确保安全无误。",
    action: "changes",
    actionLabel: "打开变更与回滚",
    next: [],
  },
  {
    id: "research",
    icon: FlaskConical,
    title: "12. Auto-Research",
    subtitle: "7 阶段实验棘轮 · 数字溯源",
    tone: "amber",
    what: "面向科研与严谨评测的 7 阶段流水线：文献 → 选题 → 方案冻结 → 沙箱实验棘轮 → 证据审计 → 论文写作 → 独立终审。",
    when: "需要自动迭代评测指标、留存每次提示词/模型/文件改动账本，且确保论文数字可点击回溯到原始记录时使用。",
    tip: "选题、方案冻结、终审均设人工门控；右侧「记录」与「结论」支持一键点回原始证据。",
    action: "research",
    actionLabel: "打开自动研究",
    next: ["rollback"],
  },
];

const NODES_EN: FlowNode[] = [
  {
    id: "doctor",
    icon: Activity,
    title: "1. Doctor & Languages",
    subtitle: "CLIs · Quota · 10 Languages",
    tone: "mint",
    what: "Checks whether local Codex, Antigravity, and Claude Code CLIs are installed, signed in, compatible, and within quota.",
    when: "Click 'Local Connected' in the bottom-left on first launch, after switching accounts, or when checking quota reset times.",
    tip: "Exhausted quotas clearly display the recovery time instead of failing silently, with 1-click failover to another assistant.",
    action: "doctor",
    actionLabel: "Open Diagnostics",
    next: ["chat", "compare"],
  },
  {
    id: "chat",
    icon: MessageSquare,
    title: "2. Focused Single Chat",
    subtitle: "Stream · Background · Retry",
    tone: "blue",
    what: "Describe any task naturally with file attachments, instant stop/retry, background execution, and completion alerts.",
    when: "Ideal for drafting, summarizing, single-model debugging, or quick exploration.",
    tip: "Need one message without chat memory? Toggle 'Fresh context' inside the Skills popover without disturbing your thread.",
    action: "close",
    actionLabel: "Back to Composer",
    next: ["effort", "skills"],
  },
  {
    id: "effort",
    icon: SlidersHorizontal,
    title: "3. Reasoning Effort",
    subtitle: "Low / Med / High / Max / Ultra",
    tone: "blue",
    what: "Dynamically exposes each model's real reasoning effort tiers with clear descriptions of depth vs. quota cost.",
    when: "Use Low/Medium for quick edits, High/Extra High for complex refactors, and Ultra/Persistent for deep cross-module tasks.",
    tip: "Adjusting effort never resets your session. In Compare mode, click 'Align effort' to keep both sides fair.",
    action: "configure",
    actionLabel: "Configure Model & Effort",
    next: ["compare"],
  },
  {
    id: "skills",
    icon: Puzzle,
    title: "4. Skills & GitHub URL",
    subtitle: "Paste URL · Inspect Diff First",
    tone: "indigo",
    what: "Attach reusable SKILL.md workflows from curated local packs or paste any GitHub URL to preview diffs, license, and version before installing.",
    when: "Use whenever you want repeatable review, planning, or writing standards across Codex, Antigravity, and Claude Code.",
    tip: "One-shot skills preserve conversation history by default; fresh context is an explicit separate toggle.",
    action: "skills",
    actionLabel: "Open Skills / GitHub Install",
    next: ["harness", "workflow"],
  },
  {
    id: "harness",
    icon: ShieldCheck,
    title: "5. Harness Engineering",
    subtitle: "Plan → Work → Review → Release",
    tone: "indigo",
    what: "Structured 5-phase engineering loop: confirm scope first, execute in focused steps, run an independent read-only review, sync drift, and verify before release.",
    when: "Turn on for non-trivial features or refactors so agents plan and verify instead of rushing into disk edits.",
    tip: "The 'Review' phase strictly enforces read-only protection even if task permissions are set to Auto-apply.",
    action: "harness",
    actionLabel: "Enable Harness Mode",
    next: ["workflow", "rollback"],
  },
  {
    id: "workflow",
    icon: Workflow,
    title: "6. Multi-Step Workflows",
    subtitle: "Chained Steps · Approval Gates",
    tone: "indigo",
    what: "Chain repeatable multi-model steps where each stage specifies its own pane, model, effort tier, and skills.",
    when: "Great for recurring reviews, weekly digests, or automated Plan → Implement → Audit pipelines.",
    tip: "Enable 'Pause for approval' on critical stages so the workflow waits for your sign-off before continuing.",
    action: "workflow",
    actionLabel: "Edit Workflow",
    next: ["rollback"],
  },
  {
    id: "compare",
    icon: Columns2,
    title: "7. Dual / Quad Fair Compare",
    subtitle: "Auto Send-to-All · Align Effort",
    tone: "blue",
    what: "Switching to 2 or 4 panes automatically selects 'Send to All' so every assistant receives identical phrasing, with live effort-mismatch alerts.",
    when: "Use when evaluating architecture choices or cross-checking Codex, Antigravity, and Claude Code side by side.",
    tip: "After comparing, click 'Hand off' under any answer to send it directly into the other pane's live session for deeper critique.",
    action: "compare",
    actionLabel: "Switch to Compare (2)",
    next: ["history", "worktree"],
  },
  {
    id: "history",
    icon: History,
    title: "8. Direct History & Inject",
    subtitle: "Resume Native · A → Existing B",
    tone: "mint",
    what: "Browse local Codex, Antigravity, Claude Code, and Continuous chats. Click to resume in the original session, or inject snippets from A into an existing chat B.",
    when: "Continue an active Codex/Claude thread right here without creating duplicates, or carry findings into another existing chat.",
    tip: "Fail-closed protection: if native resume cannot attach, Continuous pauses and asks instead of silently starting a blank chat.",
    action: "history",
    actionLabel: "Open History",
    next: ["worktree"],
  },
  {
    id: "worktree",
    icon: FolderGit2,
    title: "9. Shared Repo & Worktree",
    subtitle: "Isolated Branches · No Overwrites",
    tone: "mint",
    what: "Single-pane tasks read your live working tree directly; multi-pane collaboration isolates each agent in its own Git Worktree branch.",
    when: "Essential when letting two or more agents inspect or modify the same local repository concurrently.",
    tip: "Merging back checks file hashes first so newer manual edits are never silently overwritten.",
    action: "files",
    actionLabel: "Manage Shared Folder",
    next: ["rollback"],
  },
  {
    id: "perm",
    icon: Lock,
    title: "10. Permission Tiers",
    subtitle: "Read-only · Confirm · Auto-apply",
    tone: "amber",
    what: "Choose per-task write controls: strict Read-only, Confirm every diff before writing, or Auto-apply with automatic rollback snapshots.",
    when: "Use Read-only for sensitive audits, Confirm edits for everyday coding, and Auto-apply alongside isolated Worktrees.",
    tip: "Every workbench write records before/after snapshots regardless of permission tier.",
    action: "changes",
    actionLabel: "View Changes & Rollback",
    next: ["rollback"],
  },
  {
    id: "rollback",
    icon: RotateCcw,
    title: "11. Diff Preview & Rollback",
    subtitle: "Safe Writes · 1-Click Undo",
    tone: "mint",
    what: "Every approved edit, auto-applied write, or Worktree merge stores full unified diffs and conflict-checked rollback snapshots.",
    when: "Inspect exact line changes or revert any agent modification safely in one click.",
    tip: "Rollback verifies the file wasn't edited manually afterward before restoring the previous snapshot.",
    action: "changes",
    actionLabel: "Open Changes & Rollback",
    next: [],
  },
  {
    id: "research",
    icon: FlaskConical,
    title: "12. Auto-Research",
    subtitle: "7-Stage Ratchet · Traceable Numbers",
    tone: "amber",
    what: "End-to-end 7-stage research pipeline: Literature → Ideas → Frozen Plan → Sandboxed Experiment Ratchet → Evidence Audit → Writing → Final Review.",
    when: "Run reproducible multi-seed experiments with a full prompt/model/diff ledger and clickable citation traceability.",
    tip: "Human gates guard idea selection, plan freeze, and final sign-off; every reported metric links back to its raw run.",
    action: "research",
    actionLabel: "Open Auto-Research",
    next: ["rollback"],
  },
];

const LANES_ZH = [
  { title: "入门与日常对话", ids: ["doctor", "chat", "effort"] },
  { title: "技能 · Harness · 多步工作流", ids: ["skills", "harness", "workflow"] },
  { title: "双栏对比 · 历史直连 · 目录隔离", ids: ["compare", "history", "worktree"] },
  { title: "安全兜底 · 一键回滚 · 自动研究", ids: ["perm", "rollback", "research"] },
];

const LANES_EN = [
  { title: "Setup & Focused Chat", ids: ["doctor", "chat", "effort"] },
  { title: "Skills · Harness · Workflows", ids: ["skills", "harness", "workflow"] },
  { title: "Fair Compare · History · Worktree", ids: ["compare", "history", "worktree"] },
  { title: "Safety · Rollback · Auto-Research", ids: ["perm", "rollback", "research"] },
];

export function FlowMap({
  go,
  close,
}: {
  go: (action: string) => void;
  close: () => void;
}) {
  const { t, lang } = useI18n();
  const isZh = lang === "zh-CN" || lang === "zh-TW";
  const nodes = isZh ? NODES_ZH : NODES_EN;
  const lanes = isZh ? LANES_ZH : LANES_EN;
  const [activeId, setActiveId] = useState<string>("chat");
  const current = nodes.find((n) => n.id === activeId) || nodes[0];

  const handleAction = (action?: string) => {
    if (!action || action === "close") {
      close();
      return;
    }
    go(action);
  };

  return (
    <div className="flowMapRoot">
      <div className="flowMapIntro">
        <div className="flowMapBrand">
          <Sparkles />
          <div>
            <b>
              {t("brand")} · {t("motto")}
            </b>
            <small>
              {isZh
                ? "将鼠标移动到任意节点即可在右侧查看详细说明与防踩坑提示，点击右下角按钮可直接跳转。"
                : "Hover any node to inspect plain-language guidance and safety tips, or click below to jump straight in."}
            </small>
          </div>
        </div>
        <div className="flowMapLegend">
          <span className="lg blue">{isZh ? "对话与对比" : "Chat & Compare"}</span>
          <span className="lg indigo">{isZh ? "技能与 Harness" : "Skills & Harness"}</span>
          <span className="lg mint">{isZh ? "检测与隔离" : "History & Isolation"}</span>
          <span className="lg amber">{isZh ? "权限与科研" : "Safety & Research"}</span>
        </div>
      </div>

      <div className="flowMapCanvas">
        <div className="flowMapLanes">
          {lanes.map((lane) => (
            <div className="flowLane" key={lane.title}>
              <div className="flowLaneTitle">
                <GitBranch />
                <span>{lane.title}</span>
              </div>
              <div className="flowLaneNodes">
                {lane.ids.map((id, idx) => {
                  const node = nodes.find((n) => n.id === id)!;
                  const Icon = node.icon;
                  const isActive = node.id === current.id;
                  return (
                    <React.Fragment key={node.id}>
                      <button
                        type="button"
                        className={"flowNode " + node.tone + (isActive ? " active" : "")}
                        onMouseEnter={() => setActiveId(node.id)}
                        onFocus={() => setActiveId(node.id)}
                        onClick={() => setActiveId(node.id)}
                      >
                        <span className="flowNodeIcon">
                          <Icon />
                        </span>
                        <span className="flowNodeText">
                          <b>{node.title}</b>
                          <small>{node.subtitle}</small>
                        </span>
                      </button>
                      {idx < lane.ids.length - 1 && (
                        <ArrowRight className="flowArrow" aria-hidden="true" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <aside className={"flowDetailCard " + current.tone} aria-live="polite">
          <div className="flowDetailHead">
            <span className={"flowDetailIcon " + current.tone}>
              <current.icon />
            </span>
            <div>
              <h4>{current.title}</h4>
              <small>{current.subtitle}</small>
            </div>
          </div>
          <div className="flowDetailBlock">
            <b>{isZh ? "这是做什么的？" : "What does it do?"}</b>
            <p>{current.what}</p>
          </div>
          <div className="flowDetailBlock">
            <b>{isZh ? "什么时候用最合适？" : "When to use it"}</b>
            <p>{current.when}</p>
          </div>
          <div className="flowDetailTip">
            <ShieldCheck />
            <span>{current.tip}</span>
          </div>
          {current.next.length > 0 && (
            <div className="flowNextLinks">
              <small>
                {isZh
                  ? "推荐下一步（点击切换查看）："
                  : "Recommended next steps:"}
              </small>
              <div>
                {current.next.map((nid) => {
                  const target = nodes.find((n) => n.id === nid);
                  if (!target) return null;
                  return (
                    <button
                      type="button"
                      key={nid}
                      onClick={() => setActiveId(nid)}
                    >
                      {target.title}
                      <ArrowRight />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flowDetailFoot">
            <button
              type="button"
              className="solid"
              onClick={() => handleAction(current.action)}
            >
              {current.actionLabel || (isZh ? "前往使用" : "Open")}
              <ArrowRight />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
