import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Columns2,
  Download,
  File,
  FileCode2,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  GitBranch,
  GitMerge,
  Grid2X2,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Loader2,
  Moon,
  Orbit,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  PenLine,
  Play,
  Plus,
  Send,
  Settings2,
  ShieldCheck,
  Square,
  SquareTerminal,
  Sun,
  Workflow,
  X,
  LockKeyhole,
  ChartNoAxesCombined,
  ArrowUpRight,
  ArrowUp,
  CheckCheck,
  FilePlus2,
  Paperclip,
  AlertCircle,
  Split,
  GitCompareArrows,
  Clock,
  ExternalLink,
  RotateCcw,
} from "lucide-react";
import "./style.css";
import "./desk.css";
import { Boxes, Save, Forward, House, Copy } from "lucide-react";
import { Workspace, Starter, ExtraModal } from "./Workspace";
import { useLibrary, who, slotName, lookupSkill } from "./Skills";
import {
  FALLBACK_EFFORTS,
  effortLabel,
  effortShort,
  formatQuotaSummary,
  resolveModelMeta,
} from "./effort";
import { AppleSelect } from "./AppleSelect";
import { I18nProvider, useI18n } from "./i18n";
import { Reply } from "./Reply";
const stages = {
  literature: "文献调研",
  ideas: "选题构思",
  plan: "实验方案",
  experiment: "迭代实验",
  audit: "证据审计",
  writing: "论文写作",
  final: "独立终审",
};
const mode = {
  cross_review: "交叉审查",
  solo: "单独执行",
  race: "并行竞赛",
  ratchet: "实验棘轮",
};
const names = ["Codex", "Antigravity", "Codex", "Antigravity"];
const stageIcon = {
  literature: BookOpen,
  ideas: Lightbulb,
  plan: ListChecks,
  experiment: FlaskConical,
  audit: ShieldCheck,
  writing: PenLine,
  final: ClipboardCheck,
};
const output = {
  literature: "literature/survey.md",
  ideas: "ideas.md",
  plan: "plan.md",
  experiment: "candidate.py",
  audit: "claims.md",
  writing: "paper/draft.md",
  final: "reviews/final.md",
};
const status = {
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
const hints = {
  ideas: "确定研究方向后，下一步将生成实验方案。",
  plan: "请检查下方两个文件。确认将冻结评分脚本和输入，并授权执行基线。",
  final: "核对证据和终审意见。通过后可手动合入 main。",
};
const key = "yx.current.v2";
// Per-tab isolated project pointer: prevents Window 2 switching projects from hijacking Window 1's requests!
let activePid: string | null = (() => {
  try {
    const hashPid = new URLSearchParams(location.hash.replace(/^#/, "")).get("p");
    return hashPid || sessionStorage.getItem(key) || localStorage.getItem(key);
  } catch {
    return null;
  }
})();
function setActivePid(id: string | null) {
  activePid = id;
  try {
    if (id) {
      sessionStorage.setItem(key, id);
      localStorage.setItem(key, id);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {}
}
const fmt = (seconds) =>
  [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    Math.floor(seconds) % 60,
  ]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
const time = (at) =>
  new Date(at * 1000).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
async function login() {
  const res = await fetch("/session", {
    method: "POST",
    headers: { "X-Research-Client": "1" },
  });
  if (!res.ok) throw Error("本地会话不可用，请刷新");
}
async function api(action, body = {} as any, retry = true): Promise<any> {
  const res = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pid: activePid, ...body }),
  });
  if (res.status === 403 && retry) {
    await login();
    return api(action, body, false);
  }
  if (action === "export" && res.ok) {
    let url = URL.createObjectURL(await res.blob());
    let a = document.createElement("a");
    a.href = url;
    a.download = "xuyan-" + (activePid || "export") + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return;
  }
  let d = await res.json();
  if (!res.ok) throw Error(d.error || "请求失败");
  return d;
}
function Brand({ i, provider }: { i?: number; provider?: string }) {
  const kind = provider || (i !== undefined && i % 2 ? "antigravity" : "codex");
  if (kind === "claude") {
    return (
      <span className="claudeMark" aria-label="Claude Code">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
          <path
            d="M12 2.5v19M2.5 12h19M5.2 5.2l13.6 13.6M18.8 5.2L5.2 18.8"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  return kind === "antigravity" ? (
    <svg viewBox="0 0 32 32" width="22" height="22" aria-label="Antigravity">
      <path
        d="M4 25C10 21 11 6 16 6S22 21 28 25"
        fill="none"
        stroke="#5285f5"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <path
        d="M4 25Q10 23 16 18"
        stroke="#23af8d"
        fill="none"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <path
        d="M16 18Q22 23 28 25"
        stroke="#f19b42"
        fill="none"
        strokeLinecap="round"
        strokeWidth="5"
      />
    </svg>
  ) : (
    <span className="codex">
      <SquareTerminal size={16} />
    </span>
  );
}
function Formatted({ text }) {
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {}
  if (json?.score != null && json?.must)
    return (
      <div className="review">
        <span className="pill">
          <CheckCheck />
          {json.score} / 10
        </span>{" "}
        {json.must.length ? "必须修改" : "无必改项"}
        <p>{[...json.must, ...(json.suggest || [])].join(" · ")}</p>
      </div>
    );
  if (json?.winner)
    return (
      <>
        <b>盲评推荐 · 方案 {json.winner}</b>
        <p>{json.reason}</p>
      </>
    );
  return <Reply text={text} />;
}
function Pane(props: any) {
  const { lang, t } = useI18n();
  const {
    i,
    p,
    size = 2,
    run,
    open,
    focus,
    setFocus,
    configure,
    fill,
    reveal,
    quickHandoff,
    lib,
    single,
    notify,
    codexCatalog,
    agyCatalog,
    onForward,
    onScheduleRetry,
    scheduledRetry,
    retryCountdownLabel,
    onCancelRetry,
  } = props;
  const general = p.kind === "general",
    pane = p.panes[i],
    label = who(pane.provider),
    skill = () =>
      general
        ? props.skill(i)
        : open({
            type: "skills",
            slot: i,
            title: "选择技能 · " + slotName(p, i),
          });
  const copyReply = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notify?.("已复制回答");
    } catch {
      notify?.("请选中文字后按 ⌘C 复制");
    }
  };
  const blocked = p.active.includes(i) || p.active.includes("pipe");
  const catalog = pane.provider === "codex" ? codexCatalog : agyCatalog;
  const modelMeta = resolveModelMeta(catalog, pane.provider, pane.model);
  const effEffort =
    pane.effort ||
    modelMeta.defaultEffort ||
    (pane.provider === "codex" ? "low" : "high");
  const codexQuota =
    pane.provider === "codex"
      ? formatQuotaSummary(codexCatalog?.quota)
      : null;
  let box = ref<HTMLDivElement>(null),
    follow = ref(true),
    logs = p.logs[i],
    last = logs.at(-1),
    waiting = p.pending.some((x) => x.pane == i),
    busy =
      p.active.includes(i) ||
      (p.active.includes("pipe") &&
        (general
          ? p.stages[p.idx]?.slot === i
          : i < 2 && ["tool", "stream"].includes(last?.kind)));
  const quotaBlocked = !waiting && !busy && !!codexQuota?.blocked;
  effect(() => {
    let el = box.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [last?.text, logs.length, p.id]);
  return (
    <section
      className={"pane " + (focus === i || focus === -1 ? "focused" : "")}
      onMouseDown={() => setFocus(i)}
    >
      <header>
        {general ? (
          <>
            <button
              className="paneModel"
              title="更换助手、模型、推理等级或角色"
              disabled={blocked}
              onClick={() => configure(i)}
            >
              {!single && <span className="letter">{"ABCD"[i]}</span>}
              <Brand provider={pane.provider} />
              <strong>{label}</strong>
              <ChevronDown />
            </button>
            <span className="muted" title={pane.model}>
              {pane.model || t("defaultModel")}
            </span>
            {(!modelMeta.known || modelMeta.efforts.length > 0) && (
              <button
                type="button"
                className={"effortBadge " + (pane.effort ? "custom" : "def")}
                title={t("effortKeepNote")}
                disabled={blocked}
                onClick={() => configure(i)}
              >
                {effortShort(effEffort, lang)}
                {!pane.effort ? ` · ${t("defaultWord")}` : ""}
              </button>
            )}
            {p.pane_meta?.[i]?.native_mode === "native" && (
              <span
                className="nativeTag"
                title={`直连原 ${who(p.pane_meta[i].native_source)} 会话（${p.pane_meta[i].native_id.slice(0, 8)}…），发送消息会直接写入原历史`}
              >
                原生直连
              </span>
            )}
            {p.pane_meta?.[i]?.native_mode === "context" && (
              <span
                className="nativeTag ctx"
                title="已携带前序对话上下文，发下一条时自动续接"
              >
                上下文续接
              </span>
            )}
          </>
        ) : (
          <>
            <Brand i={i} />
            <strong>
              {names[i]}
              {i > 1 ? " Ⅱ" : ""}
            </strong>
            <span className="muted">
              {p.demo
                ? "模拟"
                : p.settings[i % 2 ? "antigravity" : "codex"] || "默认模型"}
            </span>
            {!p.demo && !!p.settings[i % 2 ? "antigravity_effort" : "codex_effort"] && (
              <span className="effortBadge custom">
                {effortShort(p.settings[i % 2 ? "antigravity_effort" : "codex_effort"], lang)}
              </span>
            )}
          </>
        )}
        <div className="grow" />
        {!p.demo && (
          <button
            title={t("skillLibrary")}
            className="paneSkill"
            disabled={blocked}
            onClick={skill}
          >
            <Boxes />
            {pane.skills.length
              ? t("skillCount", { n: pane.skills.length })
              : t("skillShort")}
          </button>
        )}
        <i
          className={
            "dot " +
            (waiting
              ? "amber"
              : busy
                ? "green"
                : quotaBlocked
                  ? "red"
                  : "")
          }
        />
        <small className={quotaBlocked ? "quotaExhaustedText" : ""}>
          {waiting
            ? t("waitingApproval")
            : busy
              ? t("working")
              : quotaBlocked
                ? codexQuota?.resetClock
                  ? t("quotaExhaustedStatus", { time: codexQuota.resetClock })
                  : t("quotaExhaustedShort")
                : p.sessions[i]
                  ? t("resumable")
                  : t("idle")}
        </small>
        <button
          className="icon"
          title="新建独立会话"
          disabled={p.active.length > 0}
          onClick={() =>
            open({
              type: "confirm",
              title: "新建会话",
              body: "将清空这个窗格显示的消息并重新开始，项目文件保持不变。",
              yes: () => run("new_session", { slot: i }),
            })
          }
        >
          <Plus />
        </button>
      </header>
      {!!pane.skills.length && (
        <div className="boundSkills">
          {pane.skills.map((id) => (
            <button disabled={blocked} key={id} onClick={skill}>
              <Boxes />
              {lookupSkill(lib.items, id)}
            </button>
          ))}
        </div>
      )}
      <div
        className="chat"
        ref={box}
        onScroll={() => {
          let e = box.current!;
          follow.current = e.scrollHeight - e.scrollTop - e.clientHeight < 75;
        }}
      >
        {general && !logs.length && (
          <Starter {...{ p, i, fill, skills: skill, lib, single, run }} />
        )}
        {!general && !logs.length && (
          <div className="empty">
            <div className="emptyico">
              {i % 2 ? <GitCompareArrows /> : <SquareTerminal />}
            </div>
            <b>
              {p.demo
                ? i % 2
                  ? "独立提出备选方案"
                  : "准备比较研究方案"
                : "开始与 " + names[i] + " 对话"}
            </b>
            <p>
              {p.demo
                ? "点击「运行流程」查看完整示例，不消耗模型额度。"
                : "在下方输入任务，或选中「全部窗格」并行发送。"}
            </p>
          </div>
        )}
        {logs.map((l, j) => {
          if (l.kind === "tool") {
            const chId = l.meta?.change_id;
            const chRec = chId
              ? (p.file_history || []).find((x) => x.id === chId)
              : null;
            return (
              <details key={l.id} className="tool">
                <summary>
                  <ChevronRight />
                  <FileCode2 />
                  <span>{l.text}</span>
                  {chId && chRec && !chRec.rolled_back && (
                    <button
                      type="button"
                      className="inlineRollback"
                      disabled={!!p.active.length}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        run("rollback", { id: chId }, `已回滚 ${chRec.path}`);
                      }}
                    >
                      <RotateCcw />
                      {t("rollbackBtn")}
                    </button>
                  )}
                  {chId && chRec?.rolled_back && (
                    <span className="rolledTag inline">{t("rolledBack")}</span>
                  )}
                </summary>
                <pre>{l.text}</pre>
              </details>
            );
          }
          if (l.kind === "error") {
            const meta = l.meta || {};
            const isQuota =
              meta.kind === "quota" ||
              /额度|usage limit|rate limit/i.test(l.text || "");
            const whoErr =
              meta.who ||
              l.provider ||
              pane.provider;
            const resetMatch = (meta.raw || l.text || "").match(
              /(?:try again at|预计)\s*([^.,。\n）)]+)/i,
            );
            const resetHint =
              meta.reset_hint ||
              (resetMatch ? resetMatch[1].trim() : "") ||
              (whoErr === "codex" ? codexQuota?.resetClock || "" : "");
            const localizedMsg = isQuota
              ? t(whoErr === "codex" ? "codexQuotaMsg" : "agyQuotaMsg", {
                  when: resetHint ? `（${resetHint}）` : "",
                })
              : l.text;
            const rawText = meta.raw || l.text || "";
            const isScheduledHere = scheduledRetry?.slot === i;
            return (
              <article className="error errorCard" key={l.id}>
                <div className="meta">
                  <b>{t("execNotice")}</b>
                  <small>{time(l.at)}</small>
                </div>
                <p className="errorLead">{localizedMsg}</p>
                {general && (
                  <div className="errorActions">
                    {isQuota ? (
                      <>
                        {isScheduledHere ? (
                          <button
                            type="button"
                            className="light"
                            onClick={onCancelRetry}
                          >
                            <Clock />
                            {retryCountdownLabel} · {t("cancel")}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="light"
                            disabled={!!p.active.length}
                            onClick={() => onScheduleRetry?.(i)}
                          >
                            <Clock />
                            {t("retryAtReset")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="solid"
                          disabled={!!p.active.length}
                          onClick={() =>
                            onForward?.(
                              i,
                              whoErr === "codex" ? "antigravity" : "codex",
                            )
                          }
                        >
                          {whoErr === "codex"
                            ? t("forwardToAgy")
                            : t("forwardToCodex")}
                        </button>
                        {whoErr === "codex" && (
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
                    ) : meta.kind === "session_locked" ||
                      meta.kind === "session_lost" ? (
                      <>
                        {p.last_turns?.[i] && (
                          <button
                            type="button"
                            className="light"
                            disabled={!!p.active.length}
                            onClick={() => run("retry", { slot: i })}
                          >
                            <RotateCcw />
                            {t("retryNow")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="solid"
                          disabled={!!p.active.length}
                          onClick={() =>
                            run(
                              "fork_session",
                              { slot: i, carry_context: true },
                              "已新建分支对话（保留上下文），可继续发送",
                            )
                          }
                        >
                          <Split />
                          新建分支继续
                        </button>
                      </>
                    ) : (
                      p.last_turns?.[i] && (
                        <button
                          type="button"
                          className="light"
                          disabled={!!p.active.length}
                          onClick={() => run("retry", { slot: i })}
                        >
                          <RotateCcw />
                          {t("retryNow")}
                        </button>
                      )
                    )}
                  </div>
                )}
                {rawText && rawText !== localizedMsg && (
                  <details className="rawError">
                    <summary>{t("showRawError")}</summary>
                    <pre>{rawText}</pre>
                  </details>
                )}
              </article>
            );
          }
          return (
            <article className={l.kind} key={l.id}>
              <div className="meta">
                <b>
                  {l.kind === "user"
                    ? "你"
                    : l.provider
                      ? who(l.provider)
                      : label}
                </b>
                <small>{time(l.at)}</small>
              </div>
              <Formatted text={l.text} />
              {general && l.kind === "assistant" && (() => {
                const isZh = lang === "zh-CN" || lang === "zh-TW";
                const nextSlot = size === 4 ? (i + 1) % 4 : i ^ 1;
                const nextLabel = `${"ABCD"[nextSlot]} · ${who(p.panes[nextSlot]?.provider || "antigravity")}`;
                return (
                <div className="inline">
                  <button
                    className="handoff primary"
                    disabled={!!p.active.length}
                    title={
                      isZh
                        ? `一键直接发送给 ${nextLabel} 延续处理，无需填写弹窗`
                        : `Send straight to ${nextLabel} in 1 click`
                    }
                    onClick={() =>
                      quickHandoff
                        ? quickHandoff(i, l.id)
                        : open({
                            type: "handoff",
                            title: "转交给另一助手",
                            message: l.id,
                            slot: i,
                            target: nextSlot,
                            text: "",
                            reveal,
                          })
                    }
                  >
                    <Forward />
                    {isZh ? `一键交给 ${nextLabel}` : `1-Click → ${nextLabel}`}
                  </button>
                  <button
                    className="handoff subtle"
                    disabled={!!p.active.length}
                    title={isZh ? "自定义目标窗格、附加要求或独立只读审查" : "Custom target, instructions, or read-only audit"}
                    onClick={() =>
                      open({
                        type: "handoff",
                        title: isZh ? "指定要求转交" : "Custom Handoff",
                        message: l.id,
                        slot: i,
                        target: nextSlot,
                        text: "",
                        reveal,
                      })
                    }
                  >
                    {isZh ? "带指令转交" : "Custom"}
                  </button>
                  <button
                    className="handoff"
                    disabled={!!p.active.length}
                    onClick={() =>
                      open({
                        type: "file",
                        path: "notes/" + l.id + ".md",
                        old: "",
                        text: l.text,
                        new: true,
                        edit: true,
                      })
                    }
                  >
                    <Save />
                    {isZh ? "存为文件" : "Save"}
                  </button>
                  <button
                    className="handoff"
                    onClick={() => copyReply(l.text)}
                  >
                    <Copy />
                    {isZh ? "复制" : "Copy"}
                  </button>
                </div>
                );
              })()}
              {!general && l.kind === "assistant" && (
                <button
                  className="handoff"
                  disabled={!!p.active.length}
                  onClick={() => run("review", { slot: i, message: l.id })}
                >
                  <Split />
                  交给 {names[i ^ 1]} 审查
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
function Metrics({ p, read }) {
  let rows = p.trials.filter((r) => r.mean != null),
    ys = rows.map((r) => r.mean),
    lo = Math.min(...ys),
    hi = Math.max(...ys);
  const x = (i) => 20 + (i * 236) / Math.max(rows.length - 1, 1),
    y = (n) => 107 - ((n - lo) / (hi - lo || 1)) * 83;
  if (!rows.length)
    return (
      <div className="empty">
        <ChartNoAxesCombined />
        <b>暂无实验数据</b>
        <p>运行迭代实验后，可在此比较每次尝试与基线。</p>
      </div>
    );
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
          points={rows.map((r, i) => x(i) + "," + y(r.mean)).join(" ")}
          stroke="var(--accent)"
          strokeWidth="2"
          fill="none"
        />
        {rows.map((r, i) => (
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
      {p.trials.map((r) => (
        <button
          className="trial"
          key={r.id}
          onClick={() => read("runs/" + r.id + "/metrics.json")}
        >
          <span>{r.baseline ? "基线" : "候选 " + r.n}</span>
          <code>{r.mean?.toFixed(4) || "—"}</code>
          <small className={r.kept ? "good" : ""}>
            {
              {
                invalid: "无效",
                running: "运行中",
                kept: "保留",
                discarded: "回退",
              }[r.status]
            }
          </small>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
function Files({ p, read, open, notify }) {
  let [tab, T] = state("产物"),
    [dirs, D] = state(["literature", "eval", "paper", "reviews"]),
    [diff, F] = state("");
  effect(() => {
    if (tab === "变更")
      api("diff")
        .then((r) => F(r.text))
        .catch((e) => notify(e.message));
  }, [tab, p.logs[0].length, p.status, p.id, p.files.length, p.merged]);
  const tree = (prefix = "") => {
    let nodes = Array.from(
      new Set<string>(
        p.files
          .filter((f) => f.startsWith(prefix))
          .map((f) => f.slice(prefix.length).split("/")[0]),
      ),
    );
    return nodes
      .sort((a, b) => Number(b === "brief.md") - Number(a === "brief.md"))
      .map((name) => {
        let path = prefix + name,
          folder = !p.files.includes(path),
          expanded = dirs.includes(path);
        return (
          <React.Fragment key={path}>
            <button
              className="file"
              style={{ paddingLeft: 14 + 14 * prefix.split("/").length }}
              title={path}
              onClick={() =>
                folder
                  ? D(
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
    <aside className="files">
      <div className="tabs">
        {["产物", "变更", "指标", "结论", "记录"].map((t) => (
          <button
            key={t}
            onClick={() => T(t)}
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
            <button className="light" onClick={() => T("变更")}>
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
          {p.checks.map((x) => (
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
                  {p.best.scores.map((sc, idx) => (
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
                  <button className="file" key={f} onClick={() => read(f)}>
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
              <p>启动自动研究后，每次模型调用的提示词、模型、推理档位与输出产物都会留痕于此。</p>
            </div>
          ) : (
            (p.run_ledger || []).map((entry) => (
              <div className="ledgerCard" key={entry.id}>
                <div className="ledgerHead">
                  <b>{stages[entry.stage] || entry.stage}</b>
                  <span className="badge">{who(entry.role)}</span>
                  <small>{entry.model}</small>
                  {entry.effort && entry.effort !== "default" && (
                    <span className="effortBadge custom">
                      {effortShort(entry.effort)}
                    </span>
                  )}
                  <div className="grow" />
                  <small>{time(entry.at)}</small>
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
                  <summary>查看提示词与输出摘要{entry.tokens ? `（${entry.tokens} tokens）` : ""}</summary>
                  <pre>{"【提示词】\n" + entry.prompt + "\n\n【输出摘要】\n" + entry.output_excerpt}</pre>
                </details>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
}
function App() {
  const [p, P] = state<any>(null),
    [online, O] = state(false),
    [modal, M] = state<any>(null),
    [toast, N] = state(""),
    [theme, H] = state(localStorage.theme || "light"),
    [split, S] = state(2),
    [target, G] = state("0"),
    [text, W] = state(""),
    [show, R] = state(true),
    [selected, L] = state(-1),
    [now, Y] = state(Date.now()),
    [loading, B] = state(false);
  const lib = useLibrary(api, online);
  const toastId = ref<any>(0),
    version = ref(0),
    input = ref<HTMLTextAreaElement>(null);
  function notify(s) {
    N(s);
    clearTimeout(toastId.current);
    toastId.current = setTimeout(() => N(""), 4800);
  }
  function accept(v) {
    if (v?.id) {
      if (v.focus_slot != null) {
        try {
          sessionStorage["yx.slot." + v.id] = String(v.focus_slot);
          if (Number(v.focus_slot) >= 1 && !localStorage["yx.size." + v.id]) {
            localStorage["yx.size." + v.id] = Number(v.focus_slot) >= 2 ? "4" : "2";
          }
        } catch {}
      }
      setActivePid(v.id);
      P({ ...v, seen: Date.now() });
    }
  }
  async function reload() {
    let seq = ++version.current;
    let v = await api("state");
    if (seq === version.current) accept(v);
  }
  async function run(action, b = {} as any, success = "") {
    try {
      B(true);
      let v = await api(action, b);
      version.current++;
      accept(v);
      if (success) notify(success);
      return true;
    } catch (e: any) {
      notify(e.message);
      return false;
    } finally {
      B(false);
    }
  }
  effect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  effect(() => {
    let live = true,
      socket: WebSocket,
      timer: any,
      clock = setInterval(() => Y(Date.now()), 1000);
    async function connect() {
      try {
        await login();
        try {
          await reload();
        } catch {
          setActivePid(null);
          try { localStorage.removeItem(key); } catch {}
          await reload();
        }
        if (!live) return;
        socket = new WebSocket("ws://" + location.host + "/events");
        socket.onopen = () => O(true);
        socket.onmessage = () => reload().catch(() => {});
        socket.onclose = retry;
      } catch {
        retry();
      }
    }
    function retry() {
      O(false);
      if (live) timer = setTimeout(connect, 1700);
    }
    connect();
    return () => {
      live = false;
      clearInterval(clock);
      clearTimeout(timer);
      socket?.close();
    };
  }, []);
  effect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") M(null);
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);
  if (!p)
    return (
      <div className="splash">
        <Orbit size={34} />
        正在连接本地工作台…
      </div>
    );
  const demoProject = p.projects.find((x) => x.demo),
    liveProject = p.projects.find((x) => !x.demo && x.kind === "research");
  const general = p.kind === "general",
    desk = p.projects.find((x) => x.kind === "general");
  const stage = p.stages[p.idx],
    gate = stage?.status === "gate",
    active = p.active.length > 0,
    complete = p.idx === p.stages.length;
  const selectStage = p.stages[selected] || stage || p.stages.at(-1);
  const read = async (path) => {
    try {
      let r = await api("read", { path });
      M({ type: "file", path, text: r.text, old: r.text, edit: false });
    } catch (e: any) {
      notify(e.message);
    }
  };
  const create = (demo = false) =>
    M({
      type: "create",
      name: demo ? "本地复现实验" : "",
      brief: demo ? "固定置信度筛选的离线实验" : "",
      demo,
    });
  const configure = () => M({ type: "settings", settings: { ...p.settings } });
  const setFocus = (i) => {
    if (target !== String(i)) G(String(i));
  };
  const single = target === "all" || target === "pipe" ? 0 : Number(target);
  const send = async () => {
    if (target === "pipe") {
      if (await run("start")) L(-1);
      return;
    }
    if (!text.trim()) return;
    if (
      await run("chat", {
        text,
        slots:
          target === "all"
            ? Array.from({ length: split }, (_, i) => i)
            : [Number(target)],
      })
    ) {
      W("");
      input.current?.focus();
    }
  };
  const elapsed = p.elapsed + (active ? Math.max(0, (now - p.seen) / 1000) : 0);
  const isRunning = p.projects.some((x) => x.status === "running");
  const changeProject = async (id) => {
    if (await run("state", { pid: id })) {
      M(null);
      W("");
      L(-1);
      G("0");
    }
  };
  const next = () => {
    L(-1);
    run("start");
  };
  const actGate = (ok) => {
    L(-1);
    run("gate", { idx: p.idx, ok });
  };
  const setModal = (x) => M({ ...modal, ...x });
  const lookup = async () => {
    const selected = modal;
    setModal({ searching: true });
    try {
      const result = await api("lookup", { query: selected.query });
      M((current) =>
        current?.type === "lookup"
          ? { ...selected, searching: false, results: result.items }
          : current,
      );
    } catch (e: any) {
      notify(e.message);
      M((current) =>
        current?.type === "lookup"
          ? { ...selected, searching: false }
          : current,
      );
    }
  };
  const openFile = async (f: File) => {
    if (general && f.size > 300000)
      return notify("通用任务支持 300 KB 以内的文本文件");
    if (f.size > 900000) return notify("限 900 KB 以内的文本文件");
    const t = await f.text();
    if (t.includes("\0")) return notify("仅支持文本文件");
    M({
      type: "file",
      path: "inputs/" + f.name,
      text: t,
      old: "",
      edit: true,
      new: true,
    });
  };
  return (
    <div className={general ? "deskHost" : "app " + (!show ? "collapsed" : "")}>
      {general ? (
        <Workspace
          key={p.id}
          {...{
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
            Pane,
            modal,
            Brand,
          }}
        />
      ) : (
        <>
          <header className="top">
            <div className="brand">
              <span className="mark">
                <Orbit size={23} />
              </span>
              <b>Continuous 研序</b>
              <button
                className="link"
                title="返回通用工作台"
                onClick={() => changeProject(desk.id)}
              >
                <House />
                工作台
              </button>
            </div>
            <button className="project" onClick={() => M({ type: "projects" })}>
              <FolderOpen />
              <b>{p.name}</b>
              <ChevronDown />
            </button>
            <span className="badge">{p.demo ? "离线示例" : "真实研究"}</span>
            <button
              className="icon"
              aria-label="新建研究项目"
              title="新建研究项目"
              onClick={() => create()}
            >
              <Plus />
            </button>
            <div className="grow" />
            <button
              className="timing"
              onClick={configure}
              title="已用时间 / 总时长预算"
            >
              <Clock3 />
              {fmt(elapsed)} <span>/ {p.settings.total_timeout_min} 分</span>
            </button>
            <button
              className="icon theme"
              aria-label="切换深浅色"
              onClick={() => H(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon /> : <Sun />}
            </button>
            {active ? (
              <button className="solid" onClick={() => run("pause")}>
                <Pause />
                暂停
              </button>
            ) : complete ? (
              <button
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
            ) : gate ? (
              <button className="solid" onClick={() => read(output[stage.id])}>
                <FileText />
                查看待审稿
              </button>
            ) : (
              <button
                className="solid"
                disabled={loading || !online}
                onClick={next}
              >
                <Play />
                {p.status === "idle" && p.idx === 0 ? "运行流程" : "继续运行"}
              </button>
            )}
            <button
              className="stop"
              disabled={!isRunning}
              onClick={() => run("stop", {}, "已停止所有项目中的任务")}
            >
              <Square />
              全部停止
            </button>
          </header>
          <aside className="rail">
            <div className="railtitle">
              <Workflow />
              <b>研究流程</b>
              <div className="grow" />
              <small>
                {p.idx} / {p.stages.length}
              </small>
            </div>
            <div className="progress">
              {p.stages.map((s) => (
                <i className={s.status} key={s.id} />
              ))}
            </div>
            <nav>
              {p.stages.map((s, i) => {
                let Icon = stageIcon[s.id],
                  sel = i === (selected < 0 ? p.idx : selected);
                return (
                  <button
                    key={s.id}
                    className={"stage " + s.status + (sel ? " selected" : "")}
                    onClick={() => L(i)}
                  >
                    <span className="node">
                      {s.status === "done" ? (
                        <Check />
                      ) : s.status === "running" ? (
                        <Loader2 className="spin" />
                      ) : (
                        <Icon />
                      )}
                    </span>
                    <span className="stext">
                      <b>{stages[s.id]}</b>
                      <small>
                        {mode[s.mode]} ·{" "}
                        {s.mode === "race"
                          ? "双模型"
                          : s.executor === "codex"
                            ? "Codex"
                            : "Antigravity"}
                      </small>
                    </span>
                    {s.human_gate && <LockKeyhole className="lock" />}
                    {s.status === "gate" && <i className="dot amber" />}
                  </button>
                );
              })}
            </nav>
            <div className="railfoot">
              <button onClick={() => read("brief.md")}>
                <FileText />
                研究任务书
                <ArrowUpRight />
              </button>
              <button
                onClick={() => M({ type: "lookup", query: "", results: null })}
              >
                <BookOpen />
                检索文献
              </button>
              <button onClick={configure}>
                <Settings2 />
                项目与预算
              </button>
              <button
                onClick={() =>
                  M({
                    type: "guide",
                    title: "使用说明书",
                    initial: "research",
                    go: (action) => {
                      M(null);
                      if (action !== "research") {
                        sessionStorage.setItem("yx.pendingAction", action);
                        if (desk) changeProject(desk.id);
                      }
                    },
                  })
                }
              >
                <HelpCircle />
                使用说明书
              </button>
            </div>
          </aside>
          <main>
            <div className="heading">
              <div className="title">
                <h2>{stages[selectStage.id]}</h2>
                <span className={"state " + selectStage.status}>
                  {status[selectStage.status]}
                </span>
              </div>
              <div className="grow" />
              <div className="seg">
                {[Square, Columns2, Grid2X2].map((Icon, j) => (
                  <button
                    key={j}
                    className={split === 2 ** j ? "on" : ""}
                    title={2 ** j + " 个窗格"}
                    onClick={() => {
                      S(2 ** j);
                      if (single >= 2 ** j) G("0");
                    }}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
              <button
                className="icon"
                title="切换产物面板"
                onClick={() => R(!show)}
              >
                {show ? <PanelRightClose /> : <PanelRightOpen />}
              </button>
            </div>
            {selected >= 0 && (
              <div className="stagebar">
                <span>
                  {mode[selectStage.mode]} ·{" "}
                  {selectStage.mode === "race"
                    ? "双路盲评"
                    : selectStage.executor +
                      (selectStage.reviewer
                        ? " → " + selectStage.reviewer
                        : "")}
                </span>
                <div className="grow" />
                {p.files.includes(output[selectStage.id]) && (
                  <button onClick={() => read(output[selectStage.id])}>
                    查看产物
                  </button>
                )}
                <button
                  disabled={active || selected > p.idx}
                  onClick={() =>
                    M({
                      type: "confirm",
                      title: "回到" + stages[selectStage.id],
                      body: "保留历史文件并取消后续阶段的通过状态。之后可编辑输入，重新运行。",
                      yes: () => run("reset", { idx: selected }),
                    })
                  }
                >
                  重置至此
                </button>
                <button
                  disabled={active || selected > p.idx}
                  onClick={() =>
                    M({
                      type: "confirm",
                      title: "只运行此阶段",
                      body: "保留历史记录，本阶段及下游将重新验收。",
                      yes: () => run("rerun", { idx: selected, one: true }),
                    })
                  }
                >
                  单步运行
                </button>
                <button className="icon" onClick={() => L(-1)}>
                  <X />
                </button>
              </div>
            )}
            {!p.idx && !active && !p.logs.some((x) => x.length) && (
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
                    className="light"
                    onClick={() => changeProject(liveProject.id)}
                  >
                    切到真实项目
                  </button>
                ) : (
                  <>
                    {demoProject && (
                      <button
                        className="light"
                        onClick={() => changeProject(demoProject.id)}
                      >
                        离线示例
                      </button>
                    )}
                    <button
                      className="solid"
                      onClick={async () => {
                        let r = await api("read", { path: "brief.md" });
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
            {p.error && (
              <div className="notice err">
                <AlertCircle />
                <span>{p.error}</span>
                <div className="grow" />
                <button
                  type="button"
                  className="icon"
                  title="关闭提示"
                  aria-label="关闭提示"
                  onClick={() => run("clear_error", {})}
                >
                  <X />
                </button>
              </div>
            )}
            {gate && (
              <div className="notice gateBox">
                <div className="nicon">
                  <ClipboardCheck />
                </div>
                <div>
                  <b>请确认{stages[stage.id]}</b>
                  <p>{hints[stage.id]}</p>
                  {stage.id === "plan" && (
                    <div className="row">
                      <button
                        className="link"
                        onClick={() => read("eval/score.py")}
                      >
                        查看评分脚本
                      </button>
                      <button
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
                  className="light"
                  disabled={active}
                  onClick={() => actGate(false)}
                >
                  退回
                </button>
                <button
                  className="solid"
                  disabled={loading || active}
                  onClick={() => actGate(true)}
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
            {p.pending.map((a) => (
              <div className="notice gateBox" key={a.id}>
                <ShieldCheck />
                <div className="grow">
                  <b>{names[a.pane]} 请求授权</b>
                  <p>{a.title}</p>
                </div>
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
            <div className={"panes n" + split}>
              {(split === 1
                ? [single]
                : Array.from({ length: split }, (_, i) => i)
              ).map((i) => (
                <Pane
                  key={p.id + i}
                  {...{ p, i, run, open: M, focus: single, setFocus, lib }}
                />
              ))}
            </div>
            <div className="composer">
              <textarea
                ref={input}
                value={text}
                disabled={target === "pipe"}
                placeholder={
                  target === "pipe"
                    ? "运行项目任务书中定义的当前流程"
                    : p.demo
                      ? "输入消息测试交互，或新建真实项目连接模型…"
                      : "输入任务或问题，Shift + Enter 换行…"
                }
                onChange={(e) => W(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    if (
                      !p.active.includes("pipe") &&
                      !(gate && target === "pipe")
                    )
                      send();
                  }
                }}
              />
              <footer>
                <label className="to">
                  <Send />
                  <select
                    aria-label="发送对象"
                    value={target}
                    onChange={(e) => G(e.target.value)}
                  >
                    {names.slice(0, split === 4 ? 4 : 2).map((n, i) => (
                      <option value={i} key={i}>
                        {n}
                        {i >= 2 ? " Ⅱ" : ""}
                      </option>
                    ))}
                    {split > 1 && <option value="all">全部窗格</option>}
                    <option value="pipe">整条流水线</option>
                  </select>
                </label>
                <label className="attach" title="导入文本资料">
                  <Paperclip />
                  <input
                    type="file"
                    hidden
                    onChange={(e) => {
                      let f = e.target.files?.[0];
                      if (f) openFile(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                <div className="grow" />
                <small>
                  {p.demo
                    ? "离线模拟 · 不消耗模型额度"
                    : "仅向所选官方客户端发送"}
                </small>
                <button
                  className="send"
                  aria-label="发送"
                  disabled={
                    loading ||
                    (gate && target === "pipe") ||
                    p.active.includes("pipe") ||
                    (!text.trim() && target !== "pipe")
                  }
                  onClick={send}
                >
                  <ArrowUp />
                </button>
              </footer>
            </div>
          </main>
          {show && <Files {...{ p, read, open: M, notify }} />}
          <footer className="status">
            <i className={"dot " + (online ? "green" : "amber")} />
            {online ? "本地已连接" : "重新连接中"}
            <span className="divider" />
            <GitBranch />
            draft
            <span className="divider" />
            {p.frozen ? "评测已冻结" : "评测未冻结"}
            <div className="grow" />
            {p.usage > 0 && (
              <span>{p.usage.toLocaleString()} tokens（已报告）</span>
            )}
            <span>{p.active.length} 个任务运行中</span>
            <span className="divider" />
            <span>127.0.0.1</span>
          </footer>
        </>
      )}
      {modal && (
        <div
          className="backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) M(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className={"dialog " + modal.type}
          >
            <header>
              <h3>
                {modal.title ||
                  {
                    file: general ? "项目文件" : "研究文件",
                    settings: "项目与预算",
                    projects: "切换项目",
                    create: "新建研究项目",
                    help: "使用说明",
                    lookup: "检索文献",
                  }[modal.type]}
              </h3>
              <div className="grow" />
              <button
                className="icon"
                aria-label="关闭"
                onClick={() => M(null)}
              >
                <X />
              </button>
            </header>
            <div className="contents">
              <ExtraModal
                {...{
                  p,
                  api,
                  lib,
                  modal,
                  M,
                  run,
                  notify,
                  read,
                  changeProject,
                  loading,
                  create,
                }}
              />
              {modal.type === "confirm" && (
                <>
                  <p>{modal.body}</p>
                  <div className="actions">
                    <button className="light" onClick={() => M(null)}>
                      取消
                    </button>
                    <button
                      className="solid"
                      onClick={() => {
                        M(null);
                        modal.yes();
                      }}
                    >
                      确认
                    </button>
                  </div>
                </>
              )}
              {modal.type === "approval" && (
                <>
                  <pre>{modal.detail}</pre>
                  <div className="actions">
                    {[false, true].map((ok) => (
                      <button
                        className={ok ? "solid" : "light"}
                        key={String(ok)}
                        onClick={() => {
                          M(null);
                          run("answer", { id: modal.id, ok });
                        }}
                      >
                        {ok ? "仅批准本次" : "拒绝"}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {modal.type === "projects" && (
                <>
                  {p.projects.map((pr) => (
                    <button
                      className="pr"
                      key={pr.id}
                      onClick={() => changeProject(pr.id)}
                    >
                      <Folder />
                      <b>{pr.name}</b>
                      <small>
                        {pr.kind === "general"
                          ? "通用任务"
                          : pr.demo
                            ? "离线示例"
                            : "真实研究"}{" "}
                        · {status[pr.status]}
                      </small>
                      <div className="grow" />
                      {pr.id === p.id && <Check />}
                    </button>
                  ))}
                  <div className="actions">
                    <button className="light" onClick={() => create(true)}>
                      新建离线示例
                    </button>
                    <button className="solid" onClick={() => create()}>
                      <Plus />
                      新建真实项目
                    </button>
                  </div>
                </>
              )}
              {modal.type === "create" && (
                <>
                  <label>
                    项目名称
                    <input
                      autoFocus
                      value={modal.name}
                      placeholder="例如，工具调用的可靠性评测"
                      onChange={(e) => setModal({ name: e.target.value })}
                    />
                  </label>
                  <label>
                    研究任务书 · brief.md
                    <textarea
                      disabled={modal.demo}
                      value={modal.brief}
                      placeholder="描述研究问题、指标、数据来源与限制条件…"
                      onChange={(e) => setModal({ brief: e.target.value })}
                    />
                  </label>
                  <p>
                    {modal.demo
                      ? "固定案例，不调用真实模型。"
                      : "新项目保存在本机独立目录。启动真实任务将使用官方客户端的网络与额度。任务会读取研究原文和导入资料。请勿输入密钥。"}
                  </p>
                  <div className="actions">
                    <button
                      className="light"
                      onClick={() => create(!modal.demo)}
                    >
                      {modal.demo ? "改为真实项目" : "改用离线示例"}
                    </button>
                    <button
                      disabled={loading}
                      className="solid"
                      onClick={async () => {
                        if (await run("create", modal)) {
                          M(null);
                          G("0");
                          L(-1);
                          W("");
                        }
                      }}
                    >
                      创建项目
                    </button>
                  </div>
                </>
              )}
              {modal.type === "lookup" && (
                <>
                  <p>
                    仅将输入的检索词发给 Crossref。保存前请核对题名和
                    DOI，书目记录不能代替原文。
                  </p>
                  <div className="lookupbar">
                    <input
                      autoFocus
                      value={modal.query}
                      disabled={modal.searching}
                      placeholder="公开关键词、论文题名或 DOI"
                      onChange={(e) => setModal({ query: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing)
                          lookup();
                      }}
                    />
                    <button
                      className="solid"
                      disabled={
                        modal.searching || modal.query.trim().length < 2
                      }
                      onClick={lookup}
                    >
                      {modal.searching ? "检索中…" : "检索"}
                    </button>
                  </div>
                  {modal.results?.length === 0 && (
                    <p>未找到可用记录，请换一个检索词。</p>
                  )}
                  {modal.results?.map((r) => (
                    <div key={r.doi} className="paperhit">
                      <b>{r.title}</b>
                      <small>{r.summary}</small>
                      <div className="row">
                        <a
                          href={"https://doi.org/" + r.doi}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {r.doi}
                        </a>
                        <div className="grow" />
                        <button
                          className="light"
                          disabled={
                            active || p.files.includes(r.path) || loading
                          }
                          onClick={() =>
                            run(
                              "write",
                              { path: r.path, text: r.text, old: "" },
                              "书目已存入 literature/",
                            )
                          }
                        >
                          {p.files.includes(r.path) ? "已保存" : "保存书目"}
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
              {modal.type === "file" && (
                <>
                  {modal.new ? (
                    <input
                      value={modal.path}
                      onChange={(e) => setModal({ path: e.target.value })}
                    />
                  ) : (
                    <div className="filepath">
                      {modal.titlePath ||
                        (general ? "files" : "research") + "/" + modal.path}
                    </div>
                  )}
                  {modal.edit ? (
                    <textarea
                      className="editor"
                      spellCheck={false}
                      autoFocus
                      value={modal.text}
                      onChange={(e) => setModal({ text: e.target.value })}
                    />
                  ) : (
                    <div className="preview">
                      {modal.path.endsWith(".md") ? (
                        <Formatted text={modal.text} />
                      ) : (
                        <pre>{modal.text}</pre>
                      )}
                    </div>
                  )}
                  <div className="actions">
                    {modal.edit ? (
                      <button
                        className="solid"
                        onClick={async () => {
                          if (
                            await run(
                              "write",
                              modal,
                              general ? "文件已保存" : "已保存到草稿分支",
                            )
                          )
                            M(null);
                        }}
                      >
                        保存文件
                      </button>
                    ) : (
                      <>
                        {!modal.readonly &&
                          (general
                            ? !modal.path.startsWith("outputs/")
                            : !modal.path.match(
                                /^(runs\/|handoffs\/|reviews\/|decisions.md|claims.md)/,
                              )) && (
                            <button
                              className="light"
                              disabled={active}
                              onClick={() => setModal({ edit: true })}
                            >
                              <PenLine />
                              编辑
                            </button>
                          )}
                        <button className="solid" onClick={() => M(null)}>
                          关闭
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
              {modal.type === "settings" && (
                <>
                  <div className="pathbox">{p.root}</div>
                  <div className="fields">
                    {Object.entries({
                      stage_timeout_min: "阶段限时（分钟）",
                      total_timeout_min: "总时长（分钟）",
                      trials: "候选上限（1–20）",
                      max_rounds: "审查轮数（1–4）",
                      pass_score: "通过分数（0–10）",
                      codex: "Codex 模型 ID",
                      antigravity: "Antigravity 模型 ID",
                    }).map(([k, title]) => (
                      <label key={k}>
                        {title}
                        <input
                          type={
                            ["codex", "antigravity"].includes(k)
                              ? "text"
                              : "number"
                          }
                          placeholder="跟随官方客户端"
                          value={modal.settings[k]}
                          onChange={(e) =>
                            setModal({
                              settings: {
                                ...modal.settings,
                                [k]: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                    {[
                      ["codex_effort", "Codex 推理等级", FALLBACK_EFFORTS.codex],
                      [
                        "antigravity_effort",
                        "Antigravity 推理等级",
                        FALLBACK_EFFORTS.antigravity,
                      ],
                    ].map(([k, title, opts]: any) => (
                      <div className="fieldRow" key={k}>
                        <span className="fieldLabel">{title}</span>
                        <AppleSelect
                          ariaLabel={title}
                          className="block"
                          value={modal.settings[k] || ""}
                          onChange={(val) =>
                            setModal({
                              settings: {
                                ...modal.settings,
                                [k]: val,
                              },
                            })
                          }
                          options={[
                            { value: "", label: "默认（跟随模型）" },
                            ...opts.map((opt) => ({
                              value: opt.id,
                              label: effortLabel(opt.id),
                            })),
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                  <p>
                    客户端检测 · Codex {p.backends.codex ? "已找到" : "缺失"}
                    　Antigravity {p.backends.antigravity ? "已找到" : "缺失"}
                  </p>
                  <div className="actions">
                    <button
                      className="solid"
                      disabled={active}
                      onClick={async () => {
                        if (
                          await run(
                            "settings",
                            { settings: modal.settings },
                            "设置已更新",
                          )
                        )
                          M(null);
                      }}
                    >
                      保存设置
                    </button>
                  </div>
                </>
              )}
              {modal.type === "help" && (
                <>
                  <h4>第一次使用</h4>
                  <p>
                    离线示例使用预置对话和实际运行的 Python
                    评测。点「运行流程」，依次确认选题、实验方案和终审。可随时暂停并从当前阶段重跑。
                  </p>
                  <h4>开始真实研究</h4>
                  <p>
                    点顶部的 +
                    新建真实项目。底部可直接与官方客户端对话，选择「全部窗格」即可并行发送。回形针可导入文本文件。工具和写入请求需单独确认。
                  </p>
                  <h4>实验与验收</h4>
                  <p>
                    实验方案阶段会建议评分脚本和基线，也可以先在产物中自行编辑。确认时请检查两个文件。命令、沙箱限制与例子见
                    README。点击左侧阶段可以重跑。最终由你确认合入本地 main。
                  </p>
                  <p>
                    按 Esc 关闭对话框。服务只监听本机，使用真实模型仍需要联网。
                  </p>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <App />
  </I18nProvider>,
);
