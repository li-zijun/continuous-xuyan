import React, { useState, useEffect, useRef } from "react";
import {
  Orbit,
  Plus,
  Boxes,
  Workflow,
  FolderOpen,
  Folder,
  FileText,
  FilePlus2,
  Download,
  Sun,
  Moon,
  ArrowUp,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  PanelLeft,
  Columns2,
  Grid2X2,
  FlaskConical,
  Paperclip,
  Check,
  Play,
  Pause,
  Square,
  Send,
  PenLine,
  MessageSquare,
  RefreshCw,
  BookOpen,
  ShieldCheck,
  Settings2,
  CornerDownRight,
  RotateCcw,
  ArrowUpRight,
  Copy,
  ListChecks,
  ScrollText,
  ClipboardList,
  FileCode2,
  Image as ImageIcon,
  CalendarDays,
  Table2,
  CodeXml,
  NotebookPen,
  MessagesSquare,
  SquarePen,
  Link2,
} from "lucide-react";
import { who, slotName, lookupSkill, SkillPicker } from "./Skills";
import { FlowEditor, presets } from "./Flow";
import { Plane,Examples,Sample,sampleTitle,Walkthrough } from "./Learn"
import { Guide } from "./Guide"
import { History as TaskHistory } from "./History"
import { FlowMap } from "./FlowMap"
import { DoctorModal, type DoctorReport } from "./Doctor"
import { ChangesModal } from "./Changes"
import { AppleSelect } from "./AppleSelect"
import { LANGUAGES, useI18n, type LangCode } from "./i18n"
import { isBinaryImagePath, isImagePath, mediaUrl } from "./Reply"
import {
  ResearchPipelineBar,
  ResearchBanners,
  RESEARCH_STAGES,
  RESEARCH_OUTPUT,
  fmtDuration,
} from "./ResearchOverlay";
import { History,PanelLeftClose,PanelRightClose,PanelRightOpen,GitBranch,GitMerge,Clock3,CircleHelp,GraduationCap,Compass,Puzzle,FilePlus,PanelRight,MoreHorizontal,Waypoints,SquareTerminal,FolderInput,MousePointer2,Split,FileUp,Info,Layers3,Command,CornerDownLeft,ChevronUp,Menu,Share2,SlidersHorizontal,X,Globe,Lock,Activity,ExternalLink,Clock,FolderGit2,Trash2 } from "lucide-react"
import {
  effortDesc,
  effortQuotaHint,
  effortShort,
  formatQuotaSummary,
  resolveModelMeta,
  useProviderModels,
} from "./effort"
import "./home.css"
const brandURL=new URL("./yanxu.png",import.meta.url).href

const harnessIds = ["plan", "work", "review", "sync", "release"] as const;
const harnessKeyMap: Record<(typeof harnessIds)[number], { label: string; short: string; desc: string }> = {
  plan: { label: "harnessPlan", short: "harnessPlanShort", desc: "harnessPlanDesc" },
  work: { label: "harnessWork", short: "harnessWorkShort", desc: "harnessWorkDesc" },
  review: { label: "harnessReview", short: "harnessReviewShort", desc: "harnessReviewDesc" },
  sync: { label: "harnessSync", short: "harnessSyncShort", desc: "harnessSyncDesc" },
  release: { label: "harnessRelease", short: "harnessReleaseShort", desc: "harnessReleaseDesc" },
};

export function Starter({
  i,
  p,
  fill,
  single,
  run,
  hideQuick = false,
  onDismissQuick,
}: any) {
  const { lang } = useI18n();
  const isZh = lang === "zh-CN" || lang === "zh-TW";
  const isResearch = p.kind === "research";
  const pane = p.panes[i],
    color =
      pane.provider === "codex"
        ? "mint"
        : pane.provider === "claude"
          ? "amber"
          : "blue";
  const donorSlot = !single
    ? [0, 1, 2, 3].find(
        (idx) =>
          idx !== i &&
          (p.logs?.[idx] || []).some(
            (m: any) => m.kind === "user" || m.kind === "assistant",
          ),
      )
    : undefined;
  const examples = isResearch
    ? i % 2
      ? isZh
        ? [
            [
              Table2,
              "核查实验指标",
              "请核查当前实验设计与评分脚本是否存在数据泄漏、评估偏差或遗漏基线。",
            ],
            [
              PenLine,
              "审校论文表述",
              "请按顶会审稿标准检查核心主张是否有充分实验证据支撑，标出过度夸大的表述。",
            ],
          ]
        : [
            [
              Table2,
              "Audit eval metrics",
              "Check the current evaluation design for data leakage, bias, or missing baselines.",
            ],
            [
              PenLine,
              "Critique claims",
              "Check whether each headline claim is backed by experimental evidence and flag overstatements.",
            ],
          ]
      : isZh
        ? [
            [
              BookOpen,
              "梳理核心文献",
              "基于当前研究任务书，梳理最关键的相关工作脉络、主要局限与可切入的研究空白。",
            ],
            [
              FlaskConical,
              "设计消融对照",
              "请为当前研究假设设计最小可复现的基线与消融实验对照方案，并说明评估指标。",
            ],
          ]
        : [
            [
              BookOpen,
              "Map related work",
              "Summarize key prior work, limitations, and concrete research gaps for this brief.",
            ],
            [
              FlaskConical,
              "Design ablations",
              "Propose a minimal reproducible baseline and ablation plan with clear evaluation metrics.",
            ],
          ]
    : i % 2
      ? isZh
        ? [
            [
              Table2,
              "分析一份数据",
              "根据导入的数据整理主要趋势、异常值和注意事项，并列出依据。",
            ],
            [
              CodeXml,
              "检查一段代码",
              "请检查以下代码，指出可能的错误并给出最小修改建议。\n\n",
            ],
          ]
        : [
            [
              Table2,
              "Analyze a dataset",
              "Summarize key trends, outliers, and caveats from the attached data with supporting evidence.",
            ],
            [
              CodeXml,
              "Review a code snippet",
              "Review the following code, flag potential bugs, and propose minimal targeted fixes.\n\n",
            ],
          ]
      : isZh
        ? [
            [
              ClipboardList,
              "整理会议纪要",
              "请把以下会议记录整理成决定、待办、负责人和截止时间。缺失信息请标注待确认。\n\n",
            ],
            [
              NotebookPen,
              "起草一封邮件",
              "帮我写一封简洁得体的邮件。\n收件人：\n目的：\n要点：",
            ],
          ]
        : [
            [
              ClipboardList,
              "Summarize meeting notes",
              "Organize these notes into decisions, action items, owners, and deadlines. Mark missing details as TBD.\n\n",
            ],
            [
              NotebookPen,
              "Draft a crisp email",
              "Help me draft a concise, polished email.\nRecipient:\nGoal:\nKey points:",
            ],
          ];
  return (
    <div className={"starter " + color}>
      <div className="deskArt" aria-hidden="true">
        <div />
        <div />
        {isResearch ? <FlaskConical /> : i % 2 ? <MessagesSquare /> : <SquarePen />}
      </div>
      <b>
        {pane.role
          ? isZh
            ? "已设定角色"
            : "Role configured"
          : isResearch
            ? i % 2
              ? isZh
                ? "从另一视角复核"
                : "Second-angle review"
              : isZh
                ? `开始与 ${who(pane.provider)} 协作`
                : `Collaborate with ${who(pane.provider)}`
            : i % 2
              ? isZh
                ? "从另一个角度看看"
                : "Compare from a second angle"
              : isZh
                ? "今天想完成什么？"
                : "What shall we work on?"}
      </b>
      <p>
        {pane.role ||
          (isResearch
            ? isZh
              ? "在下方直接对话探索思路，或点击右上角「运行流程」推进自动研究。"
              : "Chat directly below or run the automated research pipeline from the top bar."
            : i % 2
              ? isZh
                ? "独立处理新任务，或同步左侧对话上下文一起分析。"
                : "Work independently or sync context from the left pane to cross-check."
              : isZh
                ? "直接输入任务，或先挑选合适的技能。"
                : "Describe your task below or attach a Skill before sending.")}
      </p>
      {donorSlot !== undefined && run && (
        p.shared_context !== false ? (
          <div className="liveSyncChip" role="status">
            <span className="dot green" />
            <span>
              {isZh
                ? `已与窗格 ${"ABCD"[donorSlot]} 实时共享上下文 · 在底部选此助手直接发消息即可衔接`
                : `Live shared context with Pane ${"ABCD"[donorSlot]} — pick this assistant below to continue`}
            </span>
          </div>
        ) : (
          <button
            type="button"
            className="syncCtxBtn"
            disabled={!!p.active?.length}
            onClick={() =>
              run(
                "sync_pane_context",
                { from_slot: donorSlot, to_slot: i },
                isZh
                  ? `已同步窗格 ${"ABCD"[donorSlot]} 上下文，发送下一条即生效`
                  : `Synced Pane ${"ABCD"[donorSlot]} context — applies on your next message`,
              )
            }
          >
            <Share2 />
            {isZh
              ? `同步窗格 ${"ABCD"[donorSlot]} 的对话上下文到此窗格`
              : `Sync Pane ${"ABCD"[donorSlot]} context into this pane`}
          </button>
        )
      )}
      {!hideQuick && (
        <div className="quickWrap">
          <div className="quick">
            {examples.map(([Icon, title, body]: any) => (
              <button key={title} onClick={() => fill(i, body)}>
                <Icon />
                {title}
                <ArrowUpRight />
              </button>
            ))}
          </div>
          {onDismissQuick && (
            <button
              type="button"
              className="quickDismissBtn"
              title="不再显示快捷提示"
              aria-label="隐藏快捷提示"
              onClick={onDismissQuick}
            >
              <X />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ModelField({ api, config, patch }) {
  const { lang } = useI18n();
  const { data, loading, error, refresh } = useProviderModels(
    api,
    config.provider,
  );
  const items = data?.items || [];
  const meta = resolveModelMeta(data, config.provider, config.model);
  const quota =
    config.provider === "codex" ? formatQuotaSummary(data?.quota) : null;
  const note = loading
    ? "正在读取客户端模型与可用推理等级…"
    : error || (!items.length ? "未读取到模型，可手动输入 ID" : "");
  const selectModel = (rawVal: string) => {
    const nextModel = rawVal === "manual" ? config.model : rawVal;
    const nextMeta = resolveModelMeta(data, config.provider, nextModel);
    const keepEffort =
      !config.effort || nextMeta.efforts.some((x) => x.id === config.effort);
    patch({ model: nextModel, effort: keepEffort ? config.effort || "" : "" });
  };
  const currentEffortId = config.effort || "";
  const activeDesc = effortDesc(
    currentEffortId,
    meta.efforts.find((x) => x.id === currentEffortId)?.description,
    lang,
  );
  const activeQuotaHint = effortQuotaHint(currentEffortId, lang);
  const modelOptions = [
    {
      value: "",
      label: "跟随客户端默认模型",
      desc: data?.defaultModel ? `当前默认：${data.defaultModel}` : undefined,
    },
    ...items.map((x) => ({
      value: x.id,
      label: x.name,
      badge: x.defaultEffort ? `默认 ${effortShort(x.defaultEffort, lang)}` : undefined,
    })),
    ...(config.model && !items.some((x) => x.id === config.model)
      ? [{ value: "manual", label: `自定义 ID · ${config.model}` }]
      : []),
  ];
  return (
    <>
      {quota && (
        <div className={"quotaStrip " + (quota.blocked ? "blocked" : "ok")}>
          <div className="quotaStripBody">
            <b>{quota.headline}</b>
            {quota.detail && <small>{quota.detail}</small>}
          </div>
          <button
            type="button"
            className="icon"
            title="刷新 Codex 额度状态"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw className={loading ? "spin" : ""} />
          </button>
        </div>
      )}
      <div className="fieldRow">
        <span className="fieldLabel">模型</span>
        <div className="inline">
          <AppleSelect
            ariaLabel="选择模型"
            className="block"
            menuMinWidth={300}
            value={
              items.some((x) => x.id === config.model)
                ? config.model
                : config.model
                  ? "manual"
                  : ""
            }
            options={modelOptions}
            onChange={selectModel}
          />
          <button
            type="button"
            className="icon"
            title="刷新模型与推理等级"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw className={loading ? "spin" : ""} />
          </button>
        </div>
      </div>
      {note && <small>{note}</small>}
      <div className="effortField">
        <div className="effortHead">
          <span>推理等级（Effort）</span>
          {activeQuotaHint && (
            <span className="effortBurnTag">{activeQuotaHint}</span>
          )}
        </div>
        {meta.known && !meta.efforts.length ? (
          <div className="effortAutoNote">
            当前模型自动调度思考深度，无需手动设置推理等级。
          </div>
        ) : (
          <>
            <div className="effortGrid" role="radiogroup" aria-label="推理等级">
              <button
                type="button"
                role="radio"
                aria-checked={!config.effort}
                className={!config.effort ? "selected" : ""}
                onClick={() => patch({ effort: "" })}
              >
                默认
                {meta.defaultEffort
                  ? `（${effortShort(meta.defaultEffort, lang)}）`
                  : ""}
              </button>
              {meta.efforts.map((opt) => (
                <button
                  type="button"
                  role="radio"
                  key={opt.id}
                  aria-checked={config.effort === opt.id}
                  className={config.effort === opt.id ? "selected" : ""}
                  title={
                    effortDesc(opt.id, opt.description, lang) +
                    " · " +
                    effortQuotaHint(opt.id, lang)
                  }
                  onClick={() => patch({ effort: opt.id })}
                >
                  {effortShort(opt.id, lang)}
                </button>
              ))}
            </div>
            <div className="effortExplain">
              <span>{activeDesc}</span>
            </div>
          </>
        )}
      </div>
      <label>
        <details className="extras" open={undefined}><summary>手动输入模型 ID</summary>
        <input
          maxLength={120}
          value={config.model}
          placeholder="留空跟随客户端"
          onChange={(e) => patch({ model: e.target.value })}
        /></details>
      </label>
    </>
  );
}
export function ExtraModal({
  p,
  api,
  lib,
  modal: m,
  M,
  run,
  notify,
  read,
  changeProject,
  loading,
  create,
}) {
  const close = () => M(null),
    patch = (v) => M({ ...m, ...v }),
    active = !!p.active.length;
  const save = async (action, payload) => {
    if (await run(action, payload)) close();
  };
  const { t } = useI18n();
  const projects = p.projects.filter((pr) => pr.kind === "general");
  if(m.type==="guide")return <Guide initial={m.initial} go={m.go}/>
  if(m.type==="flowMap")return <FlowMap go={m.go} close={close}/>
  if(m.type==="doctor")return <DoctorModal report={m.report} loading={m.loading} refresh={m.refresh} notify={notify} close={close}/>
  if(m.type==="changes")return <ChangesModal {...{p,api,run,notify,close}}/>
  if(m.type==="historyDesk")return <TaskHistory {...{api,run,close,notify,p,initial:m.initial}}/>
  if(m.type==="sample")return <Sample index={m.index} insert={m.insert}/>
  if (m.type === "skills")
    return (
      <SkillPicker
        {...{ api, lib, notify }}
        provider={p.panes[m.slot].provider}
        value={m.selected ?? p.panes[m.slot].skills}
        initialFresh={!!m.fresh}
        temporary={
          m.once
            ? (skills, fresh) => {
                m.once(skills, fresh);
                close();
              }
            : undefined
        }
        save={async (skills) => {
          if (await run("pane", { slot: m.slot, skills })) {
            m.once?.(undefined, false);
            close();
          }
        }}
        back={close}
      />
    );
  if (m.type === "flowEdit")
    return <FlowEditor {...{ p, api, lib, notify, run, close }} />;
  if (m.type === "newTask")
    return (
      <>
        <label>
          任务名称
          <input
            autoFocus
            onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing)e.currentTarget.closest(".contents")?.querySelector<HTMLButtonElement>(".actions .solid")?.click()}}
            placeholder="例如，整理产品访谈（留空自动命名）"
            maxLength={64}
            value={m.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <details className="extras"><summary>添加背景或复用工作流</summary>
        <label>
          任务说明 · 可选
          <textarea
            placeholder="目标、背景、偏好和交付格式。之后可以随时修改。"
            maxLength={24000}
            value={m.brief}
            onChange={(e) => patch({ brief: e.target.value })}
          />
        </label>
        <label>
          起始配置
          <select
            value={m.template}
            onChange={(e) => patch({ template: e.target.value })}
          >
            <option value="">空白任务 · 自由对话</option>
            <optgroup label="内置工作流">
              {Object.keys(presets).map((k) => (
                <option value={k} key={k}>
                  {k}
                </option>
              ))}
            </optgroup>
            <optgroup label="复用已有配置">
              {projects.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <small>
          {m.template
            ? presets[m.template]
              ? "创建后可在「工作流」中调整步骤，不会自动运行。"
              : "只复制窗格设置、Skill 和工作流，不复制文件和聊天。"
            : "可以直接对话，随时添加步骤。"}
        </small></details>
        <div className="actions">
          <button className="light" onClick={close}>
            取消
          </button>
          <button
            className="solid"
            disabled={loading}
            onClick={() =>
              save("create", {
                kind: "general",
                name: m.name.trim()||"新任务 "+(projects.length+1),
                brief: m.brief,
                ...(presets[m.template]
                  ? { steps: presets[m.template] }
                  : { template: m.template }),
              })
            }
          >
            创建任务
          </button>
        </div>
      </>
    );
  if (m.type === "rename")
    return (
      <>
        <label>
          任务名称
          <input
            autoFocus
            maxLength={64}
            value={m.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <div className="actions">
          <button
            className="solid"
            disabled={!m.name.trim()}
            onClick={() => save("rename", { name: m.name })}
          >
            保存名称
          </button>
        </div>
      </>
    );
  if (m.type === "researchList")
    return (
      <>
        <p className="muted">
          文献、选题、方案、实验、审计、写作和终审。已有研究项目可以从上次进度继续。
        </p>
        {p.projects
          .filter((x) => x.kind === "research")
          .map((x) => (
            <button
              className="pr"
              key={x.id}
              onClick={() => changeProject(x.id)}
            >
              <FlaskConical />
              <b>{x.name}</b>
              <div className="grow" />
              <small>{x.demo ? "离线示例" : "真实研究"}</small>
              <ChevronRight />
            </button>
          ))}
        <div className="actions">
          <button className="light" onClick={() => create(true)}>
            新建离线示例
          </button>
          <button className="solid" onClick={() => create(false)}>
            <Plus />
            新建研究项目
          </button>
        </div>
      </>
    );
  if (m.type === "configurePane") {
    const orig = p.panes[m.slot] || {};
    const providerChanged = m.provider !== orig.provider;
    const hasHistory =
      Boolean(p.sessions[m.slot]) ||
      (p.logs[m.slot] || []).some(
        (x: any) => x.kind === "user" || x.kind === "assistant",
      );
    const carryContext = m.carryContext !== false;
    return (
      <>
        <div className="fieldRow">
          <span className="fieldLabel">使用哪位助手</span>
          <AppleSelect
            ariaLabel="选择助手"
            className="block"
            menuMinWidth={260}
            value={m.provider}
            onChange={(val) => patch({ provider: val, model: "", effort: "" })}
            options={[
              {
                value: "codex",
                label: "Codex",
                desc: "OpenAI 官方本地 CLI",
                badge: p.backends?.codex ? "已检测" : "未安装",
              },
              {
                value: "antigravity",
                label: "Antigravity",
                desc: "Google 官方本地 ACP 客户端",
                badge: p.backends?.antigravity ? "已检测" : "未安装",
              },
              {
                value: "claude",
                label: "Claude Code",
                desc: "Anthropic 官方本地 CLI（支持 --resume 原生续聊）",
                badge: p.backends?.claude ? "已检测" : "未安装",
              },
            ]}
          />
        </div>
        <ModelField api={api} config={m} patch={patch} />
        <label>
          角色和偏好 · 可选
          <textarea
            placeholder="例如，你负责项目排期。给出行动项、负责人和交付时间，信息不足时先提问。"
            maxLength={4000}
            value={m.role}
            onChange={(e) => patch({ role: e.target.value })}
          />
        </label>
        {providerChanged && hasHistory ? (
          <label className="freshContextCheck">
            <input
              type="checkbox"
              checked={carryContext}
              onChange={(e) => patch({ carryContext: e.target.checked })}
            />
            <span>携带当前对话上下文给新助手（无缝续聊，推荐）</span>
          </label>
        ) : null}
        <small className={providerChanged && hasHistory && !carryContext ? "warnNote" : ""}>
          {providerChanged && hasHistory
            ? carryContext
              ? t("willResetWarn")
              : "取消携带上下文将清空记忆并以空白新对话开始（旧消息仍可见）。"
            : t("effortKeepNote")}
        </small>
        <div className="actions">
          <button className="light" onClick={close}>
            {t("cancel")}
          </button>
          <button
            disabled={loading}
            className="solid"
            onClick={() =>
              save("pane", {
                slot: m.slot,
                provider: m.provider,
                model: m.model,
                effort: m.effort || "",
                role: m.role,
                carry_context: carryContext,
              })
            }
          >
            {providerChanged && hasHistory
              ? carryContext
                ? t("saveAndSwitch")
                : t("saveAndNewChat")
              : t("saveSettings")}
          </button>
        </div>
      </>
    );
  }
  if (m.type === "handoff") {
    const keepContext = m.keepContext !== false;
    return (
      <>
        <div className="fieldRow">
          <span className="fieldLabel">发给哪一栏</span>
          <AppleSelect
            ariaLabel="目标窗格"
            className="block"
            value={String(m.target)}
            onChange={(v) => patch({ target: Number(v) })}
            options={p.panes
              .map((_, i) => i)
              .filter((i) => i !== m.slot)
              .map((i) => ({
                value: String(i),
                label: slotName(p, i),
                desc: p.panes[i].model || t("defaultModel"),
              }))}
          />
        </div>
        <div className="fieldRow">
          <span className="fieldLabel">处理方式</span>
          <div className="wtModeSeg blockSeg" role="group" aria-label="转发模式">
            <button
              type="button"
              aria-pressed={keepContext}
              onClick={() => patch({ keepContext: true })}
            >
              延续目标原会话（写入记忆 · 推荐）
            </button>
            <button
              type="button"
              aria-pressed={!keepContext}
              onClick={() => patch({ keepContext: false })}
            >
              独立只读审查（不污染目标记忆）
            </button>
          </div>
        </div>
        <label>
          接下来做什么？
          <textarea
            autoFocus
            placeholder="例如，基于这段方案直接修改代码，或压缩成 3 条行动项。"
            value={m.text}
            onChange={(e) => patch({ text: e.target.value })}
          />
        </label>
        <small>
          {keepContext
            ? "消息和回答会直接进入目标窗格的真实会话上下文，后续追问完全连贯。"
            : "独立只读模式不会写入目标窗格记忆，也不会修改任何磁盘文件。"}
        </small>
        <div className="actions">
          <button
            className="solid"
            disabled={!m.text.trim() || active}
            onClick={async () => {
              if (
                await run("review", {
                  slot: m.slot,
                  target: m.target,
                  message: m.message,
                  text: m.text,
                  keep_context: keepContext,
                  readonly: !keepContext,
                })
              ) {
                m.reveal(m.target);
                close();
              }
            }}
          >
            {keepContext ? "发送并延续对话" : "独立只读审查"}
            <ArrowRight />
          </button>
        </div>
      </>
    );
  }
  if (m.type === "sharedPath")
    return (
      <>
        <label>
          本地共享工作目录
          <input
            autoFocus
            spellCheck={false}
            placeholder="例如 /Users/你的用户名/Documents/项目文件夹（访达中按 ⌘⌥C 复制路径）"
            maxLength={1024}
            value={m.path}
            onChange={(e) => patch({ path: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && !active) {
                save("set_shared_path", { path: m.path });
              }
            }}
          />
        </label>
        <small>
          绑定后，当前任务中的 Codex 与 Antigravity
          可直接读取该目录下的代码和资料，实现跨平台同目录协作。任何修改原目录文件的操作都会先展示差异，经你点击「批准」后才落盘。系统目录与凭据目录已自动拦截。
        </small>
        <div className="actions">
          {p.shared_path && (
            <button
              className="light"
              disabled={loading || active}
              onClick={() => save("set_shared_path", { path: "" })}
            >
              解除绑定
            </button>
          )}
          <div className="grow" />
          <button className="light" onClick={close}>
            取消
          </button>
          <button
            className="solid"
            disabled={loading || active || !m.path.trim()}
            onClick={() => save("set_shared_path", { path: m.path })}
          >
            保存共享目录
          </button>
        </div>
      </>
    );
  if (m.type === "documents") {
    const tab = m.tab || (p.shared_path ? "shared" : "local");
    const openShared = async (rel: string) => {
      try {
        const r = await api("shared_read", { path: rel });
        M({
          type: "file",
          title: "共享目录文件（只读预览）",
          path: rel,
          titlePath: p.shared_path + "/" + rel,
          text: r.text || "",
          old: r.text || "",
          edit: false,
          readonly: true,
          isImage: Boolean(r.is_image || isImagePath(rel)),
          binary: Boolean(r.binary || isBinaryImagePath(rel)),
          scope: "shared",
        });
      } catch (e: any) {
        notify(e.message);
      }
    };
    return (
      <>
        <div className="docTabs" role="group" aria-label="文件来源">
          <button
            aria-pressed={tab === "local"}
            onClick={() => patch({ tab: "local" })}
          >
            任务文件 · {p.files.length}
          </button>
          <button
            aria-pressed={tab === "shared"}
            onClick={() => patch({ tab: "shared" })}
          >
            共享工作目录{p.shared_path ? ` · ${p.shared_files?.length || 0}` : ""}
          </button>
        </div>
        {tab === "shared" ? (
          <>
            {p.shared_path ? (
              <>
                <div className="sharedPathBox">
                  <FolderOpen />
                  <span title={p.shared_path}>{p.shared_path}</span>
                  <button
                    className="light"
                    disabled={active}
                    onClick={() =>
                      M({
                        type: "sharedPath",
                        title: "管理共享工作目录",
                        path: p.shared_path,
                      })
                    }
                  >
                    更换 / 解绑
                  </button>
                </div>
                {p.shared_exists ? (
                  <div className="docList">
                    {(p.shared_files || []).map((f) => (
                      <button key={f} onClick={() => openShared(f)}>
                        {isImagePath(f) ? <ImageIcon /> : <FileCode2 />}
                        <span>{f}</span>
                        <div className="grow" />
                        <ChevronRight />
                      </button>
                    ))}
                    {!(p.shared_files || []).length && (
                      <p className="muted">该目录下暂时没有可预览的普通文件。</p>
                    )}
                  </div>
                ) : (
                  <p className="muted">
                    原目录当前不可访问（可能已被移动或重命名），请点击「更换 / 解绑」。
                  </p>
                )}
                <small>
                  Codex 与 Antigravity
                  在此任务中可直接读取上述目录文件；任何写入修改都会先弹出差异确认。
                </small>
              </>
            ) : (
              <>
                <p className="muted">
                  还没有绑定共享目录。你可以绑定任意本机项目文件夹，让 Codex 与
                  Antigravity 直接读取同一份代码或资料，无需手动上传。
                </p>
                <div className="actions">
                  <button
                    className="solid"
                    disabled={active}
                    onClick={() =>
                      M({
                        type: "sharedPath",
                        title: "绑定共享工作目录",
                        path: "",
                      })
                    }
                  >
                    <Link2 />
                    绑定共享目录
                  </button>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div className="inline">
              <span className="muted">任务文件 · {p.files.length}</span>
              <div className="grow" />
              <button className="light" onClick={() => run("export")}>
                <Download />
                导出项目
              </button>
              <button
                className="solid"
                disabled={active}
                onClick={() =>
                  M({
                    type: "file",
                    path:
                      "notes/笔记-" +
                      new Date().toISOString().slice(0, 10) +
                      "-" +
                      String(Date.now()).slice(-5) +
                      ".md",
                    old: "",
                    text: "",
                    new: true,
                    edit: true,
                  })
                }
              >
                <FilePlus2 />
                新建文件
              </button>
            </div>
            <div className="docList">
              {p.files.map((f) => (
                <button key={f} onClick={() => read(f)}>
                  {isImagePath(f) ? <ImageIcon /> : <FileText />}
                  <span>{f === "brief.md" ? "任务说明 · brief.md" : f}</span>
                  <div className="grow" />
                  <ChevronRight />
                </button>
              ))}
            </div>
            <small className="detailpath">{p.root}</small>
            <small>
              发送时附带项目文本和当前已完成步骤的结果。历史输出保留在本机，不会自动带入。
            </small>
          </>
        )}
      </>
    );
  }
  if (m.type === "flowRun")
    return (
      <>
        {p.stages.map((x, i) => (
          <div className="runStep" key={x.id}>
            <span className={"stepIndex " + x.status}>
              {x.status === "done" ? <Check /> : i + 1}
            </span>
            <div className="grow">
              <b>{x.title}</b>
              <small>
                {slotName(p, x.slot)} ·{" "}
                {x.model || p.panes[x.slot].model || "默认模型"} ·{" "}
                {
                  {
                    done: "已完成",
                    running: "运行中",
                    gate: "待确认",
                    pending: "待运行",
                    blocked: "已暂停",
                  }[x.status]
                }
              </small>
            </div>
            {x.output && (
              <button className="link" onClick={() => read(x.output)}>
                查看结果
              </button>
            )}
            {i <= p.idx && (
              <button
                className="icon"
                title="从这里重跑"
                disabled={active}
                onClick={() =>
                  M({
                    type: "confirm",
                    title: "从这一步重跑？",
                    body: "会保留历史文件，并重置本步和后续步骤的状态。",
                    yes: () => run("rerun", { idx: i, one: false }),
                  })
                }
              >
                <RotateCcw />
              </button>
            )}
          </div>
        ))}
        <div className="actions">
          <button
            className="light"
            disabled={active}
            onClick={() => M({ type: "flowEdit", title: "编辑工作流" })}
          >
            <PenLine />
            编辑工作流
          </button>
          <div className="grow" />
          {active ? (
            <button className="stop" onClick={() => save("pause", {})}>
              暂停
            </button>
          ) : p.stages[p.idx]?.status === "gate" ? (
            <button className="solid" onClick={close}>
              返回确认
            </button>
          ) : p.idx < p.stages.length ? (
            <>
              <button
                className="light"
                onClick={() => save("start", { one: true })}
              >
                只跑一步
              </button>
              <button className="solid" onClick={() => save("start", {})}>
                <Play />
                {p.idx ? "继续运行" : "运行工作流"}
              </button>
            </>
          ) : (
            <button
              className="solid"
              onClick={() => save("rerun", { idx: 0, one: false })}
            >
              重新运行
            </button>
          )}
        </div>
      </>
    );
  return null;
}

export function Workspace({
  p,
  api,
  lib,
  run,
  M,
  changeProject,
  online,
  notify,
  read,
  theme,
  H,
  loading,
  openFile,
  onPreviewImage,
  Pane,
  modal,
  Brand,
  elapsed = 0,
  isRunning = false,
  configureSettings,
  ResearchInspector,
}) {
  const { lang, setLang, t } = useI18n();
  const isResearch = p.kind === "research";
  const imageAttachments = (p.files || []).filter(
    (f: string) => f.startsWith("inputs/") && isImagePath(f),
  );
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (active) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.kind === "file" && it.type.startsWith("image/"));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/webp" ? "webp" : file.type === "image/gif" ? "gif" : "png";
    const named =
      file.name && file.name !== "image.png"
        ? file
        : new File([file], `paste-${Date.now().toString().slice(-6)}.${ext}`, {
            type: file.type || "image/png",
          });
    openFile(named);
  };
  const draftKey = "yx.draft." + p.id;
  const [size, S] = useState(() => {
      const saved = Number(localStorage["yx.size." + p.id]);
      if ([1, 2, 4].includes(saved)) return saved;
      return isResearch || p.transfer?.dual ? 2 : 1;
    }),
    [target, T] = useState(() => {
      const savedSize = Number(localStorage["yx.size." + p.id]);
      const initSize = [1, 2, 4].includes(savedSize)
        ? savedSize
        : isResearch || p.transfer?.dual
          ? 2
          : 1;
      const savedSlot = sessionStorage["yx.slot." + p.id];
      if (savedSlot !== undefined) {
        const i = Number(savedSlot);
        if (initSize > 1 && i === -1) return -1;
        if (i >= 0 && i < 4 && (initSize === 1 || i < initSize)) return i;
      }
      return initSize > 1 ? -1 : 0;
    }),
    [text, W] = useState(() => sessionStorage.getItem(draftKey) || ""),
    [tour, setTour] = useState(false),
    [guided, setGuided] = useState(!!localStorage.yxTourDone),
    [once, U] = useState<Record<number, string[] | undefined>>({}),
    [fresh, setFresh] = useState<Record<number, boolean>>({}),
    [doctor, setDoctor] = useState<DoctorReport | null>(null),
    [doctorBusy, setDoctorBusy] = useState(false),
    [scheduledRetry, setScheduledRetry] = useState<{
      slot: number;
      targetAt: number;
    } | null>(null),
    [retryTick, setRetryTick] = useState(Date.now()),
    [rail, R] = useState(true),
    [selectedStageIdx, setSelectedStageIdx] = useState(-1),
    [showInspector, setShowInspector] = useState(true),
    [quotaBannerClosed, setQuotaBannerClosed] = useState(false),
    [dismissed, setDismissed] = useState<Record<string, boolean>>(() => {
      const readFlag = (k: string) => {
        try {
          return localStorage.getItem("yx.dismiss." + k) === "1";
        } catch {
          return false;
        }
      };
      return {
        effortAlign: readFlag("effortAlign"),
        researchWelcome: readFlag("researchWelcome"),
        researchDemoWelcome: readFlag("researchDemoWelcome"),
        welcomeExamples: readFlag("welcomeExamples"),
        sendNote: readFlag("sendNote"),
        starterQuick: readFlag("starterQuick"),
      };
    });
  const dismiss = (k: string) => {
    try {
      localStorage.setItem("yx.dismiss." + k, "1");
    } catch {}
    setDismissed((prev) => ({ ...prev, [k]: true }));
  };
  const input = useRef<HTMLTextAreaElement>(null),
    attachment = useRef<HTMLInputElement>(null),
    prevActiveRef = useRef<number>(p.active.length),
    active = !!p.active.length,
    pipe = p.active.includes("pipe");
  const visible =
      size === 1
        ? [target < 0 ? 0 : target]
        : Array.from({ length: size }, (_, i) => i),
    group = target === -1;
  const single = size === 1,
    home =
      !isResearch &&
      single &&
      !p.logs[target < 0 ? 0 : target]?.length &&
      !active &&
      !p.pending.length;
  const current = p.stages[p.idx],
    gate = current?.status === "gate",
    complete = isResearch && p.idx === p.stages.length;
  const onGate = (ok: boolean) => {
    setSelectedStageIdx(-1);
    void run("gate", { idx: p.idx, ok });
  };
  const startResearchPipeline = () => {
    setSelectedStageIdx(-1);
    void run("start");
  };
  const skill = (i) =>
    M({
      type: "skills",
      title: "选择技能 · " + slotName(p, i),
      slot: i,
      selected: once[i],
      fresh: !!fresh[i],
      once: (skills, isFresh) => {
        U((v) => ({ ...v, [i]: skills }));
        setFresh((v) => ({ ...v, [i]: !!isFresh }));
      },
    });
  const flow = () =>
    M(
      p.stages.length
        ? { type: "flowRun", title: "工作流" }
        : { type: "flowEdit", title: "编辑工作流" },
    );
  const configure = (i) =>
    M({
      type: "configurePane",
      title: (single?"":"ABCD"[i]+" · ")+"选择助手与模型",
      slot: i,
      ...p.panes[i],
    });
  const layout = (n) => {
    S(n);
    localStorage["yx.size." + p.id] = String(n);
    // Strict comparison: switching into dual/quad mode defaults to sending to ALL visible panes.
    if (n > 1) {
      T(-1);
    } else if (target === -1 || target >= 4) {
      T(0);
    }
  };
  const reveal = (i) => {
    if (size === 1) {
      S(i > 1 ? 4 : 2);
      localStorage["yx.size." + p.id] = String(i > 1 ? 4 : 2);
    } else if (size === 2 && i > 1) {
      S(4);
      localStorage["yx.size." + p.id] = "4";
    }
    T(i);
  };
  const quickHandoff = async (fromSlot: number, messageId: string) => {
    if (active) return;
    const nextSize = size === 1 ? 2 : size;
    const toSlot = nextSize === 4 ? (fromSlot + 1) % 4 : fromSlot ^ 1;
    const isZh = lang === "zh-CN" || lang === "zh-TW";
    const defaultPrompt = isZh
      ? "请基于以上内容直接继续分析、补充或优化。"
      : "Continue directly from this response: review, refine, or build on it.";
    if (
      await run(
        "review",
        {
          slot: fromSlot,
          target: toSlot,
          message: messageId,
          text: defaultPrompt,
          keep_context: true,
          readonly: false,
        },
        isZh
          ? `已一键交给 ${slotName(p, toSlot)} 继续处理`
          : `Sent straight to ${slotName(p, toSlot)}`,
      )
    ) {
      reveal(toSlot);
    }
  };
  const send = async () => {
    if (!text.trim() || blocked) return;
    const original = text;
    const slots = group ? visible : [target < 0 ? 0 : target];
    const overrides = Object.fromEntries(
      slots.filter((i) => once[i] != null).map((i) => [i, once[i]]),
    );
    const freshMap = Object.fromEntries(
      slots.map((i) => [i, !!fresh[i]]),
    );
    if (
      await run("chat", {
        slots,
        visible_slots: size > 1 ? visible : [],
        overrides,
        fresh: freshMap,
        text: original,
      })
    ) {
      U((v) => {
        const next = { ...v };
        for (const i of slots) delete next[i];
        return next;
      });
      setFresh((v) => {
        const next = { ...v };
        for (const i of slots) delete next[i];
        return next;
      });
      W((t) => (t === original ? "" : t));
      input.current?.focus();
    }
  };
  const blocked =
    loading ||
    !online ||
    pipe ||
    (group ? !!p.active.length : p.active.includes(target < 0 ? 0 : target));
  const suggestion = (i, body) => {
    T(i);
    W((x) => (x ? x + "\n" + body : body));
    input.current?.focus();
  };
  const tasks = [...p.projects].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const generalCount = tasks.filter((x) => x.kind === "general").length;
  const activeSlot=group?0:Math.max(0,target)
  const selected=p.panes[activeSlot]
  const codexCatalog=useProviderModels(api,"codex")
  const agyCatalog=useProviderModels(api,"antigravity")
  const claudeCatalog=useProviderModels(api,"claude")
  const providerCatalog=selected.provider==="codex"?codexCatalog:selected.provider==="claude"?claudeCatalog:agyCatalog
  const selectedMeta=resolveModelMeta(providerCatalog.data,selected.provider,selected.model)
  const codexQuota=formatQuotaSummary(codexCatalog.data?.quota)
  const features=once[activeSlot]??selected.skills

  // Detect effort mismatch across visible comparison panes (e.g. Codex default low vs Antigravity default high)
  const visibleEfforts = visible.map((idx) => {
    const pane = p.panes[idx];
    const cat =
      pane.provider === "codex"
        ? codexCatalog.data
        : pane.provider === "claude"
          ? claudeCatalog.data
          : agyCatalog.data;
    const meta = resolveModelMeta(cat, pane.provider, pane.model);
    const eff =
      pane.effort ||
      meta.defaultEffort ||
      (pane.provider === "codex"
        ? "low"
        : pane.provider === "claude"
          ? "medium"
          : "high");
    return { idx, label: "ABCD"[idx], eff };
  });
  const effortMismatch =
    !single && new Set(visibleEfforts.map((x) => x.eff)).size > 1;
  const mismatchSummary = visibleEfforts
    .map((x) => `${x.label}: ${effortShort(x.eff, lang)}`)
    .join(" · ");

  const runDoctor = async (force = false) => {
    setDoctorBusy(true);
    try {
      const rep = await api("doctor", { refresh: force });
      setDoctor(rep);
      M((cur) =>
        cur?.type === "doctor" ? { ...cur, report: rep, loading: false } : cur,
      );
      return rep as DoctorReport;
    } catch (e: any) {
      notify(e.message || "自检失败");
      return null;
    } finally {
      setDoctorBusy(false);
    }
  };
  const openDoctor = () => {
    M({
      type: "doctor",
      title: t("doctorTitle"),
      report: doctor,
      loading: !doctor || doctorBusy,
      refresh: () => void runDoctor(true),
    });
    if (!doctor) void runDoctor(false);
  };
  const openFlowMap = () =>
    M({ type: "flowMap", title: t("flowMapTitle"), go });
  const openChanges = () =>
    M({ type: "changes", title: t("changesTitle") });

  const forwardToOther = async (fromSlot: number, toProvider: "antigravity" | "codex") => {
    const lastUser = [...(p.logs[fromSlot] || [])]
      .reverse()
      .find((m) => m.kind === "user")?.text;
    const targetIdx = p.panes.findIndex((x) => x.provider === toProvider);
    if (targetIdx >= 0) {
      if (size === 2 && targetIdx > 1) layout(4);
      T(targetIdx);
      if (p.error) await run("clear_error", {});
      if (lastUser && !text.trim()) W(lastUser);
      notify(
        `已转给 ${who(toProvider)}` +
          (lastUser ? "，原问题已带入输入框（按 Enter 立即发送）" : "，原记录已保留"),
      );
      requestAnimationFrame(() => input.current?.focus());
    } else if (
      await run("pane", {
        slot: activeSlot,
        provider: toProvider,
        model: "",
        effort: "",
      })
    ) {
      if (p.error) await run("clear_error", {});
      if (lastUser && !text.trim()) W(lastUser);
      notify(`已将当前窗格切换为 ${who(toProvider)}`);
      requestAnimationFrame(() => input.current?.focus());
    }
  };

  const scheduleRetryAtReset = (slot: number) => {
    const resetSec = codexQuota?.resetAt;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!resetSec || resetSec <= nowSec + 2) {
      void run("retry", { slot }, "正在重试上一条任务…");
      return;
    }
    setScheduledRetry({ slot, targetAt: resetSec * 1000 + 2000 });
    notify(`已设置到点自动重试（预计 ${codexQuota?.resetClock} 恢复后自动发送）`);
  };

  const refreshQuota = async () => {
    const freshData = await codexCatalog.refresh();
    const summary = formatQuotaSummary(freshData?.quota);
    if (summary) notify(summary.headline + (summary.detail ? " · " + summary.detail : ""));
    else notify("已刷新模型与配额状态");
  };

  // Startup silent doctor self-check
  useEffect(() => {
    if (online && !doctor) {
      api("doctor", { refresh: false })
        .then((rep) => setDoctor(rep))
        .catch(() => {});
    }
  }, [online]);

  // Scheduled "到点重试" countdown timer
  useEffect(() => {
    if (!scheduledRetry) return;
    const id = setInterval(() => {
      const now = Date.now();
      setRetryTick(now);
      if (now >= scheduledRetry.targetAt) {
        const slot = scheduledRetry.slot;
        setScheduledRetry(null);
        void run("retry", { slot }, "已到达恢复时间，正在自动重试…");
      }
    }, 1000);
    return () => clearInterval(id);
  }, [scheduledRetry]);

  // Background task completion notification (macOS Dock bounce + Web Notification)
  useEffect(() => {
    const prev = prevActiveRef.current;
    prevActiveRef.current = p.active.length;
    if (prev > 0 && p.active.length === 0) {
      const body = p.error
        ? `${p.name} 执行暂停，请查看提示`
        : `${p.name} 已完成回复`;
      try {
        (window as any).webkit?.messageHandlers?.yanxuNotify?.postMessage({
          title: t("brand"),
          body,
        });
      } catch {}
      if (document.hidden) {
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(t("brand"), { body });
          }
        } catch {}
      }
    }
  }, [p.active.length, p.name, p.error]);

  const newTask=()=>M({type:"newTask",title:t("newTask"),name:"",brief:"",template:""})
  const history=(initial?:any)=>M({type:"historyDesk",title:t("historyRelay"),initial})
  const guide=(initial="start")=>M({type:"guide",title:t("guide"),initial,go})
  const attachments=p.files.filter(f=>f!=="brief.md"&&!f.startsWith("outputs/"))
  const displayTaskName = (raw: string) =>
    raw === "自由工作台" ? t("defaultWorkspaceName") : raw;
  const harnessModes = harnessIds.map((id) => ({
    id,
    label: t(harnessKeyMap[id].label),
    short: t(harnessKeyMap[id].short),
    desc: t(harnessKeyMap[id].desc),
  }));
  const harnessMeta = harnessModes.find((x) => x.id === p.harness);
  const toggleHarness = () => {
    if (active) return notify("任务运行中，请等待完成后切换 Harness 模式");
    run("set_harness", { mode: p.harness ? "" : "plan" });
  };
  const applyHarnessFlow = async () => {
    if (active) return notify("请等待当前任务结束");
    if (await run("workflow", { steps: presets["Harness 工程闭环"] }, "已载入 Harness 工程闭环工作流")) {
      M({ type: "flowRun", title: "Harness 工程闭环" });
    }
  };
  const openSharedPath=()=>M({type:"sharedPath",title:p.shared_path?"管理共享工作目录":"绑定共享工作目录",path:p.shared_path||""})
  const copyPath=async (value:string)=>{
    try{await navigator.clipboard.writeText(value);notify("已复制共享目录路径")}
    catch{notify("复制失败，请点击更换/解绑后手动复制")}
  }
  const sharedName=p.shared_path?p.shared_path.split("/").filter(Boolean).at(-1)||p.shared_path:""
  const show=(index=0)=>M({type:"sample",title:sampleTitle(index),index,insert:(value,len)=>{
    const append=()=>{W(t=>t?t+"\n\n"+value:value);M(null);requestAnimationFrame(()=>{const el=input.current;if(el){el.focus();el.setSelectionRange(el.value.length-len,el.value.length)}})}
    if(text.trim())M({type:"confirm",title:"将示例添加到现有草稿末尾？",body:"已写的内容会保留。你可以继续编辑，再决定是否发送。",yes:append})
    else append()
  }})
  const done=()=>{setTour(false);setGuided(true);localStorage.yxTourDone="1";requestAnimationFrame(()=>input.current?.focus())}
  function go(action){
    M(null)
    switch(action){
      case "tour":R(true);setTour(true);break
      case "doctor":openDoctor();break
      case "changes":openChanges();break
      case "flowMap":openFlowMap();break
      case "configure":configure(activeSlot);break
      case "skills":if(pipe||p.active.includes(activeSlot))notify("助手正在处理任务，请在完成后选择技能");else skill(activeSlot);break
      case "sample":show(0);break
      case "files":M({type:"documents",title:"项目文件与共享目录"});break
      case "harness":if(active)notify("请等待当前任务结束后开启 Harness 模式");else run("set_harness",{mode:p.harness||"plan"});break
      case "compare":layout(2);break
      case "history":history();break
      case "workflow":if(!p.stages.length&&active)notify("当前对话完成后即可编辑工作流");else flow();break
      case "research":M({type:"researchList",title:"Auto-Research · 自动研究"});break
    }
  }
  useEffect(()=>{try{if(text)sessionStorage.setItem(draftKey,text);else sessionStorage.removeItem(draftKey)}catch{}},[text])
  useEffect(()=>{sessionStorage["yx.slot."+p.id]=String(target)},[target])
  useEffect(()=>{
    const action=sessionStorage.getItem("yx.pendingAction")
    if(action){sessionStorage.removeItem("yx.pendingAction");go(action)}
  },[])
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(modal||tour||e.isComposing)return
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="n"){e.preventDefault();newTask()}
      if((e.metaKey||e.ctrlKey)&&e.key==="/"){e.preventDefault();guide()}
    }
    const openHelp=()=>{if(!modal&&!tour)guide()}
    window.addEventListener("keydown",handler)
    window.addEventListener("yanxu-guide",openHelp)
    return ()=>{window.removeEventListener("keydown",handler);window.removeEventListener("yanxu-guide",openHelp)}
  })
  useEffect(()=>{
    const el=input.current
    if(!el)return
    el.style.height="auto"
    el.style.height=Math.min(Math.max(home?74:48,el.scrollHeight),Math.min(innerHeight*.25,220))+"px"
  },[text,home])
  const startGuide=()=>go("tour")
  const openGuide=()=>guide()
  const activeSkills=features.map(id=>lookupSkill(lib.items,id))
  const locked=pipe||p.active.includes(activeSlot)
  const doctorHasWarn =
    doctor &&
    (doctor.clients.codex.status !== "ok" ||
      doctor.clients.antigravity.status !== "ok");
  const errDetail = p.error_detail;
  const errIsQuota =
    errDetail?.kind === "quota" ||
    /额度|usage limit|rate limit/i.test(p.error || "");
  const errWho =
    errDetail?.who ||
    (/codex|chatgpt/i.test(p.error || "")
      ? "codex"
      : selected.provider);
  const errResetText =
    errDetail?.reset_hint ||
    codexQuota?.resetClock ||
    "";
  const localizedError = errIsQuota
    ? t(errWho === "codex" ? "codexQuotaMsg" : "agyQuotaMsg", {
        when: errResetText ? `（${errResetText}）` : "",
      })
    : p.error;
  const rawErrorText = errDetail?.raw || p.error || "";
  const retryRemainSec = scheduledRetry
    ? Math.max(0, Math.ceil((scheduledRetry.targetAt - retryTick) / 1000))
    : 0;
  const retryCountdownLabel = scheduledRetry
    ? t("retryCountdown", {
        mmss:
          String(Math.floor(retryRemainSec / 60)).padStart(2, "0") +
          ":" +
          String(retryRemainSec % 60).padStart(2, "0"),
      })
    : "";
  const perm = p.permission || "confirm";
  const reversibleCount = (p.file_history || []).filter((x) => !x.rolled_back).length;
  const dirtyWtCount = (p.worktrees || []).filter((x) => x.dirty).length;
  return (
    <div className={"workdesk "+(rail?"":"noRail ")+(single?" monoDesk":" multiDesk")+(home?" welcomeDesk":"")+(isResearch?" researchDesk":"")}>
      {rail&&<aside className="deskRail">
      <div className="deskBrand" title={`${t("brand")} · ${t("motto")} · ${t("mottoEn")}`}>
        <img src={brandURL} alt=""/>
        <div className="brandTitleCol">
          <b>{t("brand")}</b>
          <small>{t("brandSub")}</small>
        </div>
        <div className="grow"/>
        <button className="icon" title="收起侧栏" onClick={()=>R(false)}><PanelLeft/></button>
      </div>
      <button className="newTaskBtn" onClick={newTask}><SquarePen/>{t("newTask")}<div className="grow"/><kbd>⌘ N</kbd></button>
      <nav className="mainNav">
        <button className="resumeBtn" onClick={()=>history()}><History/>{t("historyRelay")}</button>
        <button className="flowMapNavBtn" onClick={openFlowMap}><Waypoints/>{t("flowMap")}</button>
        <button className={"harnessNav "+(p.harness?"activeNav":"")} onClick={toggleHarness}><ShieldCheck/>{t("harnessMode")}{harnessMeta&&<small>{harnessMeta.short}</small>}</button>
        <button onClick={()=>go("skills")}><Puzzle/>{t("skillLibrary")}</button>
        <button onClick={()=>go("files")}><FolderOpen/>{t("projectFiles")}{(attachments.length>0||p.shared_path)&&<small>{p.shared_path?t("sharedDir"):attachments.length}</small>}</button>
        <button onClick={openChanges}><RotateCcw/>{t("changesRollback")}{(reversibleCount>0||dirtyWtCount>0)&&<small>{reversibleCount+dirtyWtCount}</small>}</button>
        <button className={isResearch ? "activeNav" : ""} onClick={()=>go("research")}><FlaskConical/>{t("autoResearch")}</button>
      </nav>
      <div className="sectionTitle">{t("recentTasks")}</div>
      <div className="taskList">
        {tasks.map((x) => {
          const canDelete =
            x.status !== "running" && (x.kind === "research" || generalCount > 1);
          return (
            <div className={"taskRow " + (p.id === x.id ? "selected" : "")} key={x.id}>
              <button
                className={p.id === x.id ? "selected" : ""}
                title={
                  x.shared_path
                    ? `${displayTaskName(x.name)}\n${t("sharedDir")}：${x.shared_path}`
                    : displayTaskName(x.name)
                }
                onClick={() => changeProject(x.id)}
              >
                {x.kind === "research" ? <FlaskConical /> : <MessageSquare />}
                <span>{displayTaskName(x.name)}</span>
                <div className="grow" />
                {x.kind === "research" && (
                  <span className={"taskResearchTag " + (x.demo ? "demo" : "live")}>
                    {x.demo ? "示例" : "研"}
                  </span>
                )}
                {x.harness && <span className="taskHarnessTag">H</span>}
                {x.shared_path && <span className="taskPathTag">{t("sharedDir")}</span>}
                {x.status === "running" && <i className="dot green" />}
                {x.status === "gate" && <i className="dot amber" />}
              </button>
              {canDelete && (
                <button
                  type="button"
                  className="taskDelBtn"
                  title={x.kind === "research" ? "删除此研究项目" : "删除此对话"}
                  aria-label={"删除 " + displayTaskName(x.name)}
                  onClick={(e) => {
                    e.stopPropagation();
                    M({
                      type: "confirm",
                      title:
                        (x.kind === "research" ? "删除研究项目「" : "删除对话「") +
                        displayTaskName(x.name) +
                        "」？",
                      body:
                        x.kind === "research"
                          ? "将移除该研究项目的本地草稿目录与任务记录，不会影响绑定的外部共享目录或原 Codex / Antigravity / Claude 历史。"
                          : "仅删除研序本地的界面记录，不会删除原 Codex / Antigravity / Claude 历史或你的共享目录文件。",
                      yes: () =>
                        run("delete_project", { target_pid: x.id }, "已删除本地记录"),
                    });
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!guided && (
        <div className="tourInviteWrap">
          <button className="tourInvite" onClick={startGuide}>
            <span><Compass /></span>
            <div>
              <b>{t("tourTitle")}</b>
              <small>{t("tourSub")}</small>
            </div>
            <div className="grow" />
            <ChevronRight />
          </button>
          <button
            type="button"
            className="icon tourCloseBtn"
            title="不再显示"
            aria-label="关闭快速入门提示"
            onClick={() => {
              setGuided(true);
              try {
                localStorage.yxTourDone = "1";
              } catch {}
            }}
          >
            <X />
          </button>
        </div>
      )}
      <nav className="deskSupport">
      <button className="guideBtn" onClick={openGuide}><BookOpen/>{t("guide")}<div className="grow"/><kbd>⌘ /</kbd></button>
      </nav>
      <div className="railBottom">
        <button
          type="button"
          className="connStatusBtn"
          title={t("checkHealth")}
          onClick={openDoctor}
        >
          <i className={"dot " + (!online ? "red" : doctorHasWarn ? "amber" : "green")} />
          <span>{online ? t("connected") : t("reconnecting")}</span>
          <ChevronRight className="connChev" />
        </button>
        <div className="railFootActions">
          <AppleSelect
            ariaLabel={t("language")}
            title={t("language")}
            className="langSelect compact"
            menuAlign="left"
            menuMinWidth={164}
            value={lang}
            icon={<Globe />}
            triggerLabel={LANGUAGES.find((l) => l.code === lang)?.native || "简体中文"}
            onChange={(v) => setLang(v as LangCode)}
            options={LANGUAGES.map((l) => ({
              value: l.code,
              label: l.native,
              badge: l.short,
            }))}
          />
          <button
            className="icon themeFootBtn"
            aria-label={t("themeToggle")}
            title={t("themeToggle")}
            onClick={() => H(theme === "light" ? "dark" : "light")}
          >
            {theme === "light" ? <Moon /> : <Sun />}
          </button>
        </div>
      </div>
      </aside>}
      <main className="deskMain">
        <div className="deskTop">
        {!rail&&<button className="icon" title="展开侧栏" onClick={()=>R(true)}><PanelLeft/></button>}
        <button className="nameTask" title="重命名任务" onClick={()=>M({type:"rename",title:"重命名任务",name:p.name})}><h2>{displayTaskName(p.name)}</h2><PenLine/></button>
        {isResearch && (
          <span className={"researchModeBadge " + (p.demo ? "demo" : "live")}>
            {p.demo ? "离线示例" : "Auto-Research"}
          </span>
        )}
        <div className="grow"/>
        <AppleSelect
          ariaLabel="文件权限级别"
          title="切换当前任务的读写权限级别"
          className={"permSelect pill " + perm}
          disabled={active}
          menuAlign="right"
          menuMinWidth={240}
          icon={<Lock />}
          value={perm}
          onChange={(val) => run("set_permission", { permission: val })}
          options={[
            {
              value: "readonly",
              label: t("permReadonly"),
              desc: t("permReadonlyDesc"),
            },
            {
              value: "confirm",
              label: t("permConfirm"),
              desc: t("permConfirmDesc"),
            },
            {
              value: "auto",
              label: t("permAuto"),
              desc: t("permAutoDesc"),
            },
          ]}
        />
        <div className="viewSwitch">{[Square,Columns2,Grid2X2].map((I,j)=><button key={j} title={[1,2,4][j]+" 个窗格"} aria-pressed={size===[1,2,4][j]} onClick={()=>layout([1,2,4][j])}><I/>{[t("singlePane"),t("dualCompare"),t("quadPane")][j]}</button>)}</div>
        {!isResearch && (
          <button className="flowOpen" disabled={!p.stages.length&&active} onClick={flow}><Workflow/>{t("workflow")}{p.stages.length?" "+p.idx+"/"+p.stages.length:""}</button>
        )}
        {isResearch && (
          <>
            <button
              type="button"
              className="timing"
              onClick={configureSettings}
              title="已用时间 / 总时长预算"
            >
              <Clock3 />
              {fmtDuration(elapsed)} <span>/ {p.settings.total_timeout_min} 分</span>
            </button>
            {active ? (
              <button type="button" className="stop" onClick={() => run("pause")}>
                <Pause />
                {t("pause")}
              </button>
            ) : complete ? (
              <button
                type="button"
                className="solid"
                disabled={p.merged}
                onClick={() =>
                  M({
                    type: "confirm",
                    title: "将研究草稿合入 main",
                    body: "确认已经查看变更？仅更新此项目的本地 main，不会发布到网络。",
                    yes: () => run("merge", {}, "已合入本地 main"),
                  })
                }
              >
                <GitMerge />
                {p.merged ? "已合并" : "合并草稿"}
              </button>
            ) : gate && current ? (
              <button
                type="button"
                className="solid"
                onClick={() => read(RESEARCH_OUTPUT[current.id] || "brief.md")}
              >
                <FileText />
                查看待审稿
              </button>
            ) : (
              <button
                type="button"
                className="solid"
                disabled={loading || !online}
                onClick={startResearchPipeline}
              >
                <Play />
                {p.status === "idle" && p.idx === 0 ? "运行流程" : "继续运行"}
              </button>
            )}
            {isRunning && (
              <button
                type="button"
                className="stop"
                onClick={() => run("stop", {}, "已停止所有项目中的任务")}
              >
                <Square />
                全部停止
              </button>
            )}
            <button
              type="button"
              className={"icon " + (showInspector ? "on" : "")}
              title={showInspector ? "收起产物与证据面板" : "展开产物与证据面板"}
              aria-pressed={showInspector}
              onClick={() => setShowInspector((v) => !v)}
            >
              {showInspector ? <PanelRightClose /> : <PanelRightOpen />}
            </button>
          </>
        )}
        <button className="icon" onClick={openFlowMap} title={t("flowMap")}><Waypoints/></button>
        <button className="icon" onClick={openGuide} title={t("guide")+"（⌘/）"}><CircleHelp/></button>
        {!isResearch && active&&<button className="stop" onClick={()=>run("pause")}><Pause/>{t("pause")}</button>}
        </div>
        {isResearch && (
          <ResearchPipelineBar
            {...{
              p,
              selectedStageIdx,
              setSelectedStageIdx,
              active,
              read,
              run,
              M,
              configureSettings,
            }}
          />
        )}
        <div className={"deskBodyWrap" + (isResearch && showInspector ? " withDrawer" : "")}>
        <div className="deskStageCol">
        {p.harness&&(
          <div className="harnessBar" role="region" aria-label="Harness 工程模式">
            <span className="harnessTitle"><ShieldCheck/>Harness</span>
            <div className="harnessPhases" role="group" aria-label="Harness 阶段">
              {harnessModes.map((hm)=>(
                <button
                  key={hm.id}
                  title={hm.desc}
                  disabled={active}
                  aria-pressed={p.harness===hm.id}
                  onClick={()=>run("set_harness",{mode:hm.id})}
                >
                  {hm.label}
                </button>
              ))}
            </div>
            {!isResearch && (
              <button className="harnessFlowBtn" disabled={active} onClick={applyHarnessFlow}>
                <Workflow/>{t("harnessApplyFlow")}
              </button>
            )}
            <button className="harnessClose" disabled={active} onClick={()=>run("set_harness",{mode:""})}>{t("close")}</button>
          </div>
        )}
        {p.shared_path&&(
          <div className={"sharedBanner "+(p.shared_exists?"":"warn")}>
            {p.shared_is_git ? <FolderGit2/> : <FolderOpen/>}
            <div className="sharedMeta">
              <b>{t("sharedDir")} · {sharedName}</b>
              <code title={p.shared_path}>{p.shared_path}</code>
            </div>
            <span className="sharedBadge">
              {!p.shared_exists
                ? "目录不可访问"
                : p.worktree_active
                  ? "独立工作副本隔离"
                  : p.shared_is_git && p.worktree_mode === "auto"
                    ? "直连原目录 · 可见未提交改动"
                    : "文件锁防覆盖"}
            </span>
            {p.shared_exists&&<button onClick={()=>M({type:"documents",title:"项目文件与共享目录",tab:"shared"})}>浏览文件</button>}
            {p.shared_is_git&&<button onClick={openChanges}>Worktree ({dirtyWtCount})</button>}
            <button onClick={()=>copyPath(p.shared_path)}>复制路径</button>
            <button disabled={active} onClick={openSharedPath}>管理</button>
          </div>
        )}
        {!p.demo && effortMismatch && !dismissed.effortAlign && (
          <div className="alignBar" role="status">
            <SlidersHorizontal />
            <span>{t("effortMismatch", { summary: mismatchSummary })}</span>
            <div className="alignActions">
              <small>{t("alignEffortTo")}</small>
              {["medium", "high", "xhigh"].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  disabled={active}
                  onClick={() =>
                    run(
                      "align_effort",
                      { slots: visible, effort: lvl },
                      t("effortAlignedToast", { label: effortShort(lvl, lang) }),
                    )
                  }
                >
                  {effortShort(lvl, lang)}
                </button>
              ))}
              <button
                type="button"
                className="icon bannerCloseBtn"
                title="不再提示"
                aria-label="关闭推理档位提示"
                onClick={() => dismiss("effortAlign")}
              >
                <X />
              </button>
            </div>
          </div>
        )}
        {!online&&<div className="notice"><span>正在重新连接本地服务，输入内容会暂存在此窗口。</span><div className="grow"/><button className="link" onClick={openDoctor}>查看诊断</button><button className="link" onClick={()=>guide("trouble")}>排查问题</button></div>}
        {p.error && (
          <div className="notice err">
            <div className="errBody">
              <span>{localizedError}</span>
              {rawErrorText && rawErrorText !== localizedError && (
                <details className="rawError">
                  <summary>{t("showRawError")}</summary>
                  <pre>{rawErrorText}</pre>
                </details>
              )}
            </div>
            <div className="noticeActions">
              {errIsQuota ? (
                <>
                  {scheduledRetry ? (
                    <button
                      type="button"
                      className="light"
                      onClick={() => setScheduledRetry(null)}
                    >
                      <Clock />
                      {retryCountdownLabel} · {t("cancel")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="light"
                      disabled={active}
                      onClick={() => scheduleRetryAtReset(errDetail?.slot ?? activeSlot)}
                    >
                      <Clock />
                      {t("retryAtReset")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="solid"
                    disabled={active}
                    onClick={() =>
                      forwardToOther(
                        errDetail?.slot ?? activeSlot,
                        errWho === "codex" ? "antigravity" : "codex",
                      )
                    }
                  >
                    {errWho === "codex" ? t("forwardToAgy") : t("forwardToCodex")}
                  </button>
                  {errWho === "codex" && (
                    <a
                      className="light linkBtn"
                      href="https://chatgpt.com/settings/usage"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("viewUsage")}
                      <ExternalLink />
                    </a>
                  )}
                </>
              ) : errDetail?.kind === "session_locked" ||
                errDetail?.kind === "session_lost" ? (
                <>
                  {p.last_turns?.[errDetail?.slot ?? activeSlot] && (
                    <button
                      type="button"
                      className="light"
                      disabled={active}
                      onClick={() =>
                        run("retry", { slot: errDetail?.slot ?? activeSlot })
                      }
                    >
                      <RotateCcw />
                      {t("retryNow")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="solid"
                    disabled={active}
                    onClick={() =>
                      run(
                        "fork_session",
                        {
                          slot: errDetail?.slot ?? activeSlot,
                          carry_context: true,
                        },
                        "已新建分支对话（保留上下文），可继续发送",
                      )
                    }
                  >
                    <Split />
                    新建分支继续
                  </button>
                </>
              ) : (
                <>
                  {p.last_turns?.[errDetail?.slot ?? activeSlot] && (
                    <button
                      type="button"
                      className="solid"
                      disabled={active}
                      onClick={() =>
                        run("retry", { slot: errDetail?.slot ?? activeSlot })
                      }
                    >
                      <RotateCcw />
                      {errDetail?.kind === "recovered"
                        ? t("retryInterrupted")
                        : t("retryNow")}
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                className="icon"
                title={t("close")}
                aria-label={t("close")}
                onClick={() => run("clear_error", {})}
              >
                <X />
              </button>
            </div>
          </div>
        )}
        {!p.error && selected.provider === "codex" && codexQuota?.blocked && !quotaBannerClosed && (
          <div className="notice quotaBanner" role="status">
            <div className="quotaText">
              <b>{codexQuota.headline}</b>
              {codexQuota.detail && <small>{codexQuota.detail}</small>}
            </div>
            <div className="noticeActions">
              <button
                type="button"
                className="solid"
                disabled={active}
                onClick={() => forwardToOther(activeSlot, "antigravity")}
              >
                {t("forwardToAgy")}
              </button>
              <a
                className="light linkBtn"
                href="https://chatgpt.com/settings/usage"
                target="_blank"
                rel="noreferrer"
              >
                {t("viewUsage")}
                <ExternalLink />
              </a>
              <button
                type="button"
                className="light"
                disabled={codexCatalog.loading}
                onClick={refreshQuota}
              >
                <RefreshCw className={codexCatalog.loading ? "spin" : ""} />
                {t("refresh")}
              </button>
              <button
                type="button"
                className="icon bannerCloseBtn"
                title={t("close")}
                aria-label="关闭额度提示"
                onClick={() => setQuotaBannerClosed(true)}
              >
                <X />
              </button>
            </div>
          </div>
        )}
        {!isResearch && gate && (
          <div className="notice gateBox">
            <ShieldCheck />
            <b>{current.title} · 等待确认</b>
            <button className="link" onClick={() => read(current.output)}>
              查看结果
            </button>
            <div className="grow" />
            {[false, true].map((ok) => (
              <button
                key={String(ok)}
                className={ok ? "solid" : "light"}
                disabled={active}
                onClick={() => run("gate", { idx: p.idx, ok })}
              >
                {ok
                  ? p.one || p.idx === p.stages.length - 1
                    ? "确认通过"
                    : "确认并继续"
                  : "退回"}
              </button>
            ))}
          </div>
        )}
        {isResearch && (
          <ResearchBanners
            {...{
              p,
              api,
              active,
              loading,
              read,
              M,
              changeProject,
              onGate,
              welcomeDismissed: p.demo
                ? dismissed.researchDemoWelcome
                : dismissed.researchWelcome,
              onDismissWelcome: () =>
                dismiss(p.demo ? "researchDemoWelcome" : "researchWelcome"),
            }}
          />
        )}
        {p.pending.map((a) => (
          <div className="notice gateBox" key={a.id}>
            <ShieldCheck />
            <b>{slotName(p, a.pane)}</b>
            <div className="grow">{a.title}</div>
            <button
              className="light"
              onClick={() => run("answer", { id: a.id, ok: false })}
            >
              拒绝
            </button>
            <button
              className="solid"
              onClick={() => M({ type: "approval", ...a })}
            >
              查看详情
            </button>
          </div>
        ))}
        {pipe && current && (
          <div className="inline runningLine">
            <span className="dot green" />
            正在运行 · {isResearch ? RESEARCH_STAGES[current.id] || current.id : current.title}
            {!isResearch && (
              <button className="link" onClick={() => reveal(current.slot)}>
                查看窗格 {"ABCD"[current.slot]}
              </button>
            )}
          </div>
        )}
        {home ? (
          <div className="welcomeStage">
            <div className="welcomeInner">
              <div className="welcomeHead">
                {p.transfer ? (
                  <>
                    <span className="resumeMark"><CornerDownRight /></span>
                    <h1>已接力就绪，接下来做什么？</h1>
                    <button className="readBrief" onClick={() => read("brief.md")}>
                      已带入{p.transfer.source === "yanxu" ? t("brand") : who(p.transfer.source)}的交接单
                      {p.shared_path ? " · 已共享原目录" : ""}
                      {attachments.length ? " · " + attachments.length + " 份附件" : ""} · 预览
                      <ChevronRight />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="appleOrb"><img src={brandURL} alt="" /></div>
                    <div className={"culturalEmblem lang-" + lang}>
                      <span className="culturalBrand">
                        <span className="brandLatin">Continuous</span>
                        <span className="brandSep" aria-hidden="true">·</span>
                        <span className="brandHan">研序</span>
                      </span>
                      <p className="welcomeMottoLine">
                        {lang === "zh-CN" ? (
                          <>
                            <span className="mottoPrimary">「研思有径，序以成章」</span>
                            <span className="mottoSecondary">Continuous is created by Continuous</span>
                          </>
                        ) : lang === "zh-TW" ? (
                          <>
                            <span className="mottoPrimary">《研思有徑，序以成章》</span>
                            <span className="mottoSecondary">Continuous is created by Continuous</span>
                          </>
                        ) : lang === "ja" ? (
                          <span className="mottoPrimary">「Continuous is created by Continuous」</span>
                        ) : lang === "fr" ? (
                          <span className="mottoPrimary">« Continuous is created by Continuous »</span>
                        ) : lang === "de" ? (
                          <span className="mottoPrimary">„Continuous is created by Continuous“</span>
                        ) : lang === "ru" ? (
                          <span className="mottoPrimary">«Continuous is created by Continuous»</span>
                        ) : lang === "es" || lang === "pt" ? (
                          <span className="mottoPrimary">— Continuous is created by Continuous —</span>
                        ) : (
                          <span className="mottoPrimary">Continuous is created by Continuous</span>
                        )}
                      </p>
                    </div>
                    <h1>{t("welcomeTitle")}</h1>
                    <p className="welcomeSub">{t("welcomeSub")}</p>
                    <button type="button" className="flowMapHeroBtn" onClick={openFlowMap}>
                      <Waypoints />
                      {t("viewFlowMap")}
                      <ArrowRight />
                    </button>
                  </>
                )}
              </div>
              <div className="composeWrap">
                <div className="composer">
                  {(!!attachments.length || !!p.brief || !!p.shared_path || !group && (once[target] != null || !!fresh[target] || !!features.length || !!p.pane_meta?.[activeSlot]?.has_pending_context) || group && visible.some(i => once[i] || fresh[i] || p.pane_meta?.[i]?.has_pending_context)) && (
                    <div className="taskContext">
                      {(group ? visible : [activeSlot]).filter(i => p.pane_meta?.[i]?.has_pending_context).map(i => (
                        <div className="once" key={"ctx" + i}>
                          <span>{!single && "ABCD"[i] + " · "}{p.pane_meta[i].context_label || "已附带引用上下文（下条发送生效）"}</span>
                          <button onClick={() => run("clear_pending_context", { slot: i })}>清除</button>
                        </div>
                      ))}
                      {p.shared_path && <button className="sharedCtx" onClick={() => M({ type: "documents", title: t("projectFiles"), tab: "shared" })}><FolderOpen />{t("sharedDir")}：{sharedName}</button>}
                      {p.brief && <button onClick={() => read("brief.md")}><FileText />{p.transfer ? "交接单" : "任务说明"}</button>}
                      {!!attachments.length && <button onClick={() => M({ type: "documents", title: t("projectFiles"), tab: "local" })}><Paperclip />{attachments.length === 1 ? attachments[0].split("/").at(-1) : attachments.length + " 份文件"}</button>}
                      {!group && once[activeSlot] == null && activeSkills.map((name, i) => <button key={i} onClick={() => skill(activeSlot)}><Puzzle />{name}</button>)}
                      {(group ? visible : [activeSlot]).filter(i => once[i] != null).map(i => <div className="once" key={"o" + i}><span>{!single && "ABCD"[i] + " · "}{t("useOnceThisMsg")}：{once[i]?.map(k => lookupSkill(lib.items, k)).join("、") || "—"}</span><button onClick={() => U(v => ({ ...v, [i]: undefined }))}>{t("clearDefault")}</button></div>)}
                      {(group ? visible : [activeSlot]).filter(i => fresh[i]).map(i => <div className="once freshTag" key={"f" + i}><span>{!single && "ABCD"[i] + " · "}{t("freshContextOpt")}</span><button onClick={() => setFresh(v => ({ ...v, [i]: false }))}>{t("cancel")}</button></div>)}
                    </div>
                  )}
                  {!!imageAttachments.length && (
                    <div className="composerMediaStrip">
                      {imageAttachments.slice(-6).map((imgPath: string) => {
                        const src = mediaUrl(p.id, imgPath, "local", p.updated);
                        const baseName = imgPath.split("/").at(-1) || imgPath;
                        return (
                          <button
                            type="button"
                            key={imgPath}
                            className="composerMediaThumb"
                            title={imgPath}
                            onClick={() =>
                              onPreviewImage?.({
                                src,
                                title: baseName,
                                downloadName: baseName,
                              })
                            }
                          >
                            <img src={src} alt={baseName} />
                            <span>{baseName}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <textarea
                    ref={input}
                    maxLength={25000}
                    value={text}
                    aria-label="输入任务"
                    placeholder={p.transfer ? t("placeholderTransfer") : t("placeholderWelcome")}
                    onChange={(e) => W(e.target.value)}
                    onPaste={handlePaste}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        e.preventDefault();
                        send();
                      }
                    }}
                  />
                  <footer>
                    <div className="composerTools">
                      <button className="addMaterial" title={t("addFileFull")} disabled={active} onClick={() => attachment.current?.click()}><Paperclip /><span>{t("addFile")}</span></button>
                      <input ref={attachment} type="file" hidden disabled={active} onChange={e => { const f = e.target.files?.[0]; if (f) openFile(f); e.target.value = "" }} />
                      <button className="addMaterial" title={t("bindDirFull")} disabled={active} onClick={openSharedPath}><Link2 /><span>{p.shared_path ? t("sharedDir") : t("bindDir")}</span></button>
                      <button className={"harnessBtn " + (p.harness ? "active" : "")} title={t("harnessMode")} disabled={active} onClick={toggleHarness}><ShieldCheck /><span>Harness</span></button>
                      <button className={"chooseSkill " + (features.length ? "active" : "")} disabled={locked} onClick={() => skill(activeSlot)}><Puzzle /><span>{features.length ? t("skillCount", { n: features.length }) : t("chooseSkill")}</span><ChevronDown /></button>
                    </div>
                    <div className="composerSendGroup">
                      {selectedMeta.known && !selectedMeta.efforts.length ? (
                        <span className="effortPill auto" title={t("autoEffort")}>
                          <SlidersHorizontal />
                          {t("autoEffort")}
                        </span>
                      ) : (
                        <AppleSelect
                          ariaLabel={t("effortPrefix", { label: "" })}
                          title={t("effortKeepNote")}
                          disabled={locked}
                          menuAlign="right"
                          menuMinWidth={290}
                          className={
                            "effortSelect pill " +
                            (selected.effort ? "active " : "") +
                            (["xhigh", "max", "ultra", "persistent"].includes(selected.effort || "") ? "highTier" : "")
                          }
                          icon={<SlidersHorizontal />}
                          triggerLabel={
                            selected.effort
                              ? effortShort(selected.effort, lang)
                              : effortShort(selectedMeta.defaultEffort, lang)
                          }
                          value={
                            selected.effort && selectedMeta.efforts.some((x) => x.id === selected.effort)
                              ? selected.effort
                              : ""
                          }
                          onChange={(val) => run("pane", { slot: activeSlot, effort: val })}
                          options={[
                            {
                              value: "",
                              label: `${t("defaultWord")} (${effortShort(selectedMeta.defaultEffort, lang)})`,
                              desc: effortDesc("", undefined, lang),
                              badge: effortQuotaHint(selectedMeta.defaultEffort, lang),
                            },
                            ...selectedMeta.efforts.map((opt) => ({
                              value: opt.id,
                              label: effortShort(opt.id, lang),
                              desc: effortDesc(opt.id, opt.description, lang),
                              badge: effortQuotaHint(opt.id, lang),
                            })),
                          ]}
                        />
                      )}
                      <button className="pickAssistant" title="更换助手、模型、推理等级或角色" disabled={locked} onClick={() => configure(activeSlot)}>
                        <Brand provider={selected.provider} />
                        <span>{selected.model || who(selected.provider)}</span>
                        {selected.provider === "codex" && codexQuota?.blocked && <i className="dot red" title={codexQuota.headline} />}
                        <ChevronDown />
                      </button>
                      <button className="send" aria-label={t("send")} title={t("send") + " (Enter)"} disabled={blocked || !text.trim()} onClick={send}><ArrowUp /></button>
                    </div>
                  </footer>
                </div>
                {!p.transfer && !dismissed.welcomeExamples && (
                  <Examples
                    show={show}
                    onDismiss={() => dismiss("welcomeExamples")}
                  />
                )}
                {p.transfer && <div className="sendNote">已在本机创建独立任务。点击发送后，所选助手才会收到交接内容。</div>}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className={"panes n" + size}>{visible.map(i => <Pane key={p.id + i} {...{ i, p, size, run, open: M, focus: target, setFocus: T, configure, skill, fill: suggestion, reveal, quickHandoff, lib, single, notify, codexCatalog: codexCatalog.data, agyCatalog: agyCatalog.data, claudeCatalog: claudeCatalog.data, hideQuick: dismissed.starterQuick, onDismissQuick: () => dismiss("starterQuick"), onForward: forwardToOther, onScheduleRetry: scheduleRetryAtReset, scheduledRetry, retryCountdownLabel, onCancelRetry: () => setScheduledRetry(null), onPreviewImage, readFile: read }} />)}</div>
            <div className="composeWrap">
              <div className="composer">
                {!single && (
                  <div className="composerTargetStrip" role="group" aria-label={lang === "zh-CN" || lang === "zh-TW" ? "选择发送模型或助手" : "Choose assistant to send to"}>
                    <div className="targetPills">
                      <span className="targetStripLabel">
                        {lang === "zh-CN" || lang === "zh-TW" ? "发送给" : "Send to"}
                      </span>
                      <button
                        type="button"
                        className={"targetPill all" + (group ? " active" : "")}
                        aria-pressed={group}
                        onClick={() => {
                          T(-1);
                          input.current?.focus();
                        }}
                      >
                        <Columns2 />
                        <span>
                          {lang === "zh-CN" || lang === "zh-TW"
                            ? `全部 (${size})`
                            : `All (${size})`}
                        </span>
                      </button>
                      {visible.map((idx) => {
                        const paneCfg = p.panes[idx];
                        const isPicked = !group && activeSlot === idx;
                        const isBusy = p.active.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={"targetPill" + (isPicked ? " active" : "")}
                            aria-pressed={isPicked}
                            title={`${slotName(p, idx)} · ${paneCfg.model || t("defaultModel")}`}
                            onClick={() => {
                              T(idx);
                              input.current?.focus();
                            }}
                          >
                            <Brand provider={paneCfg.provider} />
                            <span className="pillSlot">{"ABCD"[idx]}</span>
                            <span className="pillName">
                              {paneCfg.model || who(paneCfg.provider)}
                            </span>
                            {isBusy && <i className="dot blue" />}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      className={"sharedCtxToggle" + (p.shared_context !== false ? " on" : "")}
                      aria-pressed={p.shared_context !== false}
                      disabled={active}
                      title={
                        lang === "zh-CN" || lang === "zh-TW"
                          ? p.shared_context !== false
                            ? "多栏实时共享上下文已开启：任一窗格发消息都会自动同步其他窗格最新进展。点击可切换为独立盲评。"
                            : "当前为独立盲评模式：各窗格互不可见。点击可开启多栏实时共享。"
                          : p.shared_context !== false
                            ? "Live shared context ON: panes automatically see each other's latest turns. Click for blind isolation."
                            : "Blind isolation mode: panes cannot see each other. Click to enable live shared context."
                      }
                      onClick={() =>
                        run(
                          "set_shared_context",
                          { shared_context: p.shared_context === false },
                          lang === "zh-CN" || lang === "zh-TW"
                            ? p.shared_context === false
                              ? "已开启多栏实时共享上下文"
                              : "已切换为独立盲评隔离模式"
                            : p.shared_context === false
                              ? "Multi-pane live shared context enabled"
                              : "Switched to blind isolated comparison",
                        )
                      }
                    >
                      <i className={"dot " + (p.shared_context !== false ? "green" : "gray")} />
                      <span>
                        {lang === "zh-CN" || lang === "zh-TW"
                          ? p.shared_context !== false
                            ? "多栏实时共享"
                            : "独立盲评"
                          : p.shared_context !== false
                            ? "Live Shared Context"
                            : "Blind Isolation"}
                      </span>
                    </button>
                  </div>
                )}
                {(() => {
                  const showBriefChip = !!p.brief && !(isResearch && showInspector);
                  const showAttachChip = !!attachments.length && !(isResearch && showInspector);
                  const hasCtx =
                    showAttachChip ||
                    showBriefChip ||
                    !!p.shared_path ||
                    (!group &&
                      (once[target] != null ||
                        !!fresh[target] ||
                        !!features.length ||
                        !!p.pane_meta?.[activeSlot]?.has_pending_context)) ||
                    (group &&
                      visible.some(
                        (i) =>
                          once[i] || fresh[i] || p.pane_meta?.[i]?.has_pending_context,
                      ));
                  if (!hasCtx) return null;
                  return (
                    <div className="taskContext">
                      {(group ? visible : [activeSlot])
                        .filter((i) => p.pane_meta?.[i]?.has_pending_context)
                        .map((i) => (
                          <div className="once" key={"ctx" + i}>
                            <span>
                              {!single && "ABCD"[i] + " · "}
                              {p.pane_meta[i].context_label ||
                                "已附带引用上下文（下条发送生效）"}
                            </span>
                            <button
                              onClick={() =>
                                run("clear_pending_context", { slot: i })
                              }
                            >
                              清除
                            </button>
                          </div>
                        ))}
                      {p.shared_path && (
                        <button
                          className="sharedCtx"
                          onClick={() =>
                            M({
                              type: "documents",
                              title: t("projectFiles"),
                              tab: "shared",
                            })
                          }
                        >
                          <FolderOpen />
                          {t("sharedDir")}：{sharedName}
                        </button>
                      )}
                      {showBriefChip && (
                        <button onClick={() => read("brief.md")}>
                          <FileText />
                          {p.transfer ? "交接单" : "任务说明"}
                        </button>
                      )}
                      {showAttachChip && (
                        <button
                          onClick={() =>
                            M({
                              type: "documents",
                              title: t("projectFiles"),
                              tab: "local",
                            })
                          }
                        >
                          <Paperclip />
                          {attachments.length === 1
                            ? attachments[0].split("/").at(-1)
                            : attachments.length + " 份文件"}
                        </button>
                      )}
                      {!group &&
                        once[activeSlot] == null &&
                        activeSkills.map((name, i) => (
                          <button key={i} onClick={() => skill(activeSlot)}>
                            <Puzzle />
                            {name}
                          </button>
                        ))}
                      {(group ? visible : [activeSlot])
                        .filter((i) => once[i] != null)
                        .map((i) => (
                          <div className="once" key={"o" + i}>
                            <span>
                              {!single && "ABCD"[i] + " · "}
                              {t("useOnceThisMsg")}：
                              {once[i]
                                ?.map((k) => lookupSkill(lib.items, k))
                                .join("、") || "—"}
                            </span>
                            <button
                              onClick={() =>
                                U((v) => ({ ...v, [i]: undefined }))
                              }
                            >
                              {t("clearDefault")}
                            </button>
                          </div>
                        ))}
                      {(group ? visible : [activeSlot])
                        .filter((i) => fresh[i])
                        .map((i) => (
                          <div className="once freshTag" key={"f" + i}>
                            <span>
                              {!single && "ABCD"[i] + " · "}
                              {t("freshContextOpt")}
                            </span>
                            <button
                              onClick={() =>
                                setFresh((v) => ({ ...v, [i]: false }))
                              }
                            >
                              {t("cancel")}
                            </button>
                          </div>
                        ))}
                    </div>
                  );
                })()}
                {!!imageAttachments.length && (
                  <div className="composerMediaStrip">
                    {imageAttachments.slice(-6).map((imgPath: string) => {
                      const src = mediaUrl(p.id, imgPath, "local", p.updated);
                      const baseName = imgPath.split("/").at(-1) || imgPath;
                      return (
                        <button
                          type="button"
                          key={imgPath}
                          className="composerMediaThumb"
                          title={imgPath}
                          onClick={() =>
                            onPreviewImage?.({
                              src,
                              title: baseName,
                              downloadName: baseName,
                            })
                          }
                        >
                          <img src={src} alt={baseName} />
                          <span>{baseName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <textarea
                  ref={input}
                  maxLength={25000}
                  value={text}
                  aria-label="输入任务"
                  placeholder={t("placeholderChat")}
                  onChange={(e) => W(e.target.value)}
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
                <footer>
                  <div className="composerTools">
                    <button className="addMaterial" title={t("addFileFull")} disabled={active} onClick={() => attachment.current?.click()}><Paperclip /><span>{t("addFile")}</span></button>
                    <input ref={attachment} type="file" hidden disabled={active} onChange={e => { const f = e.target.files?.[0]; if (f) openFile(f); e.target.value = "" }} />
                    <button className="addMaterial" title={t("bindDirFull")} disabled={active} onClick={openSharedPath}><Link2 /><span>{p.shared_path ? t("sharedDir") : t("bindDir")}</span></button>
                    <button className={"harnessBtn " + (p.harness ? "active" : "")} title={t("harnessMode")} disabled={active} onClick={toggleHarness}><ShieldCheck /><span>Harness</span></button>
                    {!group && <button className={"chooseSkill " + (features.length ? "active" : "")} disabled={locked || p.demo} onClick={() => skill(activeSlot)}><Puzzle /><span>{features.length ? t("skillCount", { n: features.length }) : t("chooseSkill")}</span><ChevronDown /></button>}
                  </div>
                  <div className="composerSendGroup">
                    {!group &&
                      (selectedMeta.known && !selectedMeta.efforts.length ? (
                        <span className="effortPill auto" title={t("autoEffort")}>
                          <SlidersHorizontal />
                          {t("autoEffort")}
                        </span>
                      ) : (
                        <AppleSelect
                          ariaLabel={t("effortPrefix", { label: "" })}
                          title={t("effortKeepNote")}
                          disabled={locked || p.demo}
                          menuAlign="right"
                          menuMinWidth={290}
                          className={
                            "effortSelect pill " +
                            (selected.effort ? "active " : "") +
                            (["xhigh", "max", "ultra", "persistent"].includes(selected.effort || "") ? "highTier" : "")
                          }
                          icon={<SlidersHorizontal />}
                          triggerLabel={
                            selected.effort
                              ? effortShort(selected.effort, lang)
                              : effortShort(selectedMeta.defaultEffort, lang)
                          }
                          value={
                            selected.effort && selectedMeta.efforts.some((x) => x.id === selected.effort)
                              ? selected.effort
                              : ""
                          }
                          onChange={(val) => run("pane", { slot: activeSlot, effort: val })}
                          options={[
                            {
                              value: "",
                              label: `${t("defaultWord")} (${effortShort(selectedMeta.defaultEffort, lang)})`,
                              desc: effortDesc("", undefined, lang),
                              badge: effortQuotaHint(selectedMeta.defaultEffort, lang),
                            },
                            ...selectedMeta.efforts.map((opt) => ({
                              value: opt.id,
                              label: effortShort(opt.id, lang),
                              desc: effortDesc(opt.id, opt.description, lang),
                              badge: effortQuotaHint(opt.id, lang),
                            })),
                          ]}
                        />
                      ))}
                    {single && (
                      <button className="pickAssistant" title={p.demo ? "离线示例使用固定模拟模型" : "更换助手、模型、推理等级或角色"} disabled={locked || p.demo} onClick={() => configure(activeSlot)}>
                        <Brand provider={selected.provider} />
                        <span>{p.demo ? "模拟" : selected.model || who(selected.provider)}</span>
                        {selected.provider === "codex" && codexQuota?.blocked && <i className="dot red" title={codexQuota.headline} />}
                        {!p.demo && <ChevronDown />}
                      </button>
                    )}
                    <button className="send" aria-label={t("send")} title={t("send") + " (Enter)"} disabled={blocked || !text.trim()} onClick={send}><ArrowUp /></button>
                  </div>
                </footer>
              </div>
              {!single && !dismissed.sendNote && (
                <div className="sendNote dismissibleNote">
                  <span>
                    {group
                      ? t("sendToAllNote", { n: size })
                      : lang === "zh-CN" || lang === "zh-TW"
                        ? `当前仅发给 ${slotName(p, activeSlot)}` +
                          (p.shared_context !== false
                            ? "（已实时共享其他窗格对话上下文）"
                            : "（独立盲评模式）")
                        : `Sending to ${slotName(p, activeSlot)}` +
                          (p.shared_context !== false
                            ? " · live shared context across panes"
                            : " · isolated mode")}
                  </span>
                  <button
                    type="button"
                    className="noteCloseBtn"
                    title="不再提示"
                    aria-label="关闭对比提示"
                    onClick={() => dismiss("sendNote")}
                  >
                    <X />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
        <div className="deskFoot">
          {isResearch ? (
            <>
              <span className="researchFootMeta">
                <GitBranch />
                draft · {p.frozen ? "评测已冻结" : "评测未冻结"}
                {p.usage > 0 ? ` · ${p.usage.toLocaleString()} tokens` : ""}
              </span>
              <span>
                {p.demo
                  ? "离线模拟 · 不消耗模型额度"
                  : p.shared_path
                    ? t("footSharedNote")
                    : t("footLocalNote")}
              </span>
            </>
          ) : (
            <>
              {home ? (
                <button onClick={() => history()}>
                  <History />
                  {t("footHistory")}
                  <ArrowRight />
                </button>
              ) : single ? (
                <button onClick={() => history({ source: "yanxu", id: p.id })}>
                  <Share2 />
                  {t("footRelayCurrent")}
                </button>
              ) : (
                <button onClick={() => guide("compare")}>
                  <CircleHelp />
                  {t("footCompareHelp")}
                </button>
              )}
              <span>
                {p.shared_path ? t("footSharedNote") : t("footLocalNote")}
              </span>
            </>
          )}
        </div>
        </div>
        {isResearch && showInspector && ResearchInspector && (
          <div className="researchDrawer">
            <ResearchInspector {...{ p, api, read, open: M, notify }} />
          </div>
        )}
        </div>
      </main>
      {tour&&<Walkthrough done={done} sample={()=>{done();show()}}/>}
    </div>
  );
}
